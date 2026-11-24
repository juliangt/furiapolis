/**
 * Pure ordered-valve-sequence model — SPEC 09 §N4 PUZ-04-B (E12, issue #13).
 *
 * A sequence of valve stations the player must operate IN ORDER, each within
 * a generous per-step window, on the GAME CLOCK (RF-137 — injected `dt`,
 * never a real timer). A WRONG or LATE operation is a KIND failure (SPEC 09
 * §N4: alarma + reset parcial, NEVER death): the caller plays an alarm and
 * the sequence rolls back to a configured number of KEPT steps — the player
 * repeats only the tail, never the whole crossing.
 *
 * Zero three.js / React / Rapier imports. State is a plain value object the
 * caller owns; every function is pure (new state in, new state out, no
 * argument mutation).
 */

/** Immutable value object describing the sequence run. */
export interface ValveSequenceState {
  /** Index of the station the player must operate next (0-based). */
  readonly nextIndex: number;
  /** Seconds left on the CURRENT step's window (0 when idle). */
  readonly windowS: number;
  /** True while a window is ticking (between engage and failure/solve). */
  readonly running: boolean;
  /** Total stations in the sequence (convenience mirror of the config). */
  readonly stationCount: number;
}

/** Level-data config for one crossing. */
export interface ValveSequenceConfig {
  /** Station ids IN the required operation order. */
  readonly stations: readonly string[];
  /** Seconds granted per step (generous — the failure is never a gotcha). */
  readonly stepWindowS: number;
  /**
   * How many ALREADY-COMPLETED steps survive a failure (partial reset, SPEC
   * 09 §N4): 0 = restart the whole crossing, 1 = keep the first, … clamped
   * to `stations.length - 1` (a solve never un-solves).
   */
  readonly keepStepsOnFailure: number;
}

/** Outcome of an operate/tick step, consumed by the scene for feedback. */
export type ValveSequenceEvent = 'step' | 'fail' | 'solve';

/** Fresh idle state (nothing running, no progress). */
export function idleValveSequence(config: ValveSequenceConfig): ValveSequenceState {
  return { nextIndex: 0, windowS: 0, running: false, stationCount: config.stations.length };
}

/**
 * Start (or resume) the run at the current progress index. Grants the FIRST
 * pending step its full window. Engaging an already-complete sequence is a
 * no-op (same values, fresh object) — the caller gates on solved state.
 */
export function engageValveSequence(
  state: ValveSequenceState,
  config: ValveSequenceConfig,
): ValveSequenceState {
  if (state.nextIndex >= config.stations.length) return { ...state };
  const windowS = Math.max(config.stepWindowS, 1e-3);
  return { ...state, running: true, windowS };
}

/**
 * Advance the running window by `dt` (game-clock delta, RF-137). Returns a
 * NEW state plus `'fail'` when the window expired (LATE operation). Ticking
 * an idle sequence is a no-op.
 */
export function tickValveSequence(
  state: ValveSequenceState,
  config: ValveSequenceConfig,
  dt: number,
): { state: ValveSequenceState; event: ValveSequenceEvent | null } {
  if (!state.running) return { state: { ...state }, event: null };
  const windowS = state.windowS - dt;
  if (windowS > 0) return { state: { ...state, windowS }, event: null };
  return { state: failedValveSequence(state, config), event: 'fail' };
}

/**
 * Player operates a station. The EXPECTED station advances the sequence
 * (`'step'`, or `'solve'` on the last one — the caller latches RF-087). Any
 * OTHER station is a WRONG operation: kind failure (`'fail'`) with the
 * configured partial reset. Operating while idle is a no-op.
 */
export function operateValveStation(
  state: ValveSequenceState,
  config: ValveSequenceConfig,
  stationId: string,
): { state: ValveSequenceState; event: ValveSequenceEvent | null } {
  if (!state.running) return { state: { ...state }, event: null };
  const expected = config.stations[state.nextIndex];
  if (stationId !== expected) {
    return { state: failedValveSequence(state, config), event: 'fail' };
  }
  const nextIndex = state.nextIndex + 1;
  if (nextIndex >= config.stations.length) {
    return { state: { ...state, nextIndex, running: false, windowS: 0 }, event: 'solve' };
  }
  // Next step starts with a FRESH full window.
  return { state: { ...state, nextIndex, windowS: Math.max(config.stepWindowS, 1e-3) }, event: 'step' };
}

/** Kind-failure rollback: keep the configured head of completed steps. */
function failedValveSequence(
  state: ValveSequenceState,
  config: ValveSequenceConfig,
): ValveSequenceState {
  const kept = Math.min(Math.max(config.keepStepsOnFailure, 0), config.stations.length - 1);
  return { nextIndex: Math.min(state.nextIndex, kept), windowS: 0, running: false, stationCount: config.stations.length };
}
