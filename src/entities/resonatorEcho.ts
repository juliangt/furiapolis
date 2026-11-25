/**
 * Resonator echo state machine — pure timing math (E14 / issue #15 part 1).
 *
 * Extracted from the `Resonator` component so the 20 s echo lifecycle is
 * unit-testable without React/three.js (same pattern as `killVolumeMath` /
 * `respawnController`). The component drives `tickEcho` with the game delta
 * each frame and performs the side effects (bus events, visuals, audio) on
 * the returned transition; Part 2's chain controller stays pure by reading
 * the runtime + subscribing to the echo events.
 */

/** Echo lifecycle phase. */
export type EchoPhase = 'idle' | 'echoing';

/** Mutable per-resonator echo state (lives inside the runtime object). */
export interface EchoState {
  phase: EchoPhase;
  /** Remaining echo time in s (only meaningful while `echoing`). */
  remainingS: number;
  /** Total window of the current echo in s (drives the decay fraction). */
  durationS: number;
}

/** Fresh idle state. */
export function createEchoState(): EchoState {
  return { phase: 'idle', remainingS: 0, durationS: 0 };
}

/** Result of one `tickEcho` step. */
export interface EchoTickResult {
  /** True while the echo window is open (before AND on the expiry step). */
  active: boolean;
  /** Remaining time normalized 0..1 (1 = just started, 0 = expiring). `null` when idle. */
  remaining01: number | null;
  /** True exactly on the step where the echo expired (echoing → idle). */
  expired: boolean;
}

const IDLE_TICK: EchoTickResult = { active: false, remaining01: null, expired: false };

/**
 * Start (or refresh) the echo: resets the window to `durationS`. Re-calling
 * while echoing REFRESHES the timer (a re-injection re-arms the node) —
 * Part 2's chain controller decides whether that counts as a wrong order.
 * Returns true when the state transitioned idle → echoing (a refresh while
 * already echoing returns false: no new "started" event).
 */
export function startEcho(state: EchoState, durationS: number): boolean {
  const started = state.phase !== 'echoing';
  state.phase = 'echoing';
  state.remainingS = durationS;
  state.durationS = durationS;
  return started;
}

/**
 * Cancel the echo before expiry (Part 2's wrong-order reset). Returns true
 * when an active echo was actually cancelled (false when already idle).
 */
export function cancelEcho(state: EchoState): boolean {
  if (state.phase !== 'echoing') return false;
  state.phase = 'idle';
  state.remainingS = 0;
  state.durationS = 0;
  return true;
}

/**
 * Advance the echo by `deltaS` (game delta — pauses freeze the timer).
 * The expiry step reports `active: true` with `remaining01: 0` AND
 * `expired: true` so the caller can render the last frame and emit
 * `resonator:echo-expired` from the same transition.
 */
export function tickEcho(state: EchoState, deltaS: number): EchoTickResult {
  if (state.phase !== 'echoing') return IDLE_TICK;
  state.remainingS -= deltaS;
  if (state.remainingS > 0) {
    return {
      active: true,
      remaining01: state.remainingS / state.durationS,
      expired: false,
    };
  }
  state.phase = 'idle';
  state.remainingS = 0;
  state.durationS = 0;
  return { active: false, remaining01: 0, expired: true };
}
