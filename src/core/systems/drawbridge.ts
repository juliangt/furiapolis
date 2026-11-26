/**
 * Pure drawbridge (puente levadizo) state machine — RF-055, PUZ-01-E
 * (issue #138: decision B — one drawbridge level element).
 *
 * Zero three.js / React / Rapier imports; state (phase + progress) is held by
 * the caller (the scene puzzle component) and advanced per frame with the
 * simulation delta (RF-137 pause-safe by construction).
 *
 * STATES (SPEC 01 RF-055: closed / opening / open — here mapped to the
 * deployment lifecycle of a raised bridge deck):
 * - `open`:    deck RAISED (vertical, blocking the gap). NOT walkable.
 * - `opening`: deck LOWERING from the raised pose toward horizontal. The
 *              collider must be retired BEFORE the first moved frame (the
 *              caller renders the collider only while `open`/`closed`... see
 *              `isColliderActive`), so a lowering deck can never push or
 *              crush the player (RF-055 acceptance: no clipping while the
 *              animation runs).
 * - `closed`:  deck fully DEPLOYED (horizontal, flush with both edges).
 *              Walkable — collider active.
 *
 * Deployment is ONE-WAY and latched (RF-087 family): an accepted baja
 * injection starts `opening` and there is no path back to `open` (a solved
 * puzzle reloads with the deck already `closed`).
 */

/** Drawbridge lifecycle phases. */
export type DrawbridgePhase = 'open' | 'opening' | 'closed';

/** Current deployment state owned by the scene component. */
export interface DrawbridgeState {
  phase: DrawbridgePhase;
  /** Deployment progress, 0 (open/raised) … 1 (closed/deployed). */
  progress: number;
}

/** Result of advancing the machine one frame. */
export interface DrawbridgeAdvanceResult {
  state: DrawbridgeState;
  /**
   * True when the machine REACHED `closed` on this call (progress hit 1 from
   * below). The caller uses this for one-shot side effects (console latch
   * telemetry) without polling.
   */
  justClosed: boolean;
}

/** Clamp helper shared by the machine. */
function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * True when the deck's collision cuboid should exist. The collider is active
 * ONLY while the deck is fully raised (open — vertical against the hinge
 * wall, out of the player's reachable band) or fully deployed (closed).
 * During `opening` the collider is retired so the animated deck is
 * visual-only (never pushes — RF-055).
 */
export function isColliderActive(state: DrawbridgeState): boolean {
  return state.phase !== 'opening';
}

/**
 * Advance the machine one frame by `deltaS` seconds while deploying.
 * - `open` stays `open` (deployment only starts on the caller's trigger).
 * - `opening` progresses by `deploySpeed * deltaS`; hitting 1 flips to
 *   `closed` (reported via `justClosed`).
 * - `closed` is terminal (one-way latch); progress is clamped.
 */
export function advanceDrawbridge(
  state: DrawbridgeState,
  deploySpeed: number,
  deltaS: number,
): DrawbridgeAdvanceResult {
  if (state.phase !== 'opening') {
    return { state, justClosed: false };
  }
  const progress = clamp01(state.progress + deploySpeed * deltaS);
  const closed = progress >= 1;
  return {
    state: { phase: closed ? 'closed' : 'opening', progress },
    justClosed: closed,
  };
}

/**
 * Deck pitch angle (rad) for a deployment progress: 0 = horizontal
 * (closed/deployed), `raisedAngleRad` = fully raised (open). Positive
 * progress lowers the deck, so the angle interpolates LINEARLY from
 * `raisedAngleRad` down to 0.
 */
export function deckPitchAngle(progress: number, raisedAngleRad: number): number {
  return clamp01(1 - progress) * raisedAngleRad;
}
