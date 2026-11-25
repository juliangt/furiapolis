import { create } from 'zustand';
import {
  BOSS_CONFIG,
  BOSS_PHASES,
  bossPhaseForStation,
  bossPhaseIndex,
  getBossPhase,
  type BossPhaseId,
} from '../config';
import { gameEvents } from '../events';
import {
  decideBossTransition,
  initialBossTimers,
  isF3OverrideActive,
  retryPhase,
  stepWatchersNeutralizedHold,
  tickBossTimers,
  type BossTimerState,
} from '../systems/bossPhases';

/**
 * Boss MOLOCH orchestration store (E16 / issue #17 — SPEC 08 §5: "El estado
 * del jefe vive en `bossStore` (fase, reguladores, timers)").
 *
 * Data-driven from `core/config/boss.config.ts`: the store holds NO phase
 * constants — per-phase regulator quotas, attack-timer periods and
 * checkpoint stations all come from the config. The pure transition rules
 * (`core/systems/bossPhases.ts`) do the math; the store only holds state
 * and emits events (`boss:phase-changed`, `boss:attack-fired`,
 * `boss:regulator-destroyed`).
 *
 * Frame rule (AGENTS.md #1): scene code calls `tick(deltaS)` from `useFrame`
 * via `useBossStore.getState()` — the frame loop never subscribes, so no
 * re-render storm. `tick` does write per-frame elapsed values into the
 * reactive state (same pattern as `harmonyStore` timers); consumers select
 * them only when they need them (UI/debug).
 *
 * Retry-at-phase (RF-074 / SPEC 08 §5): `checkpointPhase` tracks the
 * highest phase REACHED this session. Death / fall → `resetForAttempt()`
 * restarts the CURRENT phase (regulators and timers reset, phase kept) —
 * never a rewind to F1. Session-scoped only: the store is in-memory, and on
 * reload the arena Calibration Stations re-anchor the phase via
 * `noteCheckpointStation` (wired in `attachBossCheckpointSync`, SPEC 08 §5:
 * entrada → F1, central → F3).
 */

interface BossStoreState {
  /** Current phase id (SPEC 08 §2–§4). */
  phase: BossPhaseId;
  /** Seconds elapsed in the current phase (drives future phase music/FX). */
  phaseElapsedS: number;
  /** Regulators neutralized in the current phase. */
  regulatorsDestroyed: number;
  /** Accumulated attack timers of the current phase (id → seconds). */
  attackElapsedS: BossTimerState;
  /**
   * Seconds ALL boss watchers have been SIMULTANEOUSLY neutralized
   * (continuous — resets to 0 when any one recovers; SPEC 08 §3 apertura
   * co-condition). Phase-2 only; fed by `watcher:stun-changed` edges.
   */
  watchersNeutralizedS: number;
  /** Live stun flag per boss watcher id (`boss.watcher-30`, ...). */
  watcherStunned: Record<string, boolean>;
  /**
   * Highest phase reached this session (RF-074 retry anchor). In-memory
   * only: NOT persisted across reloads (SPEC 08 §5 v1.1 note).
   */
  checkpointPhase: BossPhaseId;
  /** True once the phase-3 victory sequence completes (wired in a later part). */
  defeated: boolean;

  /**
   * Advance the frame: phase clock + attack timers. Fires
   * `boss:attack-fired` per timer whose period elapsed (behaviors for the
   * attacks themselves are implemented in E16 parts 3–5).
   */
  tick: (deltaS: number) => void;
  /** Register a neutralized regulator; auto-advances the phase when the quota is met. */
  registerRegulatorDestroyed: (regulatorId: string) => void;
  /**
   * Note a boss watcher's stun flip (SPEC 08 §3 co-condition input). The
   * hold freezes/reset through `tick`; a recovery resets it immediately.
   * Ids outside the boss watcher family are ignored.
   */
  noteWatcherStunned: (watcherId: string, stunned: boolean) => void;
  /**
   * Note an arena checkpoint capture (RF-074): if the station anchors a
   * boss phase (config mapping), that phase becomes the retry anchor.
   * Idempotent and monotonic (never rewinds to an earlier phase).
   */
  noteCheckpointStation: (stationId: string) => void;
  /**
   * Restart the fight for a retry: reset regulators, timers and phase
   * clock, resuming at `retryPhase(phase, checkpointPhase)` — the reached
   * phase, never F1 (SPEC 08 §5). Emits `boss:phase-changed` on re-entry.
   */
  resetForAttempt: () => void;
  /** Complete the fight (phase-3 victory sequence; wired in a later part). */
  markDefeated: () => void;
  /** Full reset to phase 1 (fresh arena entry / tests). */
  reset: () => void;
}

/** The boss watcher ids the F2 neutralization co-condition tracks. */
const BOSS_WATCHER_IDS: readonly string[] = BOSS_CONFIG.phase2.watchers.anglesDeg.map(
  (deg) => `boss.watcher-${deg}`,
);

function enterPhase(previous: BossPhaseId | null, next: BossPhaseId): Partial<BossStoreState> {
  const phaseConfig = getBossPhase(next);
  gameEvents.emit('boss:phase-changed', { previous, next });
  return {
    phase: next,
    phaseElapsedS: 0,
    regulatorsDestroyed: 0,
    attackElapsedS: initialBossTimers(phaseConfig.attackTimers),
    watchersNeutralizedS: 0,
    watcherStunned: {},
    checkpointPhase:
      previous === null || bossPhaseIndex(next) > bossPhaseIndex(previous)
        ? next
        : previous,
  };
}

/**
 * Re-evaluate the phase transition with the CURRENT inputs (regulator quota
 * + the SPEC 08 §3 watcher-neutralization hold for F2). Called from `tick`
 * (the hold accumulates per frame), `registerRegulatorDestroyed` and
 * `noteWatcherStunned` (edge inputs may complete the gate at any moment).
 * No-op when the pure rule says stay.
 */
function advanceIfOpen(
  set: (partial: Partial<BossStoreState>) => void,
  get: () => BossStoreState,
  holdDeltaS: number,
): void {
  const state = get();
  const phaseConfig = getBossPhase(state.phase);
  const allStunned = BOSS_WATCHER_IDS.every((id) => state.watcherStunned[id] ?? false);
  const holdS = stepWatchersNeutralizedHold(
    state.watchersNeutralizedS,
    allStunned,
    holdDeltaS,
  );
  if (holdS !== state.watchersNeutralizedS) {
    set({ watchersNeutralizedS: holdS });
  }
  const next = decideBossTransition(phaseConfig, state.regulatorsDestroyed, holdS);
  if (next && next !== state.phase) {
    set(enterPhase(state.phase, next) as Partial<BossStoreState>);
  }
}

export const useBossStore = create<BossStoreState>()((set, get) => ({
  phase: 'phase-1',
  phaseElapsedS: 0,
  regulatorsDestroyed: 0,
  attackElapsedS: initialBossTimers(getBossPhase('phase-1').attackTimers),
  watchersNeutralizedS: 0,
  watcherStunned: {},
  checkpointPhase: 'phase-1',
  defeated: false,

  tick: (deltaS) => {
    const state = get();
    const phaseConfig = getBossPhase(state.phase);
    const { timers, fired } = tickBossTimers(
      phaseConfig.attackTimers,
      state.attackElapsedS,
      deltaS,
    );
    set({ phaseElapsedS: state.phaseElapsedS + deltaS, attackElapsedS: timers });
    for (const timerId of fired) {
      gameEvents.emit('boss:attack-fired', { timerId, phase: state.phase });
    }
    advanceIfOpen(set, get, deltaS);
  },

  registerRegulatorDestroyed: (_regulatorId) => {
    const state = get();
    const phaseConfig = getBossPhase(state.phase);
    const total = state.regulatorsDestroyed + 1;
    set({ regulatorsDestroyed: total });
    gameEvents.emit('boss:regulator-destroyed', {
      phase: state.phase,
      total,
      required: phaseConfig.regulators,
    });
    advanceIfOpen(set, get, 0);
  },

  noteWatcherStunned: (watcherId, stunned) => {
    if (!BOSS_WATCHER_IDS.includes(watcherId)) return;
    const state = get();
    if ((state.watcherStunned[watcherId] ?? false) === stunned) return;
    set({ watcherStunned: { ...state.watcherStunned, [watcherId]: stunned } });
    advanceIfOpen(set, get, 0);
  },

  noteCheckpointStation: (stationId) => {
    const phase = bossPhaseForStation(stationId);
    if (!phase) return;
    const { checkpointPhase } = get();
    if (bossPhaseIndex(phase) > bossPhaseIndex(checkpointPhase)) {
      set({ checkpointPhase: phase });
    }
  },

  resetForAttempt: () => {
    const state = get();
    const phase = retryPhase(state.phase, state.checkpointPhase);
    // Re-enter the retry phase: fresh regulators/timers (SPEC 08 §5 "F1 con
    // reguladores limpios" — same rule per phase). If the phase is unchanged
    // this still re-emits `boss:phase-changed` so listeners re-arm per attempt.
    set({ defeated: false, ...enterPhase(state.phase, phase) } as Partial<BossStoreState>);
  },

  markDefeated: () => {
    if (get().defeated) return; // latched — Armonía Cero fires once
    set({ defeated: true });
    gameEvents.emit('boss:defeated', { phase: get().phase });
  },

  reset: () => {
    set({ defeated: false, ...enterPhase(null, 'phase-1') } as Partial<BossStoreState>);
  },
}));

/** Selector: current boss phase (atomic). */
export const selectBossPhase = (state: BossStoreState): BossPhaseId => state.phase;

/** Selector: the RF-074 retry anchor (session-scoped). */
export const selectBossCheckpointPhase = (state: BossStoreState): BossPhaseId =>
  state.checkpointPhase;

/**
 * Selector: the SPEC 08 §3 watcher-neutralization hold (continuous seconds
 * ALL THREE F2 watchers have been stunned — UI/debug readout).
 */
export const selectBossWatchersNeutralizedS = (state: BossStoreState): number =>
  state.watchersNeutralizedS;

/**
 * Selector: F3 expressionist post-process override gate (SPEC 08 §4 —
 * phase-3 only, disabled on defeat; consumed by the scene-side
 * `MolochF3Override` effect via a reactive select, never per frame).
 */
export const selectBossF3OverrideActive = (state: BossStoreState): boolean =>
  isF3OverrideActive(state.phase, state.defeated);

let checkpointSyncAttached = false;

/**
 * Wire `noteCheckpointStation` to `checkpoint:requested` so any arena
 * Calibration Station capture re-anchors the boss retry phase (RF-074),
 * and `noteWatcherStunned` to `watcher:stun-changed` so the F2 opening
 * co-condition (SPEC 08 §3) receives the stun edges. Idempotent — safe to
 * call from the app entry under StrictMode double-mounts, next to
 * `attachCheckpointCapture`. Station ids that don't map to a boss phase
 * (every other level's stations) and non-boss watcher ids are ignored by
 * the config/id lookups. The respawn itself calls `resetForAttempt()` —
 * also wired here to the two defeat events (Stability desync + arena kill
 * volume) so retry-at-phase works end to end.
 */
export function attachBossCheckpointSync(): void {
  if (checkpointSyncAttached) return;
  checkpointSyncAttached = true;
  gameEvents.on('checkpoint:requested', ({ stationId }) => {
    if (stationId) useBossStore.getState().noteCheckpointStation(stationId);
  });
  // F2 opening co-condition input (SPEC 08 §3): boss watcher stun edges
  // feed the hold. Non-boss watchers emit too but are filtered by id.
  gameEvents.on('watcher:stun-changed', ({ watcherId, stunned }) => {
    useBossStore.getState().noteWatcherStunned(watcherId, stunned);
  });
  const onDefeat = () => useBossStore.getState().resetForAttempt();
  gameEvents.on('player:fell', onDefeat);
  gameEvents.on('harmony:desynced', onDefeat);
}

/** Total phases (observability helper for UI/debug). */
export const BOSS_PHASE_COUNT = BOSS_PHASES.length;

/**
 * DEV-ONLY boss-phase jump (`?level=level-08&bossPhase=2` verification
 * shortcut, E16 part 4): re-enters the fight directly at `phase` with fresh
 * regulators/timers — the same path a retry at that phase takes
 * (`enterPhase`), so the beat mounts exactly as it would after reaching it
 * through F1. Production builds never call this (guarded no-op).
 */
export function devJumpToBossPhase(phase: BossPhaseId): void {
  if (!import.meta.env.DEV) return;
  const state = useBossStore.getState();
  useBossStore.setState({
    defeated: false,
    checkpointPhase: phase,
    ...enterPhase(state.phase, phase),
  } as Partial<BossStoreState>);
}
