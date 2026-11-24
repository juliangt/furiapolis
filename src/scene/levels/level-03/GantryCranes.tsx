import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { KinematicCarrier } from '@/entities/KinematicCarrier';
import { WORLD_PALETTE } from '@/core/config';
import { gameEvents } from '@/core/events';
import { getGameDelta } from '@/core/time';
import { useSaveStore } from '@/core/store';
import { isCraneAligned } from '@/core/systems/craneAlignment';
import { getFrequencyNode, setReceiverBusy, setReceiverCurrentEffect } from '@/entities';
import { MovingPlatform } from '@/scene/MovingPlatform';
import {
  LEVEL_03_CRANE_HOLD_S,
  LEVEL_03_CRANES,
  type CraneConfig,
} from './level-03.data';

/**
 * PUZ-03-B — the 3 gantry cranes of muelle B (SPEC 09 §N3, E11 part 6 /
 * issue #12). Composed by `Level03`; all constants live in `LEVEL_03_CRANES`
 * and the pure alignment rule in `core/systems/craneAlignment.ts`.
 *
 * Loop per crane (refs only, rule 1):
 * - LATCHED (RF-087 flag `PUZ-03-B.grua-i`): the governance effect stays
 *   applied and the receiver pins busy — the rotor stays frozen at the
 *   aligned angle forever (restored on mount for solved flags).
 * - GOVERNED (an injection effect is present): the rotor is frozen, the hold
 *   countdown runs on the game clock (RF-137 — freezes while paused). If the
 *   frozen spin angle sits inside `toleranceRad` of `targetAngle`, the crane
 *   LATCHES: effect kept, receiver busy, container released (governance ref
 *   1 → the container carrier slides north over the river and freezes at the
 *   far extreme via `onArrive`). Otherwise the hold clears the effect after
 *   `LEVEL_03_CRANE_HOLD_S` and the player can retry (the rotor keeps
 *   spinning — the timing read stays fresh).
 * - UNGOVERNED: spinning; passing through the window without a freezing
 *   injection is NOT an alignment.
 *
 * SOLVE: when all three cranes latch, `markPuzzleSolved('PUZ-03-B')` fires
 * (once — the store dedupes). RESET on death/respawn (RF-087 family): an
 * UNSOLVED crane's effect/hold clear (its latch, if any, persists — the
 * containers it released stay released).
 *
 * Container restore (mount with a solved flag): the carrier renders with
 * origin/target SWAPPED and a frozen governance ref, so it parks at the OUT
 * extreme with zero motion — the released state reads identically without
 * replaying the slide. The mount decision reads the save store ONCE in the
 * useRef initializer (one-shot per level mount); live latches never re-render
 * (rule 1) — they drive the container through the governance ref instead.
 */

/** Per-crane mutable frame state (refs only — never React state). */
interface CraneFrameState {
  /** Live rotor spin angle (rad), written by the carrier's tick mirror. */
  angle: number;
  /** Game-clock seconds the current freezing injection has been held. */
  holdS: number;
  /** Latched (aligned + registered flag) — persists through resets. */
  latched: boolean;
  /** Guards the one-time latch write (effect + busy). */
  latchWritten: boolean;
}

/** The latch effect content (presence is what the governance binding reads). */
const CRANE_EFFECT = { speedScale: 1 };

/**
 * Container governance factors, keyed by carrier id (module-level record like
 * `targetingRuntime` — the crane list is module-constant, so per-component
 * refs would only force render-time ref reads). A mount effect resets the
 * factors for not-already-latched cranes, so a remount never inherits a live
 * release factor.
 */
const CONTAINER_SCALES: Record<string, { current: number }> = Object.fromEntries(
  LEVEL_03_CRANES.map((crane) => [crane.container.carrierId, { current: 0 }]),
);

function latchCrane(crane: CraneConfig): void {
  setReceiverCurrentEffect(crane.receiverId, CRANE_EFFECT);
  setReceiverBusy(crane.receiverId, true);
}

export function GantryCranes() {
  // One-shot mount decisions (lazy useState initializer — runs once per
  // level mount, never re-read): which cranes start already latched per the
  // save registry (RF-087 restore).
  const [mountLatched] = useState<boolean[]>(() =>
    LEVEL_03_CRANES.map((crane) => useSaveStore.getState().puzzlesSolved.includes(crane.flagId)),
  );
  // Stable per-crane frame state (rule 1: refs, mutated in the frame loop).
  const stateRef = useRef<CraneFrameState[]>(
    LEVEL_03_CRANES.map((crane, i) => ({
      angle: crane.crane.startAngle,
      holdS: 0,
      latched: mountLatched[i],
      latchWritten: mountLatched[i],
    })),
  );

  // Reset the container factors for NOT-already-latched cranes (a remount
  // must never inherit a live release factor from a previous mount).
  useEffect(() => {
    LEVEL_03_CRANES.forEach((crane, i) => {
      if (mountLatched[i]) return;
      CONTAINER_SCALES[crane.container.carrierId].current = 0;
    });
  }, [mountLatched]);

  // Follow save-registry changes (mount restore + save LOAD mid-session): a
  // flag present without this session's latch path still counts as latched,
  // and its governance write happens once so the rotor stays frozen.
  useEffect(() => {
    const sync = () => {
      const { puzzlesSolved } = useSaveStore.getState();
      LEVEL_03_CRANES.forEach((crane, i) => {
        if (!puzzlesSolved.includes(crane.flagId)) return;
        const state = stateRef.current[i];
        state.latched = true;
        if (!state.latchWritten) {
          state.latchWritten = true;
          latchCrane(crane);
        }
      });
    };
    sync();
    return useSaveStore.subscribe(sync);
  }, []);

  // Death/respawn reset (RF-087 family): an UNSOLVED crane's hold clears so
  // the retry starts fresh; latched cranes and their containers persist.
  useEffect(() => {
    const reset = () => {
      LEVEL_03_CRANES.forEach((crane, i) => {
        if (stateRef.current[i].latched) return;
        stateRef.current[i].holdS = 0;
        setReceiverCurrentEffect(crane.receiverId, null);
        setReceiverBusy(crane.receiverId, false);
      });
    };
    const offFell = gameEvents.on('player:fell', reset);
    const offDesync = gameEvents.on('harmony:desynced', reset);
    return () => {
      offFell();
      offDesync();
    };
  }, []);

  useFrame(() => {
    const delta = getGameDelta();
    LEVEL_03_CRANES.forEach((crane, i) => {
      const state = stateRef.current[i];
      if (state.latched) return; // frozen forever; nothing to re-check

      const node = getFrequencyNode(crane.receiverId);
      if (!node?.currentEffect) {
        // Ungoverned: spinning. The window only counts while frozen.
        state.holdS = 0;
        return;
      }

      // Governed (frozen): check the alignment window first — a frozen crane
      // inside the window latches instantly (no hold wait needed).
      if (isCraneAligned(state.angle, crane.targetAngle, crane.toleranceRad)) {
        state.latched = true;
        state.latchWritten = true;
        latchCrane(crane);
        CONTAINER_SCALES[crane.container.carrierId].current = 1;
        // Solve check: all three latched → PUZ-03-B done (store dedupes).
        if (stateRef.current.every((entry) => entry.latched)) {
          useSaveStore.getState().markPuzzleSolved('PUZ-03-B');
        }
        return;
      }

      // Frozen OUTSIDE the window: hold, then free the receiver for a retry.
      state.holdS += delta;
      if (state.holdS >= LEVEL_03_CRANE_HOLD_S) {
        state.holdS = 0;
        setReceiverCurrentEffect(crane.receiverId, null);
        setReceiverBusy(crane.receiverId, false);
      }
    });
  });

  return (
    <>
      {/* ── The 3 rotor cranes (frequency governance freezes them). ── */}
      {LEVEL_03_CRANES.map((crane, i) => (
        <MovingPlatform
          key={crane.crane.carrierId}
          config={{
            id: crane.crane.carrierId,
            mode: 'rotor',
            origin: crane.crane.center,
            size: [crane.crane.diameter, crane.crane.thickness, crane.crane.diameter],
            angularSpeed: crane.crane.angularSpeed,
            startAngle: crane.crane.startAngle,
            color: '#5d6f9c',
            onOrbitTick: (angle) => {
              stateRef.current[i].angle = angle;
            },
          }}
          frequency={{ receiverId: crane.receiverId, slowSpeedScale: 0 }}
        />
      ))}

      {/* Fixed floor rings at each target angle (alignment legibility: park
          the deck's gold marker over the ring). */}
      {LEVEL_03_CRANES.map((crane) => {
        const radius = crane.crane.diameter / 2 + 0.35;
        const [cx, , cz] = crane.crane.center;
        // Angle convention: from +X toward +Z (KinematicCarrier orbit).
        const px = cx + Math.cos(crane.targetAngle) * radius;
        const pz = cz + Math.sin(crane.targetAngle) * radius;
        return (
          <mesh key={`plate-${crane.id}`} position={[px, 0.11, pz]} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.5, 0.8, 24]} />
            <meshBasicMaterial color={WORLD_PALETTE.accentGold} />
          </mesh>
        );
      })}

      {/* ── Suspended containers (linear carriers, governance-ref driven).
          A mount-time latch renders SWAPPED (parked at the OUT extreme,
          frozen); a live latch releases via the governance ref and freezes
          at the far extreme through onArrive. ── */}
      {LEVEL_03_CRANES.map((crane, i) => {
        const swapped = mountLatched[i];
        return (
          <KinematicCarrier
            key={crane.container.carrierId}
            id={crane.container.carrierId}
            axis="z"
            origin={swapped ? crane.container.target : crane.container.origin}
            target={swapped ? crane.container.origin : crane.container.target}
            size={crane.container.size}
            cruiseSpeed={crane.container.cruiseSpeed}
            governanceRef={CONTAINER_SCALES[crane.container.carrierId]}
            rideMarginXZ={[0.4, 0.4]}
            color="#8a94a8"
            onArrive={(extreme) => {
              // Freeze at the OUT extreme (one-way release); the mount-at-
              // origin pose never fires an arrival (snap-edge only).
              if (extreme === 'target') {
                CONTAINER_SCALES[crane.container.carrierId].current = 0;
              }
            }}
          />
        );
      })}
    </>
  );
}
