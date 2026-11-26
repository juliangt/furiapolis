/**
 * Pure pulse hold controller — SPEC 03 §3.4 (issue #4 part 7).
 *
 * Owns the hold-to-charge state machine for the Resonance Pulse: progress
 * 0→1 over the configured hold time (0.6 s). Releasing mid-charge cancels
 * without cost (the Stability cost is only paid on completion, by the
 * caller, via the pure `applyPulse` in `frequency.ts`).
 *
 * Zero three.js / React / Rapier imports. Time is injected (`dt`), never a
 * real timer, so everything is deterministic and unit-testable — same
 * pattern as `inject.ts` and `absorb.ts`.
 */

/** In-flight pulse charge. `null` (caller's perspective) = idle. */
export interface PulseCharge {
  /** Seconds accumulated holding (injectable time). */
  elapsed: number;
}

/** Per-frame outcome of advancing the charge. */
export type PulseStep =
  | { kind: 'charging'; progress: number }
  | { kind: 'completed' }
  | { kind: 'cancelled'; reason: 'released' | 'locked-diapason' };

/** Conditions re-evaluated every frame (pure inputs, no DOM/world). */
export interface PulseFrameInput {
  /** Pulse action still held this frame. */
  held: boolean;
  /** Diapasón locked by the Vigía shriek (RF-008: no pulse while locked). */
  locked: boolean;
}

/** Start a pulse charge (elapsed 0). */
export function startPulseCharge(): PulseCharge {
  return { elapsed: 0 };
}

/**
 * Advance the charge by `dt` seconds against `input`. Releasing mid-charge
 * cancels without cost; holding past `holdTimeS` completes (the caller then
 * pays the Stability cost and emits the area event).
 */
export function advancePulseCharge(
  charge: PulseCharge,
  dt: number,
  input: PulseFrameInput,
  holdTimeS: number,
): { charge: PulseCharge | null; step: PulseStep } {
  // RF-008: the shriek lock seizes the whole Diapasón, not just injection —
  // an in-flight charge is cancelled with no cost (issue #114). The lock
  // outranks the button release: it is the fresher, external interrupt.
  if (input.locked) return { charge: null, step: { kind: 'cancelled', reason: 'locked-diapason' } };
  if (!input.held) return { charge: null, step: { kind: 'cancelled', reason: 'released' } };

  const elapsed = charge.elapsed + dt;
  if (elapsed >= holdTimeS) {
    return { charge: null, step: { kind: 'completed' } };
  }
  return { charge: { elapsed }, step: { kind: 'charging', progress: elapsed / holdTimeS } };
}

/**
 * Advance the pulse internal recharge by `dt`, clamped at 0 (SPEC 03 §3.4:
 * 2 s between pulses; pure arithmetic so tests stay timer-free).
 */
export function advancePulseCooldown(remainingS: number, dt: number): number {
  return Math.max(0, remainingS - dt);
}

/** True when another pulse may start (recharge expired). */
export function isPulseCooldownReady(remainingS: number): boolean {
  return remainingS <= 0;
}
