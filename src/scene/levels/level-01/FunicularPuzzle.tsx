import { useEffect, useRef, useState } from 'react'; // one-shot flips only
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import type { Group, Mesh } from 'three';
import { bandColor } from '@/core/config';
import { useSaveStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { gameEvents } from '@/core/events';
import { pushPlatformCarry } from '@/entities';
import { getFrequencyNode } from '@/entities/frequencyNodeRuntime';
import { playerRuntime } from '@/entities/playerRuntime';
import { LEVEL_01, LEVEL_01_FUNICULAR } from './level-01.data';

/**
 * PUZ-01-D mechanism — funicular + level exit (SPEC 09 N1 beat ⑥, E07 part
 * 6). Composed by `Level01.tsx`; all constants live in `LEVEL_01_FUNICULAR`
 * (level-01.data.ts).
 *
 * MECHANISM DESIGN
 * - POWER: injecting MEDIA 40 Hz into `rx.n1.funicular` delivers
 *   `targetState: 'funicular.depart'` (standard receiver effect table).
 *   The component reads the runtime each frame (same pattern as
 *   WagonPuzzle), lights the car lamps, registers the `powered` flag in the
 *   save store and opens the west door by dropping its collider (the door
 *   panel keeps sliding visually; it moves away from the approach —
 *   push-free).
 * - BOARDING: the player walks INTO the car through the open door (the car
 *   deck is a kinematic cuboid level with the dock slab). Boarding is
 *   detected purely geometrically (player snapshot inside the interior AABB,
 *   same contract as the pit-platform carry band).
 * - DEPARTURE (chosen + documented): a SHORT TIMER (0.8 s) after boarding —
 *   no extra interaction inside the car. The dwell lets the player settle
 *   (grounded + carried) before motion starts, and the ride reads as an
 *   automatic cinematic exit (the issue's "departs on a short timer after
 *   boarding" option). Stepping out during the dwell restarts the timer.
 * - RIDE: the kinematic body shuttles along +X with accel → cruise → brake
 *   (slow, ~11 s door-to-stop). The player does NOT inherit motion from
 *   friction (kinematic character controller), so while aboard the car
 *   pushes a per-frame carry delta (`pushPlatformCarry` — the same channel
 *   proven in PUZ-01-B); interior wall colliders (sides + front) keep the
 *   player inside during the ride and the deck collider prevents falling
 *   through. The camera follows the player unchanged (orbit-player rig
 *   tracks `playerRuntime.position`).
 * - LEVEL END: reaching end-of-track (`endX`) emits
 *   `level:completed {levelId: 'level-01', nextLevelId: null}` once and
 *   registers `PUZ-01-D` solved in the save store (RF-087). The framework
 *   consumer is intentionally minimal for now: the UI layer
 *   (`LevelCompletedOverlay`, mounted by the HUD) listens on the bus and
 *   shows a placeholder overlay — E08/E19 replace it with the real
 *   valve/balance screen.
 * - PERSISTENCE: reload with the `powered` flag restores the car already
 *   powered (lamps lit, door open, waiting for boarding); reload with
 *   `PUZ-01-D` solved restores the car departed (parked at end-of-track) —
 *   the `level:completed` overlay is NOT re-shown on reload (one-shot per
 *   session, placeholder behavior documented).
 *
 * No per-frame React state: powered/arrived flips are one-shot (`useState`
 * mirrors), all motion mutates the body transform in `useFrame`.
 */

type RidePhase = 'docked' | 'boarding' | 'riding' | 'arrived';

export function FunicularPuzzle() {
  const {
    puzzleId,
    poweredFlag,
    receiverId,
    position: dock,
    size,
    topY,
    endX,
    cruiseSpeed,
    accel,
    brakeDistance,
    departDelayS,
  } = LEVEL_01_FUNICULAR;

  const halfLen = size[0] / 2;
  const halfWid = size[2] / 2;
  const bodyRef = useRef<RapierRigidBody>(null);
  const groupRef = useRef<Group>(null);
  const doorRef = useRef<Mesh>(null);

  // One-shot mirrors (render only on power/arrive/restore — never per frame).
  const restoredArrived = useSaveStore.getState().puzzlesSolved.includes(puzzleId);
  const [powered, setPowered] = useState(() =>
    useSaveStore.getState().puzzlesSolved.includes(poweredFlag),
  );
  const poweredRef = useRef(powered);

  useEffect(() => {
    poweredRef.current = powered;
  }, [powered]);

  // Mutable ride state (frame-only).
  const startX = restoredArrived ? endX : dock[0];
  const phaseRef = useRef<RidePhase>(restoredArrived ? 'arrived' : 'docked');
  const xRef = useRef(startX);
  const speedRef = useRef(0);
  const boardTimerRef = useRef(0);
  const completedRef = useRef(restoredArrived);

  useFrame(() => {
    const body = bodyRef.current;
    if (!body) return;
    // Simulation delta (RF-137): boarding dwell, ride motion and door slide
    // freeze while paused/hidden (a paused funicular holds position).
    const delta = getGameDelta();

    const p = playerRuntime.position;
    const aboard =
      p.y >= topY - 0.25 &&
      p.y <= topY + 1.4 &&
      Math.abs(p.x - xRef.current) <= halfLen - 0.15 &&
      Math.abs(p.z - dock[2]) <= halfWid - 0.15;

    // --- Power: consume the receiver's targetState once --------------------
    if (!poweredRef.current && phaseRef.current === 'docked') {
      const effect = getFrequencyNode(receiverId)?.currentEffect ?? null;
      if (effect?.targetState === 'funicular.depart') {
        poweredRef.current = true;
        setPowered(true);
        useSaveStore.getState().markPuzzleFlag(poweredFlag);
        console.info(`[level-01] ${puzzleId}: funicular powered — doors open, board the car`);
      }
    }

    // --- Boarding detection + departure dwell ------------------------------
    if (poweredRef.current && phaseRef.current === 'docked' && aboard) {
      phaseRef.current = 'boarding';
      boardTimerRef.current = departDelayS;
    } else if (phaseRef.current === 'boarding') {
      if (!aboard) {
        // Stepped out during the dwell — re-boarding restarts the timer.
        phaseRef.current = 'docked';
      } else {
        boardTimerRef.current -= delta;
        if (boardTimerRef.current <= 0) {
          phaseRef.current = 'riding';
          console.info(`[level-01] ${puzzleId}: funicular departing east`);
        }
      }
    }

    // --- Ride motion: accel → cruise → brake → arrived ---------------------
    let dx = 0;
    if (phaseRef.current === 'riding') {
      const remaining = endX - xRef.current;
      if (remaining <= brakeDistance) {
        // Ease-out into the stop.
        speedRef.current = Math.max(0.3, speedRef.current - accel * delta);
        if (remaining <= 0.02) {
          xRef.current = endX;
          speedRef.current = 0;
          phaseRef.current = 'arrived';
          if (!completedRef.current) {
            completedRef.current = true;
            useSaveStore.getState().markPuzzleSolved(puzzleId);
            gameEvents.emit('level:completed', { levelId: LEVEL_01.id, nextLevelId: null });
            console.info(`[level-01] ${puzzleId}: ride complete — level:completed emitted`);
          }
        }
      } else {
        // Ease-in from standstill to cruise.
        speedRef.current = Math.min(cruiseSpeed, speedRef.current + accel * delta);
      }
      if (phaseRef.current === 'riding') {
        dx = speedRef.current * delta;
        xRef.current = Math.min(endX, xRef.current + dx);
      }
    }

    // --- Apply transforms + player carry -----------------------------------
    if (dx !== 0) body.setNextKinematicTranslation({ x: xRef.current, y: dock[1], z: dock[2] });
    const group = groupRef.current;
    if (group) group.position.x = xRef.current;

    // Door panel slide (visual-only; the blocking collider drops on power).
    const door = doorRef.current;
    if (door && poweredRef.current && door.position.y < 2.75) {
      door.position.y = Math.min(2.75, door.position.y + 1.4 * delta);
    }

    // Carry: player aboard rides GLUED to the car. While the platform moves,
    // the carry pushes the FULL relative correction (target X minus player X)
    // instead of just the frame delta: the kinematic controller resolves it
    // collision-safe and any lag accumulated during the first ride frames is
    // closed immediately, so the player keeps a constant offset to the car
    // (no drift, no wall clipping). Y is never touched (jump/gravity stay
    // live); the Y band + XZ overlap is the ride contract (same as the pit
    // platforms, widened because the glue holds the player at the center).
    if (dx !== 0) {
      const onBoard =
        p.y >= topY - 0.25 &&
        p.y <= topY + 1.4 &&
        Math.abs(p.x - xRef.current) <= halfLen + 0.6 &&
        Math.abs(p.z - dock[2]) <= halfWid + 0.3;
      if (onBoard) pushPlatformCarry({ x: xRef.current - p.x, y: 0, z: 0 });
    }

    // Dev-only telemetry for headless verification.
    if (import.meta.env.DEV) {
      const bridge = window as unknown as Record<string, unknown>;
      bridge.__funicular = () => ({
        phase: phaseRef.current,
        powered: poweredRef.current,
        x: +xRef.current.toFixed(3),
        arrived: phaseRef.current === 'arrived',
        playerAboard: aboard,
        player: {
          x: +p.x.toFixed(2),
          y: +p.y.toFixed(2),
          z: +p.z.toFixed(2),
          grounded: playerRuntime.grounded,
        },
        puzzlesSolved: useSaveStore.getState().puzzlesSolved,
      });
    }
  });

  const accent = bandColor('media');

  return (
    <>
      <RigidBody
        ref={bodyRef}
        type="kinematicPosition"
        position={[startX, dock[1], dock[2]]}
        colliders={false}
      >
        {/* Deck: floor collider (top at topY) — no falling through the car. */}
        <CuboidCollider args={[halfLen, 0.15, halfWid]} position={[0, topY - 0.15, 0]} />
        {/* Interior walls: sides + front (keep the player inside the ride). */}
        {[-1, 1].map((side) => (
          <CuboidCollider
            key={side}
            args={[halfLen, 0.9, 0.1]}
            position={[0, 0.95, side * (halfWid - 0.1)]}
          />
        ))}
        <CuboidCollider args={[0.1, 0.9, halfWid]} position={[halfLen - 0.1, 0.95, 0]} />
        {/* West door: sealed collider only while unpowered — dropped on power
            so the player can walk in (the door panel keeps sliding visually). */}
        {powered ? null : (
          <CuboidCollider args={[0.1, 0.9, halfWid]} position={[-halfLen + 0.1, 0.95, 0]} />
        )}

        <group ref={groupRef}>
          {/* Car shell — open-top graybox panels matching the colliders above
              (deck + side walls + front wall); interior stays walkable. */}
          <mesh position={[0, topY - 0.1, 0]} castShadow receiveShadow>
            <boxGeometry args={[size[0], 0.2, size[2]]} />
            <meshStandardMaterial color="#3a4250" roughness={0.7} metalness={0.4} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[0, 0.95, side * (halfWid - 0.1)]} castShadow>
              <boxGeometry args={[size[0], 1.8, 0.1]} />
              <meshStandardMaterial color="#4a5568" roughness={0.6} metalness={0.4} />
            </mesh>
          ))}
          <mesh position={[halfLen - 0.1, 0.95, 0]} castShadow>
            <boxGeometry args={[0.1, 1.8, size[2]]} />
            <meshStandardMaterial color="#4a5568" roughness={0.6} metalness={0.4} />
          </mesh>
          {/* West door panel (visual-only slide UP into the shell on power;
              its blocking collider is dropped the same frame — push-free). */}
          <mesh ref={doorRef} position={[-halfLen + 0.1, powered ? 2.75 : 0.95, 0]} castShadow>
            <boxGeometry args={[0.12, 1.8, size[2]]} />
            <meshStandardMaterial color="#4a5568" roughness={0.6} metalness={0.4} />
          </mesh>
          {/* Media accent strips on both side walls. */}
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[0, 1.2, side * (halfWid + 0.02)]}
              rotation-x={(side * Math.PI) / 2}
            >
              <planeGeometry args={[size[0] * 0.7, 0.22]} />
              <meshStandardMaterial
                color={accent}
                emissive={accent}
                emissiveIntensity={powered ? 0.5 : 1.1}
              />
            </mesh>
          ))}
          {/* Cab lamps: lit on power (spark → steady glow). */}
          {[-0.8, 0.8].map((lx) => (
            <mesh key={lx} position={[lx, 1.7, halfWid - 0.2]}>
              <sphereGeometry args={[0.14, 12, 10]} />
              <meshStandardMaterial
                color="#e8c86a"
                emissive="#e8c86a"
                emissiveIntensity={powered ? 1.8 : 0.08}
              />
            </mesh>
          ))}
          {/* Track wheels (graybox pairs). */}
          {[-halfLen + 0.5, halfLen - 0.5].map((wx) => (
            <mesh key={wx} position={[wx, topY - 0.28, 0]} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.18, 0.18, size[2] - 0.6, 12]} />
              <meshStandardMaterial color="#2a2620" roughness={0.8} metalness={0.2} />
            </mesh>
          ))}
        </group>
      </RigidBody>

      {/* Rails dressing east of the stub, through the arch (visual only). */}
      {[-0.75, 0.75].map((z) => (
        <mesh key={z} position={[76, 0.05, z]}>
          <boxGeometry args={[16, 0.1, 0.12]} />
          <meshStandardMaterial color="#3a3428" roughness={0.7} metalness={0.5} />
        </mesh>
      ))}
    </>
  );
}
