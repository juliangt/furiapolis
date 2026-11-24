import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import type { Mesh, MeshStandardMaterial } from 'three';
import { useSaveStore } from '@/core/store';
import { gameEvents } from '@/core/events';
import { getGameDelta } from '@/core/time';
import { getWatcherConeRegistrations, registerDetectionOccluder } from '@/core/systems';
import { getFrequencyNode, setReceiverCurrentEffect } from '@/entities';
import { LEVEL_04_PUZZLE_C } from './level-04.data';

/**
 * PUZ-04-C — the COLUMN-HALL CROSSING (SPEC 09 §N4, E12 part 6 / issue #13).
 * Composed by `Level04`; all constants live in `LEVEL_04_PUZZLE_C` (plus the
 * `LEVEL_04_WATCHER_ROUTES` intro tuning and the `LEVEL_04_OCCLUDERS` door
 * gates, both consumed by `Level04` directly). This component owns:
 *
 * - STEAM COLUMNS (frequency-controlled dynamic occluders, SPEC 07 §0.1
 *   condition 2): injecting MEDIA at a column's receiver releases the plume
 *   for `steamHoldS` (10 s ≫ one lane crossing against a 0.6 m/s watcher).
 *   While the plume is up its sensor-collider body is REGISTERED in
 *   `core/systems/detectionOccluders` — rays from the watchers' eyes break
 *   against it (verified with the detection telemetry), while the player
 *   walks straight through the sensor. Steam OFF (default) = sight lines
 *   open: the cover is something the player creates and spends.
 * - SOLVE: the east-exit trigger `tv.n4.cruza` latches `PUZ-04-C` (RF-087,
 *   idempotent, restore-on-mount via the save registry) — a traversal
 *   puzzle with no receiver (PUZ-03-C convention).
 * - "RELOJ" MARKERS (SPEC 09 §N4 zonas seguras visibles): each floor clock
 *   reads its linked watcher's cone registration and turns the pointer to
 *   the watcher's LIVE yaw — the player times the lane crossing off the
 *   dial without opening Visión. Ring color mirrors the FSM phase.
 *
 * Zero React state (rule 1): hold countdowns are refs on the game clock
 * (RF-137); the solve is event-driven (trigger rate, never frame rate).
 *
 * Dev bridges (DEV-only): `__n4C()` reads solve + steam state;
 * `__n4Steam(index)` performs the SAME write the accepted-injection pipeline
 * does (setReceiverCurrentEffect) — headless drivable.
 */

const { puzzleId, steam, steamHoldS, solveTrigger, relojMarkers } = LEVEL_04_PUZZLE_C;

export function Puzzle04C() {
  // Steam hold countdowns (game-clock seconds, ref only — index by column).
  const holdsRef = useRef<number[]>(steam.map(() => 0));
  // Occluder unregister fns per column (set while the plume is up).
  const unregisterRef = useRef<Array<(() => void) | null>>(steam.map(() => null));

  // Solve path: the east-exit trigger latches the puzzle (idempotent store).
  useEffect(() => {
    return gameEvents.on('trigger:entered', ({ id }) => {
      if (id === solveTrigger.id) {
        useSaveStore.getState().markPuzzleSolved(puzzleId);
      }
    });
  }, []);

  useFrame(() => {
    const dt = getGameDelta();
    for (const [index, column] of steam.entries()) {
      const node = getFrequencyNode(column.receiverId);
      if (node?.currentEffect) {
        setReceiverCurrentEffect(column.receiverId, null);
        holdsRef.current[index] = steamHoldS;
        console.info(`[level-04] ${puzzleId}: steam ${column.id} released for ${steamHoldS} s — sight lines cut`);
      }
      if (holdsRef.current[index] > 0) {
        holdsRef.current[index] = Math.max(0, holdsRef.current[index] - dt);
        if (holdsRef.current[index] === 0) {
          unregisterRef.current[index]?.();
          unregisterRef.current[index] = null;
          console.info(`[level-04] ${puzzleId}: steam ${column.id} cleared — sight lines open`);
        }
      }
    }
  });

  // Dev bridges (same pattern as the other N4 puzzles).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__n4C = () => {
      const solved = useSaveStore.getState().puzzlesSolved.includes(puzzleId);
      return { solved, steamUp: holdsRef.current.map((hold) => hold > 0) };
    };
    // Performs the SAME write the accepted-injection pipeline does.
    bridge.__n4Steam = (index: number) => {
      setReceiverCurrentEffect(steam[index].receiverId, { direction: 1 });
    };
    return () => {
      delete bridge.__n4C;
      delete bridge.__n4Steam;
    };
  }, []);

  return (
    <>
      {steam.map((column, index) => (
        <SteamColumn key={column.id} index={index} column={column} holdsRef={holdsRef} unregisterRef={unregisterRef} />
      ))}
      {relojMarkers.map((marker) => (
        <RelojMarker key={marker.id} watcherId={marker.watcherId} position={marker.position} />
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// SteamColumn — sensor body (the player walks through; rays still hit it) +
// translucent plume. The rigid-body handle joins the dynamic-occluder
// registry exactly while the plume is up: the SAME geometry the player sees
// cutting through is the geometry the detection rays break on (SPEC 07
// §0.1: "el vapor y las compuertas cortan la línea de visión").
// ---------------------------------------------------------------------------

interface SteamColumnProps {
  index: number;
  column: { id: string; position: readonly number[]; size: readonly number[] };
  holdsRef: { current: number[] };
  unregisterRef: { current: Array<(() => void) | null> };
}

function SteamColumn({ index, column, holdsRef, unregisterRef }: SteamColumnProps) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const materialRef = useRef<MeshStandardMaterial>(null);
  const registeredRef = useRef(false);
  const [x, , z] = column.position;
  const [sx, sy, sz] = column.size;

  // Registry hygiene (same contract as `DetectionOccluder`): an unmount
  // while the plume is UP (level exit mid-steam) must not leave the stale
  // rigid-body handle registered as a dynamic occluder.
  useEffect(
    () => () => {
      unregisterRef.current[index]?.();
      unregisterRef.current[index] = null;
    },
    [index, unregisterRef],
  );

  useFrame((_state, rawDelta) => {
    // Mirror the game-clock hold into registry membership + plume opacity.
    const hold = holdsRef.current[index] ?? 0;
    const active = hold > 0;
    const handle = bodyRef.current?.handle;
    if (active && !registeredRef.current && handle !== undefined) {
      unregisterRef.current[index]?.();
      unregisterRef.current[index] = registerDetectionOccluder(handle);
      registeredRef.current = true;
    } else if (!active && registeredRef.current) {
      unregisterRef.current[index]?.();
      unregisterRef.current[index] = null;
      registeredRef.current = false;
    }
    const material = materialRef.current;
    if (material) {
      // Ease the opacity toward the target (avoid per-frame material churn).
      const target = active ? 0.4 : 0.05;
      material.opacity += (target - material.opacity) * Math.min(1, rawDelta * 8);
    }
  });

  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" colliders={false} position={[x, sy / 2, z]}>
      {/* Sensor: never blocks the player, but the occlusion ray hits it. */}
      <CuboidCollider args={[sx / 2, sy / 2, sz / 2]} sensor />
      <mesh>
        <cylinderGeometry args={[sx / 2, sx / 2, sy, 12, 1, true]} />
        <meshStandardMaterial
          ref={materialRef}
          color="#b8ccd4"
          transparent
          opacity={0.05}
          roughness={0.9}
          side={2}
          depthWrite={false}
        />
      </mesh>
    </RigidBody>
  );
}

// ---------------------------------------------------------------------------
// RelojMarker — floor "clock" for a watcher's lane (SPEC 09 §N4 safe zones):
// ring + pointer tracking the watcher's live yaw from the cone registry (the
// SAME data Vision draws, RF-065). Amber ring while patrolling, red on
// alert/chase — material/rotation mutations only (rule 1).
// ---------------------------------------------------------------------------

const RELOJ_AMBER = '#d8b84a';
const RELOJ_RED = '#e4572e';

function RelojMarker({ watcherId, position }: { watcherId: string; position: readonly number[] }) {
  const pointerRef = useRef<Mesh>(null);
  const ringMaterialRef = useRef<MeshStandardMaterial>(null);

  useFrame(() => {
    const registration = getWatcherConeRegistrations().find((entry) => entry.id === watcherId);
    const pointer = pointerRef.current;
    if (registration && pointer) {
      // The cone opens along (sin yaw, 0, cos yaw): rotate the needle to it.
      pointer.rotation.y = registration.state.yaw;
    }
    const ring = ringMaterialRef.current;
    if (ring && registration) {
      const alert = registration.state.state === 'alert' || registration.state.state === 'chase';
      const hex = alert ? RELOJ_RED : RELOJ_AMBER;
      if (ring.emissive.getHexString() !== hex.slice(1)) {
        ring.emissive.set(hex);
        ring.color.set(hex);
      }
    }
  });

  return (
    <group position={[position[0], position[1], position[2]]}>
      {/* Dial ring (flat on the floor). */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.9, 1.1, 32]} />
        <meshStandardMaterial
          ref={ringMaterialRef}
          color={RELOJ_AMBER}
          emissive={RELOJ_AMBER}
          emissiveIntensity={0.6}
          side={2}
        />
      </mesh>
      {/* Needle: slab offset off-center so it reads as a dial pointer. */}
      <mesh ref={pointerRef} position={[0, 0.02, 0.4]}>
        <boxGeometry args={[0.08, 0.02, 0.8]} />
        <meshStandardMaterial color="#e8dcc0" emissive="#e8dcc0" emissiveIntensity={0.4} />
      </mesh>
    </group>
  );
}
