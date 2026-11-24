import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { BlenderAsset } from '@/assets-pipeline';
import { useSaveStore } from '@/core/store';
import { gameEvents } from '@/core/events';
import { getGameDelta } from '@/core/time';
import { getFrequencyNode, setReceiverCurrentEffect } from '@/entities';
import {
  LEVEL_04_CHAMBER_WALLS,
  LEVEL_04_PUZZLE_A,
  LEVEL_04_WATER_MARKS,
} from './level-04.data';

/**
 * PUZ-04-A — the sealed LEVEL CHAMBER puzzle (SPEC 09 §N4, E12 part 4 /
 * issue #13). Composed by `Level04`; all constants live in
 * `LEVEL_04_PUZZLE_A`. One chamber + one pump receiver:
 *
 * - INJECT media (phase +1) into `rx.n4.bomba` → the chamber FILLS; the
 *   floating deck lifts the player to the 2.62 m shelf → mezzanine →
 *   `tv.n4.subida` latches `PUZ-04-A.subida` (step 1).
 * - INJECT INVERTED (phase −1, RF-013) → the chamber DRAINS; the submerged
 *   mouth of the LOWER PASSAGE dries out → `tv.n4.paso` latches
 *   `PUZ-04-A` (step 2, only AFTER the step-1 latch — the intended order is
 *   enforced, the diegetic water marks + plates make it legible).
 * - RF-087 persistence: both flags live in the save registry; the trigger
 *   latches restore on mount (no scene state to re-apply — the pump itself
 *   is DELIBERATELY never latched: both directions stay re-injectable, the
 *   chamber is a tool, not a one-shot gate).
 * - Interim hold (both solved and unsolved — the pump is reusable): an
 *   injected effect holds for `effectHoldS` (16 s ≫ the 4.5 s fill/drain at
 *   1.2 m/s), then the receiver frees. A mid-ride clear just lowers the
 *   deck back — re-inject, no loss, no soft-lock.
 *
 * Zero React state (rule 1): the hold countdown is a ref on the game clock
 * (RF-137: freezes while paused). Solve writes are event-driven (trigger
 * rate, never frame rate).
 *
 * Dev bridges (DEV-only): `__pumpN4(1|-1|0)` performs the SAME write the
 * accepted-injection pipeline does (setReceiverCurrentEffect + busy pin) so
 * the chamber is drivable headlessly, and `__n4State()` reads the latch
 * flags + live chamber mirror (mirrors the WaterChamberRoom bridges).
 */

/** Latch flag of step 1, derived once (module scope — pure data read). */
const { puzzleId, climbFlagId, receiverId, effectHoldS, climbTrigger, passageTrigger } =
  LEVEL_04_PUZZLE_A;

export function Puzzle04A() {
  // Interim hold countdown (game-clock seconds, ref only).
  const holdRef = useRef(0);

  // Solve path: zone triggers latch the two steps IN SEQUENCE (RF-087).
  // Event-driven; the store dedupes (idempotent).
  useEffect(() => {
    return gameEvents.on('trigger:entered', ({ id }) => {
      const solved = useSaveStore.getState().puzzlesSolved;
      if (id === climbTrigger.id) {
        useSaveStore.getState().markPuzzleSolved(climbFlagId);
      } else if (id === passageTrigger.id && solved.includes(climbFlagId)) {
        useSaveStore.getState().markPuzzleSolved(puzzleId);
      }
    });
  }, []);

  // Interim hold: clears the injected pump effect after the window so either
  // direction can be re-injected. Runs regardless of the solve state (the
  // pump is a reusable tool — never pinned busy by the latch).
  useFrame(() => {
    const node = getFrequencyNode(receiverId);
    if (!node) return;
    if (node.currentEffect) {
      if (holdRef.current === 0) holdRef.current = effectHoldS;
      holdRef.current = Math.max(0, holdRef.current - getGameDelta());
      if (holdRef.current === 0) {
        setReceiverCurrentEffect(receiverId, null);
      }
    } else {
      holdRef.current = 0;
    }
  });

  // Dev bridges (same pattern as the E12 sandbox room + LevelToolBridge).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__pumpN4 = (pump: -1 | 0 | 1) => {
      if (pump === 0) {
        setReceiverCurrentEffect(receiverId, null);
      } else {
        setReceiverCurrentEffect(receiverId, { direction: pump });
      }
    };
    bridge.__n4State = () => {
      const solved = useSaveStore.getState().puzzlesSolved;
      return {
        climb: solved.includes(climbFlagId),
        solved: solved.includes(puzzleId),
        flags: solved.filter((id) => id.startsWith('PUZ-04')),
      };
    };
    return () => {
      delete bridge.__pumpN4;
      delete bridge.__n4State;
    };
  }, []);

  return null;
}

// ---------------------------------------------------------------------------
// ChamberShell — the sealed tank's fixed collision boxes, purely from
// `LEVEL_04_CHAMBER_WALLS` (openings carved in the data). E12 props task:
// the graybox wall MESHES were replaced by `prop.n4.pressure-chamber`, which
// rebuilds the same wall boxes box-for-box (origin at the base center,
// world (40, −3, −2)) — pure visual swap: the CuboidColliders, water
// behavior and raycast results are untouched, so the proxy is collider-free
// (RF-131). No per-frame work: static rigid bodies.
// ---------------------------------------------------------------------------

export function ChamberShell() {
  return (
    <>
      <BlenderAsset asset="prop.n4.pressure-chamber" position={[40, -3, -2]} />
      {LEVEL_04_CHAMBER_WALLS.map((wall, index) => (
        <RigidBody key={index} type="fixed" colliders={false} position={wall.position}>
          <CuboidCollider args={[wall.size[0] / 2, wall.size[1] / 2, wall.size[2] / 2]} friction={0.9} />
        </RigidBody>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// WaterMarks — diegetic stain lines on the chamber walls (SPEC 09 §N4
// legibility): one dark teal line per configured level (FULL surface and the
// lower-passage mouth crown). Cheap static meshes — no collision.
// ---------------------------------------------------------------------------

export function WaterMarks() {
  const { levels, minX, maxX, minZ, maxZ, wallInset } = LEVEL_04_WATER_MARKS;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const hx = (maxX - minX) / 2 - wallInset;
  const hz = (maxZ - minZ) / 2 - wallInset;
  return (
    <>
      {levels.map((level) => (
        <group key={level}>
          {/* North + south wall lines (run along X). */}
          <mesh position={[cx, level, minZ + wallInset]}>
            <boxGeometry args={[hx * 2, 0.1, 0.04]} />
            <meshBasicMaterial color="#2e5a66" />
          </mesh>
          <mesh position={[cx, level, maxZ - wallInset]}>
            <boxGeometry args={[hx * 2, 0.1, 0.04]} />
            <meshBasicMaterial color="#2e5a66" />
          </mesh>
          {/* West + east wall lines (run along Z). */}
          <mesh position={[minX + wallInset, level, cz]}>
            <boxGeometry args={[0.04, 0.1, hz * 2]} />
            <meshBasicMaterial color="#2e5a66" />
          </mesh>
          <mesh position={[maxX - wallInset, level, cz]}>
            <boxGeometry args={[0.04, 0.1, hz * 2]} />
            <meshBasicMaterial color="#2e5a66" />
          </mesh>
        </group>
      ))}
    </>
  );
}
