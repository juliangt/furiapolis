/**
 * Pure Calibration Station channel controller — SPEC 05 §2 (issue #6 part 4).
 *
 * State machine for the station interaction: pressing `E` within range starts
 * a 2 s channel (Juan rests the Diapasón on the altar); on completion the
 * caller restores Stability to 100 and requests the checkpoint save. The
 * channel is COMMITTED once started — releasing `E` mid-channel does NOT
 * cancel it (the spec's interaction is a press, not a hold, and the restore
 * + save must not be lossy). The only cancellation path is death mid-channel
 * (the death flow owns the controller pin; the caller skips the commit and
 * the respawn flow handles Stability).
 *
 * Zero three.js / React / Rapier imports. Time is injected (`dt`), never a
 * real timer, so the whole thing is deterministic and unit-testable. The
 * caller (entity frame loop) maps the returned step onto the player
 * controller pin and the stores.
 */

/** In-flight channel state. `null` (caller perspective) = idle. */
export interface CalibrationChannel {
  /** Station id being channeled. */
  stationId: string;
  /** Seconds accumulated channeling (injectable time). */
  elapsed: number;
}

/** Per-frame outcome of advancing the channel. */
export type CalibrationStep =
  | { kind: 'channeling'; progress: number }
  | { kind: 'completed' }
  | { kind: 'cancelled'; reason: 'dead' };

/** Conditions re-evaluated every frame (all pure inputs, no DOM/world). */
export interface CalibrationFrameInput {
  /** Player died mid-channel (pin `dead` — the death flow owns the controller). */
  dead: boolean;
}

/** Start a channel on `stationId` (elapsed 0). */
export function startCalibrationChannel(stationId: string): CalibrationChannel {
  return { stationId, elapsed: 0 };
}

/**
 * Advance the channel by `dt` seconds against `input`, returning the new
 * channel (`null` once finished/cancelled) and the step to apply.
 *
 * Death is evaluated BEFORE completion so an interrupting frame can never
 * both cancel and commit (deterministic ordering), mirroring the absorb
 * channel's ordering rule.
 */
export function advanceCalibrationChannel(
  channel: CalibrationChannel,
  dt: number,
  input: CalibrationFrameInput,
  durationS: number,
): { channel: CalibrationChannel | null; step: CalibrationStep } {
  if (input.dead) return { channel: null, step: { kind: 'cancelled', reason: 'dead' } };
  const elapsed = channel.elapsed + dt;
  if (elapsed < durationS) {
    return { channel: { ...channel, elapsed }, step: { kind: 'channeling', progress: elapsed / durationS } };
  }
  return { channel: null, step: { kind: 'completed' } };
}
