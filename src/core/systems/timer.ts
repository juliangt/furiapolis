/**
 * Pure countdown-cycle timer model — SPEC 09 §N2 PUZ-02-C (E10 part 4).
 *
 * A one-shot countdown the player races against: the caller starts it with a
 * duration (seconds), advances it per frame with the GAME-CLOCK delta
 * (RF-137 — injected `dt`, never a real timer, so it freezes while paused
 * and is deterministic / unit-testable), and reads the remaining time as a
 * normalized ratio for in-scene mechanical indicators (never HUD).
 *
 * Zero three.js / React / Rapier imports. State is a plain value object the
 * caller owns; every function is pure (new state in, new state out, no
 * argument mutation).
 */

/** Immutable value object describing one countdown cycle. */
export interface CycleTimerState {
  /** Total duration of the current cycle, s (fixed at start). */
  readonly durationS: number;
  /** Seconds left before expiry (0 once expired). */
  remainingS: number;
  /** True while the countdown is ticking (between start and expiry). */
  running: boolean;
  /** True once the countdown has hit zero (latched until restart/abort). */
  expired: boolean;
}

/** Fresh idle state (nothing running, nothing expired). */
export function idleCycleTimer(): CycleTimerState {
  return { durationS: 0, remainingS: 0, running: false, expired: false };
}

/**
 * Start (or restart) a cycle of `durationS` seconds. Non-positive durations
 * are clamped to a tiny positive value so a mis-configured level can never
 * produce an instantly-expired cycle.
 */
export function startCycleTimer(durationS: number): CycleTimerState {
  const safe = Math.max(durationS, 1e-3);
  return { durationS: safe, remainingS: safe, running: true, expired: false };
}

/**
 * Advance the running countdown by `dt` (game-clock delta, RF-137). Returns a
 * NEW state; expiry latches (`expired: true`, `running: false`, remaining 0).
 * Advancing an idle/expired timer is a no-op (same values, fresh object).
 */
export function advanceCycleTimer(state: CycleTimerState, dt: number): CycleTimerState {
  if (!state.running) return { ...state };
  const remainingS = Math.max(0, state.remainingS - dt);
  if (remainingS > 0) return { ...state, remainingS };
  return { ...state, remainingS: 0, running: false, expired: true };
}

/**
 * Progress consumed by the cycle, 0 (just started) → 1 (expired). Idle
 * timers report 0 so indicator meshes rest at their start pose.
 */
export function cycleTimerProgress(state: CycleTimerState): number {
  if (state.durationS <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - state.remainingS / state.durationS));
}
