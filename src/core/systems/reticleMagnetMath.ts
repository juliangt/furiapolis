/**
 * Pure reticle-magnet math (issue #178 deliverable 4).
 *
 * No three.js / React / DOM dependencies (the `*Math.ts` pattern): the frame
 * driver (`scene/TargetingSystem`) calls these once per tick with plain
 * numbers — the angular distance already computed for target picking, the
 * node's screen-space projection, and the reticle's resting offset — and
 * feeds the result into the change-only magnet snapshot. All tunables come
 * from `core/config/frequency.config.ts` (`RETICLE_MAGNET_CONFIG`).
 *
 * Feel contract (modeled on the #163 interaction magnet):
 * - Presentation only — the magnet NEVER moves the aim ray; target
 *   acquisition (6° cone, range, LOS, ranking) is untouched.
 * - Strength eases smoothly (smoothstep) to 0 at the snap radius, with no
 *   target, off-screen or behind-camera nodes.
 * - The visual offset glides with an exponential approach, never jumps.
 */

import { RETICLE_MAGNET_CONFIG } from '../config';

/** Config subset consumed by the smoothing helper (tests inject overrides). */
export type ReticleMagnetTuning = Pick<
  typeof RETICLE_MAGNET_CONFIG,
  'approachRate'
>;

/**
 * Magnet strength in 0..1 for a node at `angularDistanceRad` from the aim
 * ray: 1 dead-on, easing to 0 at `snapRadiusRad` and beyond (smoothstep on
 * the inverse normalized distance — same soft-in/soft-out feel as the #163
 * interaction magnet). Degenerate `snapRadiusRad <= 0` yields 1 only for an
 * exact hit.
 */
export function reticleMagnetStrength(
  angularDistanceRad: number,
  snapRadiusRad: number = RETICLE_MAGNET_CONFIG.snapRadiusRad,
): number {
  if (snapRadiusRad <= 0) return angularDistanceRad <= 0 ? 1 : 0;
  const t = 1 - angularDistanceRad / snapRadiusRad;
  const clamped = Math.min(1, Math.max(0, t));
  return clamped * clamped * (3 - 2 * clamped);
}

/**
 * Blend the reticle's resting offset with the magnet target position by
 * `strength` (clamped to 0..1): 0 keeps the resting bias exactly, 1 sits on
 * the node's projected position. Offsets are percents of the viewport height
 * from screen center (positive x = right, positive y = down).
 */
export function blendReticleOffset(
  restXPct: number,
  restYPct: number,
  targetXPct: number,
  targetYPct: number,
  strength: number,
): { offsetXPercent: number; offsetYPercent: number } {
  const s = Math.min(1, Math.max(0, strength));
  return {
    offsetXPercent: restXPct + (targetXPct - restXPct) * s,
    offsetYPercent: restYPct + (targetYPct - restYPct) * s,
  };
}

/**
 * Frame smoothing: move the current offset toward the blended target by an
 * exponential approach of the remaining gap (`rate` in 1/s, the
 * `positionSnapRate` pattern from #163), so the pointer glides instead of
 * jumping. Robust to any `dt`: negative/zero dt returns the current offset
 * unchanged, a huge dt converges exactly onto the target (the factor is
 * `1 − e^(−rate·dt)`, bounded to 0..1). Same units as `blendReticleOffset`.
 */
export function approachReticleOffset(
  currentXPct: number,
  currentYPct: number,
  targetXPct: number,
  targetYPct: number,
  rate: number,
  dt: number,
): { offsetXPercent: number; offsetYPercent: number } {
  const safeDt = Math.max(0, dt);
  const factor = rate <= 0 ? 1 : 1 - Math.exp(-rate * safeDt);
  return {
    offsetXPercent: currentXPct + (targetXPct - currentXPct) * factor,
    offsetYPercent: currentYPct + (targetYPct - currentYPct) * factor,
  };
}
