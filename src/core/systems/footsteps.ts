/**
 * Pure locomotion-audio event detection (issue #188): stride-distance
 * footsteps plus jump-takeoff / landing edges.
 *
 * Zero three.js / React / Rapier / event-bus imports — the caller (the
 * player's animation frame loop) feeds the per-frame snapshot and gets back
 * the structured events to emit. Stride cadence is DISTANCE-based (not
 * time-based) so steps stay locked to the feet under any playback speed,
 * and the stride length follows the gait (a run covers more ground per
 * step than a walk).
 *
 * All functions are pure: explicit inputs, explicit outputs, no module
 * state. The accumulator lives in the caller.
 */

import { LOCOMOTION_AUDIO_CONFIG } from '../config';

// ---------------------------------------------------------------------------
// Stride-distance footsteps
// ---------------------------------------------------------------------------

/**
 * Advances the stride accumulator by this frame's traveled distance and
 * returns how many full steps completed. The accumulator keeps the leftover
 * distance (so the cadence stays exact under variable frame times); callers
 * should reset the accumulator to 0 when the player stops or leaves the
 * ground (no phantom steps from stale distance), and gate the call on
 * `LOCOMOTION_AUDIO_CONFIG.footstep.minSpeedMps` themselves: idle shuffling
 * or pushing against a wall must not tick steps.
 */
export function advanceStride(
  accumM: number,
  deltaM: number,
  running: boolean,
): { accumM: number; steps: number } {
  const { strideWalkM, strideRunM } = LOCOMOTION_AUDIO_CONFIG.footstep;
  const strideM = running ? strideRunM : strideWalkM;
  const total = accumM + Math.max(0, deltaM);
  const steps = Math.floor(total / strideM);
  return { accumM: total - steps * strideM, steps };
}

/** Stride length for the current gait, in m (one footfall per stride). */
export function strideLengthM(running: boolean): number {
  return running
    ? LOCOMOTION_AUDIO_CONFIG.footstep.strideRunM
    : LOCOMOTION_AUDIO_CONFIG.footstep.strideWalkM;
}

// ---------------------------------------------------------------------------
// Jump / landing edges
// ---------------------------------------------------------------------------

/** Ground/air snapshot the caller keeps from the previous frame. */
export interface LocomotionSnapshot {
  grounded: boolean;
  /** Vertical velocity in m/s (positive = rising). */
  verticalVelocityMps: number;
}

/**
 * Jump-takeoff and landing edges between two frames (issue #188):
 * - `jumped`: was grounded, now airborne AND rising — a deliberate takeoff.
 *   Walking off a ledge (airborne, not rising) is NOT a jump.
 * - `landed`: was airborne, now grounded while descending (or still).
 *   `impact01` normalizes the landing's vertical speed against the
 *   controller's terminal fall speed, clamped to 0..1, so the audio can
 *   scale the thump with how hard the player hit the ground.
 */
export function detectLocomotionEdges(
  prev: LocomotionSnapshot,
  curr: LocomotionSnapshot,
): { jumped: boolean; landed: boolean; impact01: number } {
  const jumped = prev.grounded && !curr.grounded && curr.verticalVelocityMps > 0;
  const landed = !prev.grounded && curr.grounded && curr.verticalVelocityMps <= 0;
  // The impact reads the PREVIOUS frame's vertical speed: the landing frame
  // itself is already grounded (velocity zeroed by the controller), so the
  // fall speed that mattered is the last airborne one.
  const terminal = LOCOMOTION_AUDIO_CONFIG.land.terminalFallRefMps;
  const impact01 = landed
    ? Math.min(1, Math.max(0, Math.abs(prev.verticalVelocityMps) / terminal))
    : 0;
  return { jumped, landed, impact01 };
}
