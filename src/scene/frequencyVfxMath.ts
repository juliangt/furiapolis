/**
 * Pure math for the Tuning Fork 3D VFX (issue #195).
 *
 * Split from `scene/FrequencyVfx.tsx` (and friends) so timing/scale curves
 * are unit-testable without three.js — same precedent as
 * `interactionMarkerMath` / `shadowFollowMath`.
 */

/** Normalized elapsed progress of an effect that started `elapsedS` ago. */
export function vfxProgress(elapsedS: number, durationS: number): number {
  return Math.min(1, Math.max(0, durationS > 0 ? elapsedS / durationS : 1));
}

/**
 * Expanding shockwave ring radius (issue #195): ease-out cubic from 0 to
 * `radiusM` over `durationS` — fast bloom, gentle settle.
 */
export function ringRadiusM(elapsedS: number, durationS: number, radiusM: number): number {
  const t = vfxProgress(elapsedS, durationS);
  const ease = 1 - Math.pow(1 - t, 3);
  return radiusM * ease;
}

/** Shockwave ring opacity: linear fade to 0 across the effect window. */
export function ringOpacity(elapsedS: number, durationS: number): number {
  return 1 - vfxProgress(elapsedS, durationS);
}

/**
 * FrequencyNode proximity fade with a readable FLOOR (issue #195): the old
 * clamp shrank the indicator to scale 0 within 1.2 m of the camera, so the
 * node vanished exactly when the player stood next to it. Now the scale
 * ramps 1 → `floor` between `outerM` and `innerM` and never goes below
 * `floor`.
 */
export function nodeProximityScale(
  distanceM: number,
  innerM: number,
  outerM: number,
  floor: number,
): number {
  const t = Math.min(1, Math.max(0, (distanceM - innerM) / (outerM - innerM)));
  return floor + (1 - floor) * t;
}

/**
 * Tether wave phase (issue #195): traveling wave position along the
 * Juan→node beam, in beam-parameter turns (wrap with % 1). Speed is
 * `wavesPerS` turns/s.
 */
export function tetherWavePhase(elapsedS: number, wavesPerS: number): number {
  return (elapsedS * wavesPerS) % 1;
}

/**
 * Tether thickness pulse (m): base radius plus a breathing term driven by
 * channel progress (thicker as the channel completes).
 */
export function tetherRadiusM(baseRadiusM: number, progress: number): number {
  return baseRadiusM * (1 + 0.5 * progress);
}
