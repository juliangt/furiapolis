/**
 * Pure boss phase-transition and attack-timer math (E16 / issue #17 —
 * SPEC 08 §2–§5).
 *
 * Zero three.js / React / Rapier imports: deterministic, fully
 * unit-testable rules only — same pattern as `harmony.ts` / `carrier.ts`.
 * The orchestration store (`core/store/bossStore.ts`) holds the state and
 * calls these helpers from its `tick` action; nothing here knows about
 * Zustand or the scene.
 */

import {
  BOSS_PHASES,
  bossPhaseIndex,
  type BossAttackTimerConfig,
  type BossPhaseConfig,
  type BossPhaseId,
} from '../config';

// ---------------------------------------------------------------------------
// Phase transitions
// ---------------------------------------------------------------------------

/**
 * Decide the next phase from the regulator count of the current phase
 * (SPEC 08 §2 apertura: 4 regulators → F2; §3 apertura: 2 secondary
 * regulators → F3). Phase 3 has `regulators: 0` and NEVER auto-advances:
 * its exit is the absorb→invert→project victory sequence (implemented in a
 * later part), so this function returns `null` there. Returns `null` too
 * while the current phase's regulator quota is unmet. Pure.
 */
export function decideBossTransition(
  phase: BossPhaseConfig,
  regulatorsDestroyed: number,
): BossPhaseId | null {
  if (phase.regulators <= 0) return null;
  if (regulatorsDestroyed < phase.regulators) return null;
  const index = bossPhaseIndex(phase.id);
  const next = BOSS_PHASES[index + 1];
  return next ? next.id : null;
}

/**
 * The phase a retry should start at (RF-074 / SPEC 08 §5): the highest
 * phase REACHED in the session, never a rewind to F1. Progression order is
 * monotonic — `maxByOrder(current, checkpoint)` — pure.
 */
export function retryPhase(current: BossPhaseId, checkpoint: BossPhaseId): BossPhaseId {
  return bossPhaseIndex(current) >= bossPhaseIndex(checkpoint) ? current : checkpoint;
}

// ---------------------------------------------------------------------------
// Attack timers
// ---------------------------------------------------------------------------

/** Accumulated elapsed time per attack-timer id (seconds since last fire). */
export type BossTimerState = Record<string, number>;

/** Initial timer state for a phase: each timer starts at its full period minus its initial delay. */
export function initialBossTimers(timers: readonly BossAttackTimerConfig[]): BossTimerState {
  const state: BossTimerState = {};
  for (const timer of timers) {
    state[timer.id] = Math.max(0, timer.periodS - (timer.initialDelayS ?? timer.periodS));
  }
  return state;
}

export interface BossTimersTickResult {
  /** Next accumulated timers (same shape as the input). */
  timers: BossTimerState;
  /** Ids whose period elapsed THIS tick, in config order. */
  fired: string[];
}

/**
 * Advance all attack timers of the active phase by `deltaS` and report
 * which fired. A fired timer wraps to 0 (plus any overshoot beyond its
 * period, so cadence stays exact under long frames). Pure — the caller
 * owns the state and emits the `boss:attack-fired` events.
 */
export function tickBossTimers(
  timers: readonly BossAttackTimerConfig[],
  elapsed: BossTimerState,
  deltaS: number,
): BossTimersTickResult {
  const next: BossTimerState = {};
  const fired: string[] = [];
  for (const timer of timers) {
    const accumulated = (elapsed[timer.id] ?? 0) + deltaS;
    if (accumulated >= timer.periodS) {
      fired.push(timer.id);
      next[timer.id] = accumulated - timer.periodS;
    } else {
      next[timer.id] = accumulated;
    }
  }
  return { timers: next, fired };
}
