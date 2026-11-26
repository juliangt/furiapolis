/**
 * Pure absorb channel controller — SPEC 03 §3.1 (issue #4 part 5).
 *
 * Owns the hold-to-absorb channeling state machine: progress 0→1 over the
 * configured duration and the three normative cancellation paths:
 * - §7 case 1: emitter goes inactive mid-channel → cancel.
 * - Button release / target lost (moved out of the aim cone or range) → cancel.
 * - §7 case 5: death mid-channel → cancel (captures are disposable sessions;
 *   the caller simply never commits, so checkpoint slot content survives).
 *
 * Zero three.js / React / Rapier imports. Time is injected (`dt`), never a
 * real timer, so the whole thing is deterministic and unit-testable. The
 * caller (scene frame system) maps the returned step onto `toolStore` and
 * the player controller pin.
 */

/** In-flight channel state. `null` (from the caller's perspective) = idle. */
export interface AbsorbChannel {
  /** Emitter node id being channeled. */
  emitterId: string;
  /** Seconds accumulated channeling (injectable time). */
  elapsed: number;
}

/** Why a channel was cancelled (SPEC 03 §3.1 "Interrumpir ... cancela sin costo"). */
export type AbsorbCancelReason =
  /** Player released the absorb button. */
  | 'released'
  /** Emitter stopped mid-channel (SPEC 03 §7 case 1). */
  | 'inactive-emitter'
  /** Aim moved off the emitter (out of cone / out of range). */
  | 'target-lost'
  /** Death mid-channel (SPEC 03 §7 case 5). */
  | 'dead'
  /** Vigía shriek locked the Diapasón mid-channel (GDD §7.1 / RF-008). */
  | 'locked-diapason';

/** Per-frame outcome of advancing the channel. */
export type AbsorbStep =
  | { kind: 'channeling'; progress: number }
  | { kind: 'completed' }
  | { kind: 'cancelled'; reason: AbsorbCancelReason };

/** Conditions re-evaluated every frame (all pure inputs, no DOM/world). */
export interface AbsorbFrameInput {
  /** Absorb action still held this frame. */
  held: boolean;
  /** Target emitter mechanism still running (§7 case 1). */
  emitterActive: boolean;
  /** Targeting snapshot still points at the channeled emitter. */
  sameTarget: boolean;
  /** Player died mid-channel (§7 case 5). */
  dead: boolean;
  /** Diapasón locked by the Vigía shriek (RF-008: no absorb while locked). */
  locked: boolean;
}

/** Start a channel on `emitterId` (elapsed 0). */
export function startAbsorbChannel(emitterId: string): AbsorbChannel {
  return { emitterId, elapsed: 0 };
}

/**
 * Advance the channel by `dt` seconds against `input`, returning the new
 * channel (`null` once finished/cancelled) and the step to apply.
 *
 * Cancellation conditions are evaluated BEFORE completion so an interrupting
 * frame can never both cancel and commit (deterministic ordering). Death
 * ranks first: it owns the controller pin and must always win (§7 case 5).
 */
export function advanceAbsorbChannel(
  channel: AbsorbChannel,
  dt: number,
  input: AbsorbFrameInput,
  durationS: number,
): { channel: AbsorbChannel | null; step: AbsorbStep } {
  // §7 case 5: death cancels the session; the caller never commits.
  if (input.dead) return { channel: null, step: { kind: 'cancelled', reason: 'dead' } };
  // RF-008: the shriek lock seizes the whole Diapasón, not just injection —
  // an in-flight channel is cancelled with no cost (issue #114).
  if (input.locked) return { channel: null, step: { kind: 'cancelled', reason: 'locked-diapason' } };
  // Path 1: player released the button.
  if (!input.held) return { channel: null, step: { kind: 'cancelled', reason: 'released' } };
  // §7 case 1: emitter stopped mid-channel.
  if (!input.emitterActive) {
    return { channel: null, step: { kind: 'cancelled', reason: 'inactive-emitter' } };
  }
  // Aim drifted off the emitter (cone/range loss is instantaneous, §3.1).
  if (!input.sameTarget) return { channel: null, step: { kind: 'cancelled', reason: 'target-lost' } };

  const elapsed = channel.elapsed + dt;
  if (elapsed >= durationS) {
    return { channel: null, step: { kind: 'completed' } };
  }
  const next: AbsorbChannel = { emitterId: channel.emitterId, elapsed };
  return { channel: next, step: { kind: 'channeling', progress: elapsed / durationS } };
}
