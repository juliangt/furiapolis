import { create } from 'zustand';
import { FREQUENCY_CONFIG, LEVELS } from '../config';
import { gameEvents } from '../events';
import type { SlotState } from '../systems/frequency';
import { useHarmonyStore } from './harmonyStore';
import { useSaveStore } from './saveStore';
import { useToolStore } from './toolStore';

/**
 * In-memory checkpoint snapshot (issue #6 part 7 / SPEC 05 §3, SPEC 03 §7
 * case 5).
 *
 * The localStorage save (saveStore) persists checkpoints across sessions;
 * THIS store holds the session-scoped snapshot the respawn flow applies:
 * where the player reappears and which tool slots they get back. It is
 * captured on `checkpoint:requested` (CalibrationStation origins or balance
 * confirmations resolved to the level spawn baseline, via
 * `attachCheckpointCapture` called from the app entry) or
 * explicitly at scene spawn (baseline), and applied by the respawn
 * teleport in `Player`.
 *
 * Snapshot content (SPEC 05 §3 checkpoint shape, session flavor):
 * - transform: the station origin (respawn adds a small config offset so
 *   the player does not materialize inside the altar).
 * - harmony: always 100 (calibration checkpoints are taken at full
 *   Stability; the respawn applies `harmonyStore.restore()`).
 * - tool slots + active slot: shallow-copied — slot objects are treated as
 *   immutable by the tool store, so a fresh array is enough.
 * - puzzle flags: PLACEHOLDER — copied from the save store's registry;
 *   there is no puzzle system yet, so restore is a documented no-op hook.
 * - balance: deliberately NOT snapshotted. Balance decisions are
 *   irreversible (RF-044 / SPEC 05 §4.1): dying after a balance decision
 *   must NOT revert it, so `applyForRespawn` never touches the balance
 *   store (asserted in `checkpointStore.test.ts`).
 *
 * Enemy re-init: no enemies exist yet (E09). When they land, the respawn
 * owner should reset enemy FSMs from the snapshot's level/station ids —
 * documented hook in `HarmonyDeathSystem`.
 */

/** Structural position (no three.js types in core). */
export interface CheckpointPosition {
  x: number;
  y: number;
  z: number;
}

export interface CheckpointSnapshot {
  levelId: string;
  /** Producing station; `null` for spawn baselines (no station involved). */
  stationId: string | null;
  /** Station/spawn origin — the respawn adds the configured offset. */
  position: CheckpointPosition;
  yaw: number;
  /** Always 100: calibration checkpoints are taken at full Stability. */
  harmony: number;
  slots: SlotState[];
  activeSlotIndex: number;
  /** Placeholder registry copy (puzzle system arrives in a later episode). */
  puzzlesSolved: string[];
}

interface CheckpointStoreState {
  /** Last captured snapshot; `null` until the first capture. */
  snapshot: CheckpointSnapshot | null;

  /** Capture the current game state as the respawn checkpoint. */
  capture: (input: {
    levelId: string;
    stationId: string | null;
    position: CheckpointPosition;
    yaw: number;
  }) => void;
  /**
   * Apply the snapshot for a respawn: tool slots + active slot from the
   * checkpoint, puzzle flags restored (placeholder), and — when
   * `restoreHarmony` is set (desync death) — Stability back to 100. Falls
   * NEVER restore Stability (RF-004: falling is not damage), so they call
   * this with `restoreHarmony: false`.
   */
  applyForRespawn: (restoreHarmony: boolean) => void;
}

export const useCheckpointStore = create<CheckpointStoreState>()((set, get) => ({
  snapshot: null,

  capture: ({ levelId, stationId, position, yaw }) => {
    const tool = useToolStore.getState();
    set({
      snapshot: {
        levelId,
        stationId,
        position: { ...position },
        yaw,
        harmony: 100,
        slots: [...tool.slots],
        activeSlotIndex: tool.activeSlotIndex,
        puzzlesSolved: [...useSaveStore.getState().puzzlesSolved],
      },
    });
  },

  applyForRespawn: (restoreHarmony) => {
    const { snapshot } = get();
    const tool = useToolStore.getState();
    if (snapshot) {
      // SPEC 03 §7 case 5: slots keep their checkpoint content after death
      // (captures are disposable sessions and were never committed).
      useToolStore.setState({
        slots: [...snapshot.slots],
        activeSlotIndex: snapshot.activeSlotIndex,
        capture: { active: false, progress: 0, sourceId: null },
        pulseCharge: { active: false, progress: 0, sourceId: null },
      });
      // Puzzle flags placeholder: the registry is restored verbatim; the
      // puzzle system (later episode) will re-apply solved-state from here.
    } else {
      // No snapshot yet (death before any checkpoint): keep the pre-checkpoint
      // behavior — tool slots from the tool store's own baseline.
      tool.restoreCheckpoint();
    }
    if (restoreHarmony) {
      // Desync death: Stability back to 100, feedback tiers reset and the
      // `desynced` latch cleared (the 0-crossing event already fired once).
      useHarmonyStore.getState().restore();
    }
  },
}));

/** Selector: current snapshot (atomic). */
export const selectCheckpointSnapshot = (state: CheckpointStoreState) => state.snapshot;

/** Number of unlocked slots in a snapshot (observability helper for bridges). */
export function describeSnapshot(snapshot: CheckpointSnapshot): string {
  const slots = snapshot.slots
    .map((s) => (s.kind === 'filled' ? `${s.sample.hz}Hz` : s.kind))
    .join('|');
  return `${snapshot.stationId ?? 'spawn'} @ (${snapshot.position.x}, ${snapshot.position.z}) slots[${slots}] puzzles:${snapshot.puzzlesSolved.length} (max ${FREQUENCY_CONFIG.slots.count})`;
}

let captureAttached = false;

/**
 * Wire the in-memory capture to `checkpoint:requested` (CalibrationStation
 * completions AND balance confirmations). Idempotent — safe to call from the
 * app entry even under React StrictMode double-mounts. Called from `main.tsx`
 * next to `attachSavePersistence`; kept in THIS module (not saveStore) so the
 * dependency stays one-directional (checkpointStore → saveStore).
 */
export function attachCheckpointCapture(): void {
  if (captureAttached) return;
  captureAttached = true;
  gameEvents.on('checkpoint:requested', ({ stationId, levelId, origin }) => {
    if (origin) {
      // Station sources carry the altar origin; the respawn adds the
      // configured offset on top of it (Player respawn teleport).
      useCheckpointStore.getState().capture({ levelId, stationId, position: origin, yaw: 0 });
      return;
    }
    // No origin (balance confirmation, SPEC 05 §4.1): resolve the respawn
    // transform from the level config's spawn baseline (XZ position + yaw,
    // same shape `LevelSpawn` captures at scene mount). Unknown level ids
    // (config error) are skipped — there is no sane transform to fall back to.
    const level = LEVELS.find((entry) => entry.id === levelId);
    if (!level) return;
    useCheckpointStore.getState().capture({
      levelId,
      stationId,
      position: { x: level.spawn.position[0], y: 0, z: level.spawn.position[1] },
      yaw: level.spawn.yaw,
    });
  });
}
