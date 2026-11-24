import { useEffect, useRef, useState } from 'react'; // one-shot flips only
import { useFrame } from '@react-three/fiber';
import { CuboidCollider } from '@react-three/rapier';
import type { Mesh } from 'three';
import { isRidingCarrier } from '@/core/systems/carrier';
import { bandColor, getNextLevelId } from '@/core/config';
import { useSaveStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { gameEvents } from '@/core/events';
import { getFrequencyNode } from '@/entities/frequencyNodeRuntime';
import { KinematicCarrier } from '@/entities/KinematicCarrier';
import { playerRuntime } from '@/entities/playerRuntime';
import { LEVEL_01, LEVEL_01_FUNICULAR } from './level-01.data';

/**
 * PUZ-01-D mechanism — funicular + level exit (SPEC 09 N1 beat ⑥, E07 part
 * 6, E07c part 5). Composed by `Level01.tsx`; all constants live in
 * `LEVEL_01_FUNICULAR` (level-01.data.ts).
 *
 * MIGRATION (E07c part 5): the ride motion IS a `KinematicCarrier` now
 * (axis x, dock → end-of-track, cruise/accel/brake from data) — the entity
 * owns the body, the eased profile and the SPEC 13 §5 carry (delta +
 * velocity for the jump). This component only owns the PUZZLE layer:
 *
 * - POWER: injecting MEDIA 40 Hz into `rx.n1.funicular` delivers
 *   `targetState: 'funicular.depart'` (standard receiver effect table).
 *   The component reads the runtime each frame (same pattern as
 *   WagonPuzzle), lights the car lamps, registers the `powered` flag in the
 *   save store and opens the west door by dropping its collider (the door
 *   panel keeps sliding visually; it moves away from the approach —
 *   push-free).
 * - BOARDING: detected purely geometrically (`isRidingCarrier` over the
 *   interior AABB — `boardBand` in data). A short dwell (`departDelayS`)
 *   fires before departure — timer choice: no extra interaction inside the
 *   car, the ride reads as an automatic cinematic exit. Stepping out during
 *   the dwell restarts the timer.
 * - DEPARTURE: the carrier gate (`active`) opens when the dwell completes;
 *   `onArrive('target')` closes it again at end-of-track (one-way ride —
 *   the carrier never reverses).
 * - LEVEL END: reaching end-of-track emits
 *   `level:completed {levelId: 'level-01', nextLevelId}` once (the next id
 *   comes from the manifest — `null` while N1 is the last level) and
 *   registers `PUZ-01-D` solved in the save store (RF-087). The campaign
 *   scene advances on a non-null `nextLevelId`; the UI layer
 *   (`LevelCompletedOverlay`, mounted by the HUD) listens on the bus and
 *   shows the end-of-demo panel at the end of the campaign — E08/E19
 *   replace it with the real valve/balance screen.
 * - PERSISTENCE: reload with the `powered` flag restores the car already
 *   powered (lamps lit, door open, waiting for boarding); reload with
 *   `PUZ-01-D` solved restores the car departed (parked at end-of-track —
 *   the carrier mounts with origin = target = endX, a zero-length parked
 *   cycle) — the `level:completed` overlay is NOT re-shown on reload
 *   (one-shot per session, placeholder behavior documented).
 *
 * No per-frame React state: powered/arrived flips are one-shot (`useState`
 * mirrors), the ride motion lives inside the carrier, the door slide mutates
 * a mesh transform in its own `useFrame`.
 */

type RidePhase = 'docked' | 'boarding' | 'riding' | 'arrived';

/** Car shell dressing riding INSIDE the carrier body (walls, door, lamps). */
function FunicularBody({
  size,
  topY,
  powered,
  door,
}: {
  size: readonly number[];
  topY: number;
  powered: boolean;
  door: { openSpeed: number; openY: number };
}) {
  const halfLen = size[0] / 2;
  const halfWid = size[2] / 2;
  const doorRef = useRef<Mesh>(null);
  const accent = bandColor('media');

  // Door panel slide (visual-only; the blocking collider drops on power).
  // Simulation delta (RF-137): the slide freezes while paused/hidden.
  useFrame(() => {
    const doorPanel = doorRef.current;
    if (doorPanel && powered && doorPanel.position.y < door.openY) {
      const delta = getGameDelta();
      doorPanel.position.y = Math.min(door.openY, doorPanel.position.y + door.openSpeed * delta);
    }
  });

  return (
    <group>
      {/* Car shell — open-top graybox panels matching the wall colliders below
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
      <mesh ref={doorRef} position={[-halfLen + 0.1, powered ? door.openY : 0.95, 0]} castShadow>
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
  );
}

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
    departDelayS,
    door,
    boardBand,
    rideBand,
  } = LEVEL_01_FUNICULAR;

  const halfLen = size[0] / 2;
  const halfWid = size[2] / 2;

  // One-shot mirrors (render only on power/arrive — never per frame).
  const restoredArrived = useSaveStore.getState().puzzlesSolved.includes(puzzleId);
  const [powered, setPowered] = useState(() =>
    useSaveStore.getState().puzzlesSolved.includes(poweredFlag),
  );
  const poweredRef = useRef(powered);

  useEffect(() => {
    poweredRef.current = powered;
  }, [powered]);

  // Ride phase: one-shot state flips (docked → boarding → riding → arrived)
  // with a ref mirror so the frame loop reads without stale closures.
  const [phase, setPhase] = useState<RidePhase>(restoredArrived ? 'arrived' : 'docked');
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  const setRidePhase = (next: RidePhase) => {
    phaseRef.current = next;
    setPhase(next);
  };
  const boardTimerRef = useRef(0);
  const completedRef = useRef(restoredArrived);
  // Carrier X mirror (feeds the boarding test and the DEV telemetry).
  const xRef = useRef(restoredArrived ? endX : dock[0]);

  // Carrier geometry: deck top must land at `topY` and, once arrived, the
  // car parks at end-of-track (zero-length cycle = parked forever).
  const deckThickness = 0.2;
  const origin: [number, number, number] = restoredArrived ? [endX, dock[1], dock[2]] : [dock[0], dock[1], dock[2]];
  const target: [number, number, number] = restoredArrived ? [endX, dock[1], dock[2]] : [endX, dock[1], dock[2]];

  const completeArrival = () => {
    setRidePhase('arrived');
    if (!completedRef.current) {
      completedRef.current = true;
      useSaveStore.getState().markPuzzleSolved(puzzleId);
      gameEvents.emit('level:completed', {
        levelId: LEVEL_01.id,
        nextLevelId: getNextLevelId(LEVEL_01.id),
      });
      console.info(`[level-01] ${puzzleId}: ride complete — level:completed emitted`);
    }
  };

  useFrame(() => {
    // Simulation delta (RF-137): boarding dwell freezes while paused/hidden
    // (the ride motion itself lives inside the carrier, on the same clock).
    const delta = getGameDelta();

    const p = playerRuntime.position;
    const aboard = isRidingCarrier(
      p,
      {
        centerX: xRef.current,
        centerZ: dock[2],
        topY,
        halfX: halfLen,
        halfZ: halfWid,
        marginX: boardBand.marginX,
        marginZ: boardBand.marginZ,
      },
      boardBand.bandAbove,
    );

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
      setRidePhase('boarding');
      boardTimerRef.current = departDelayS;
    } else if (phaseRef.current === 'boarding') {
      if (!aboard) {
        // Stepped out during the dwell — re-boarding restarts the timer.
        setRidePhase('docked');
      } else {
        boardTimerRef.current -= delta;
        if (boardTimerRef.current <= 0) {
          setRidePhase('riding');
          console.info(`[level-01] ${puzzleId}: funicular departing east`);
        }
      }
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

  return (
    <>
      {/* The ride: a gated KinematicCarrier (docked at `dock`, shuttles east
          to `endX` once the boarding dwell completes; arrival closes the gate
          — one-way). Interior wall colliders + deck ride INSIDE the body. */}
      <KinematicCarrier
        id="carrier.n1.funicular"
        axis="x"
        origin={origin}
        target={target}
        size={[size[0], deckThickness, size[2]]}
        cruiseSpeed={cruiseSpeed}
        accel={accel}
        dwellS={0}
        initialDirection={1}
        active={phase === 'riding'}
        rideMarginXZ={[rideBand.marginX, rideBand.marginZ]}
        rideBandAbove={rideBand.bandAbove}
        onArrive={(extreme) => {
          if (extreme === 'target') completeArrival();
        }}
        onCycleTick={(state) => {
          xRef.current = state.position;
        }}
      >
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
        <FunicularBody size={size} topY={topY} powered={powered} door={door} />
      </KinematicCarrier>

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
