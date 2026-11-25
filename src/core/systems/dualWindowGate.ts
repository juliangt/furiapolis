/**
 * Dual-window gate (E14 / issue #15 part 4, SPEC 09 §N6 `PUZ-06-C`) — the
 * skill check's PURE rule: two receivers (bands media + alta) share ONE
 * acceptance window; both must be injected WITHIN the window (SPEC 09 §N6
 * wording: "dos inyecciones en dos receptores dentro de una ventana común").
 *
 * Window semantics (precise): the FIRST accepted injection starts the
 * window; the SECOND must land while it is still open — success requires
 * `Δt(second − first) ≤ windowS` (equivalently, both injections active in
 * the same window interval). An exact boundary hit counts (≤, generous by
 * design — the puzzle is the slot SWITCHING, not the clock reading).
 *
 * Near-miss feedback (issue #15 DoD "which slot was late?"): on expiry with
 * only one credit the result names the `missingBand`; a second injection
 * landing after its partner's window closed names the `lateBand`. Failures
 * never damage — the caller only plays feedback; this layer returns results.
 *
 * Re-trigger after fail: a fail resets the attempt and the offending (late)
 * injection IMMEDIATELY arms a fresh attempt (flagged `reArmed`), so retry
 * is a single action, not a reset ritual. Success LATCHES the gate open
 * (RF-087 family) — later inputs are ignored forever.
 *
 * Zero three.js / React / Rapier / bus imports — pure functions, state held
 * by the caller (same convention as `resonanceChain.ts`). The scene-side
 * conductor translates `frequency:injected` events and clock ticks into
 * `noteDualInjection` / `noteDualWindowExpired` and the results into bus
 * events (`gate:dual-progress` / `gate:dual-success` / `gate:dual-failed`).
 *
 * Balanza scaling (SPEC 05 §4.2, same floor discipline as part 2): the
 * window scales by the `timer-window` multiplier (×0.9 cristal / ×1.1
 * hierro) and NEVER drops below the spec floor — the minimum solvable
 * window is guaranteed for every campaign decision.
 */

import { FREQUENCY_CONFIG } from '../config';

// ---------------------------------------------------------------------------
// Result / state
// ---------------------------------------------------------------------------

/** Result of one controller input. The conductor maps it to bus events. */
export type DualGateStepResult =
  /** Input did not affect the gate (latched open, wrong receiver, refresh). */
  | { kind: 'ignored' }
  /** First injection of an attempt: the window just started. */
  | { kind: 'progress'; band: string; credited: number; total: number }
  /** Both bands inside one window — the dual gate opens (latched). */
  | { kind: 'success' }
  /**
   * Miss. `lateBand` = the injection that landed after its partner's window
   * closed; `missingBand` = the band never injected when the window ran out.
   * `reArmed` is true when the late injection itself started a fresh
   * attempt (so the conductor emits a progress event right after).
   */
  | { kind: 'failed'; lateBand?: string; missingBand?: string; reArmed: boolean };

/** Mutable controller state (lives in the conductor; never persisted raw). */
export type DualWindowGateState = {
  /** Required band per receiver, e.g. `['media', 'alta']` (validated). */
  readonly bands: readonly [string, string];
  /** `'open'` once solved — LATCHED: all later inputs are ignored (RF-087). */
  status: 'armed' | 'open';
  /** The window's first credit: band + clock time when it landed. */
  first: { band: string; startedS: number } | null;
};

/**
 * Build the gate state. Data bugs throw at setup, not mid-play: the two
 * bands must be distinct and non-empty (a dual gate of one band is a config
 * error, not a puzzle).
 */
export function createDualWindowGate(
  bands: readonly [string, string],
  options: { open?: boolean } = {},
): DualWindowGateState {
  if (bands[0] === bands[1]) {
    throw new Error(`DualWindowGate: bands must differ (got '${bands[0]}' twice)`);
  }
  return { bands: [bands[0], bands[1]], status: options.open ? 'open' : 'armed', first: null };
}

/** Whether `band` is one of the gate's two required bands. */
export function dualGateIncludesBand(state: DualWindowGateState, band: string): boolean {
  return state.bands.includes(band);
}

/** Whether the window opened at `startedS` has run out by `nowS`. */
export function isDualWindowExpired(state: DualWindowGateState, nowS: number, windowS: number): boolean {
  return state.first !== null && nowS - state.first.startedS > windowS;
}

// ---------------------------------------------------------------------------
// Inputs (called from the conductor on injection / clock-tick events)
// ---------------------------------------------------------------------------

/**
 * An injection was ACCEPTED on a receiver of `band` at clock time `nowS`.
 * Re-injecting the band already credited inside the window is a refresh of
 * the same receiver (idempotent — ignored): only the FIRST touch of each
 * band counts, matching the chain controller's convention.
 */
export function noteDualInjection(
  state: DualWindowGateState,
  band: string,
  nowS: number,
  windowS: number,
): DualGateStepResult {
  if (state.status === 'open') return { kind: 'ignored' }; // Latched (RF-087).
  if (!dualGateIncludesBand(state, band)) return { kind: 'ignored' };

  if (state.first === null) {
    // First injection: the shared window starts NOW.
    state.first = { band, startedS: nowS };
    return { kind: 'progress', band, credited: 1, total: state.bands.length };
  }
  if (state.first.band === band) return { kind: 'ignored' }; // Refresh.

  // Second band: inside the still-open window → success; after it → miss.
  if (nowS - state.first.startedS <= windowS) {
    state.status = 'open'; // Latch: the gate never re-locks (RF-087).
    return { kind: 'success' };
  }
  const lateBand = band;
  // Re-trigger: the late injection itself arms the fresh attempt.
  state.first = { band: lateBand, startedS: nowS };
  return { kind: 'failed', lateBand, reArmed: true };
}

/**
 * The shared window RAN OUT (clock tick past `windowS` with the partner
 * band missing). This is the "one missing" near-miss: the result names the
 * band that DID land (`missingBand` is what the player still owes). Resets
 * to idle — no fresh attempt arms from an expiry.
 */
export function noteDualWindowExpired(state: DualWindowGateState): DualGateStepResult {
  if (state.status === 'open') return { kind: 'ignored' }; // Latched (RF-087).
  if (state.first === null) return { kind: 'ignored' }; // No attempt engaged.
  const missingBand = state.first.band;
  state.first = null;
  return { kind: 'failed', missingBand, reArmed: false };
}

/**
 * Reset to the armed/idle state (part of the API for symmetry with the
 * chain controller; the gate's own fails already reset inline). Does NOT
 * touch the latch: an open gate can never re-lock (RF-087 family).
 */
export function resetDualWindowGate(state: DualWindowGateState): void {
  if (state.status === 'open') return;
  state.first = null;
}

// ---------------------------------------------------------------------------
// Balanza window (SPEC 05 §4.2 — same floor discipline as part 2)
// ---------------------------------------------------------------------------

/**
 * SPEC 05 §4.2 floor for the gate window: the harshest matrix decision
 * (cristal, ×0.9) on the base must never shorten the window below this —
 * completability guaranteed for every campaign decision.
 */
export const DUAL_WINDOW_FLOOR_S = FREQUENCY_CONFIG.dualGate.windowFloorS;

/**
 * Effective acceptance window given the Balanza `timer-window` multiplier
 * (neutral 1 / cristal 0.9 / hierro 1.1). Clamped at the SPEC 05 §4.2
 * floor: a tuned-out config still cannot break completability.
 */
export function dualGateWindowS(baseS: number, timerWindowScale: number): number {
  return Math.max(DUAL_WINDOW_FLOOR_S, baseS * timerWindowScale);
}
