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
  BOSS_CONFIG,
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
 * its exit is the absorb→invert→project victory sequence, so this function
 * returns `null` there. Returns `null` too while the current phase's
 * regulator quota is unmet.
 *
 * PHASE-2 CO-CONDITION (SPEC 08 §3 apertura, E16 #17): the quota alone does
 * NOT open F3 — "2 reguladores secundarios + 3 Vigías neutralizados/cegados
 * ≥ 10 s". Callers tracking the boss watchers pass the seconds ALL THREE
 * have been simultaneously neutralized (`watchersNeutralizedS`, see
 * `stepWatchersNeutralizedHold`); the transition additionally requires that
 * hold to reach `BOSS_CONFIG.phase2.watchers.neutralizeHoldS`. Other phases
 * ignore the argument (pure).
 */
export function decideBossTransition(
  phase: BossPhaseConfig,
  regulatorsDestroyed: number,
  watchersNeutralizedS = 0,
): BossPhaseId | null {
  if (phase.regulators <= 0) return null;
  if (regulatorsDestroyed < phase.regulators) return null;
  if (
    phase.id === 'phase-2' &&
    watchersNeutralizedS < BOSS_CONFIG.phase2.watchers.neutralizeHoldS
  ) {
    return null;
  }
  const index = bossPhaseIndex(phase.id);
  const next = BOSS_PHASES[index + 1];
  return next ? next.id : null;
}

/**
 * Advance the continuous "ALL watchers neutralized" hold by `deltaS`
 * (SPEC 08 §3 co-condition). The hold ACCUMULATES only while every tracked
 * watcher is neutralized and resets to 0 the moment any one recovers — the
 * spec wording is a simultaneous ≥ 10 s hold. Pure.
 */
export function stepWatchersNeutralizedHold(
  holdS: number,
  allNeutralized: boolean,
  deltaS: number,
): number {
  return allNeutralized ? holdS + deltaS : 0;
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
// F3 expressionist post-process override (SPEC 08 §4, E16 part 6)
// ---------------------------------------------------------------------------

/**
 * The F3 B/W high-contrast override is active ONLY while the fight is in
 * phase 3 and Armonía Cero has not latched (`bossStore.defeated`). Pure —
 * the scene effect component and the store selector both consume this.
 */
export function isF3OverrideActive(phase: BossPhaseId, defeated: boolean): boolean {
  return phase === 'phase-3' && !defeated;
}

/** Which accent color a heartbeat flash uses (alternates red / gold). */
export type F3FlashColor = 'red' | 'gold';

/**
 * Alternating flash accent per beat (0-based): even beats RED, odd GOLD —
 * the §4 "destellos rojos y dorados" read as a two-color rhythm.
 */
export function f3FlashColorForBeat(beatIndex: number): F3FlashColor {
  return beatIndex % 2 === 0 ? 'red' : 'gold';
}

/** Linear approach with a max step (used by the scene-side mix ramp). */
export function approachValue(current: number, target: number, maxStep: number): number {
  if (current < target) return Math.min(current + maxStep, target);
  return Math.max(current - maxStep, target);
}

/** Minimal shape of the config-driven flash envelope inputs. */
export interface F3FlashConfig {
  flashIntensity: number;
  flashDecayS: number;
}

/**
 * Flash envelope for a heartbeat destello: full `flashIntensity` at the
 * beat, then a linear decay over `flashDecayS` toward zero with a 25%
 * intensity floor while any time remains (the destello stays READABLE
 * through its whole life, then snaps off). Returns 0 once spent.
 */
export function f3FlashAmount(remainingS: number, config: F3FlashConfig): number {
  if (remainingS <= 0) return 0;
  const t = Math.min(1, remainingS / config.flashDecayS);
  return config.flashIntensity * Math.min(1, 0.25 + 0.75 * t);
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
