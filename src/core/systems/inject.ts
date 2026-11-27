/**
 * Pure inject cast controller — SPEC 03 §3.2 (issue #4 part 6).
 *
 * Owns the press-to-inject cast state machine: progress 0→1 over the
 * configured cast time, plus the 0.5 s cooldown gate between injections.
 *
 * Zero three.js / React / Rapier imports. Time is injected (`dt`), never a
 * real timer, so everything is deterministic and unit-testable. The caller
 * (scene frame system) runs `validateInject` BEFORE starting a cast and
 * AGAIN on completion — because validation is pure and returns before any
 * effect runs, a `busy` rejection can never break a receiver's running
 * animation (SPEC 03 §7 case 2). Multi-band receivers accept any listed
 * band and `effectForBand` picks the per-band effect (§7 case 6) — both
 * live in `frequency.ts`; this module only drives the cast timing.
 */

/** In-flight inject cast. `null` (caller's perspective) = idle. */
export interface InjectCast {
  /** Receiver node id being cast on. */
  receiverId: string;
  /** Seconds accumulated casting (injectable time). */
  elapsed: number;
}

/**
 * Why a cast was cancelled (no cost, no cooldown — SPEC 03 §3.2).
 *
 * Issue #182: the cast COMMITS on press — a normal mouse click (~80–150 ms)
 * must complete the 0.3 s cast, so releasing the button mid-cast no longer
 * cancels. Only world-state changes (receiver busy / target lost) interrupt.
 */
export type InjectCancelReason =
  /** Receiver started an animation mid-cast (§7 case 2: never inject). */
  | 'busy'
  /** Aim moved off the receiver (out of cone / out of range). */
  | 'target-lost';

/** Per-frame outcome of advancing the cast. */
export type InjectStep =
  | { kind: 'casting'; progress: number }
  | { kind: 'completed' }
  | { kind: 'cancelled'; reason: InjectCancelReason };

/** Conditions re-evaluated every frame (all pure inputs, no DOM/world). */
export interface InjectFrameInput {
  /** Targeting snapshot still points at the cast receiver. */
  sameTarget: boolean;
  /** Receiver mechanism animation started mid-cast (§7 case 2). */
  busy: boolean;
}

/** Start a cast on `receiverId` (elapsed 0). */
export function startInjectCast(receiverId: string): InjectCast {
  return { receiverId, elapsed: 0 };
}

/**
 * Advance the cast by `dt` seconds against `input`, returning the new cast
 * (`null` once finished/cancelled) and the step to apply.
 *
 * Cancellation conditions are evaluated BEFORE completion so an interrupting
 * frame can never both cancel and inject. `busy` ranks first among the
 * cancels: §7 case 2 is normative — a receiver whose animation started
 * mid-cast must receive NO effect call, ever. Button release does NOT
 * cancel (issue #182: the cast commits on press).
 */
export function advanceInjectCast(
  cast: InjectCast,
  dt: number,
  input: InjectFrameInput,
  castTimeS: number,
): { cast: InjectCast | null; step: InjectStep } {
  // §7 case 2: receiver turned busy mid-cast → cancel before any effect.
  if (input.busy) return { cast: null, step: { kind: 'cancelled', reason: 'busy' } };
  // Aim drifted off the receiver (cone/range loss is instantaneous).
  if (!input.sameTarget) {
    return { cast: null, step: { kind: 'cancelled', reason: 'target-lost' } };
  }

  const elapsed = cast.elapsed + dt;
  if (elapsed >= castTimeS) {
    return { cast: null, step: { kind: 'completed' } };
  }
  const next: InjectCast = { receiverId: cast.receiverId, elapsed };
  return { cast: next, step: { kind: 'casting', progress: elapsed / castTimeS } };
}

/**
 * Advance the post-injection cooldown by `dt`, clamped at 0 (spec §3.2:
 * 0.5 s between injections; pure arithmetic so tests stay timer-free).
 */
export function advanceCooldown(remainingS: number, dt: number): number {
  return Math.max(0, remainingS - dt);
}

/** True when another injection may start (cooldown expired). */
export function isCooldownReady(remainingS: number): boolean {
  return remainingS <= 0;
}
