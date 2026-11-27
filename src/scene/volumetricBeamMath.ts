/**
 * Pure math for SOFT volumetric light surfaces (issue #194).
 *
 * The "cheap volumetric" art pass (instanced `light-shaft` cylinders and the
 * ShadowCaster's normal-vision beam cone) used to render hard-edged capped
 * primitives with flat opacity. Both now fade the SAME way, and the fade
 * functions live here so the look is unit-testable and shared:
 *
 * - `fresnelFactor`: view-angle rim fade — grazing normals (silhouette edge)
 *   stay visible, face-on normals (looking straight through the volume)
 *   disappear. Gives beams soft edges without post-processing.
 * - `endFade`: vertical fade toward both open ends of a cylinder (uv.y ∈
 *   [0, 1] runs tip→base) so the caps-less shafts dissolve instead of
 *   showing a hard cut line.
 * - `beamConeParams`: spotlight-cone geometry derivation (base radius from
 *   the half-angle and reach) shared by the beam cone mesh.
 *
 * Scene composition (`levelFramework.tsx`, `ShadowCaster.tsx`) feeds these
 * values into shaders as uniforms — no logic there, same pattern as
 * `shadowFollowMath` / `backdropMath`.
 */

/**
 * Fresnel-style view-angle attenuation (pure).
 *
 * @param viewDotNormal `dot(viewDir, normal)` in [-1, 1] (abs is taken —
 *   double-sided volumes have flipped normals back-facing to the camera).
 * @param power Fresnel exponent (higher = tighter rim, faster falloff).
 * @param base Floor opacity seen face-on (the beam body must remain faintly
 *   readable straight-on, not only at the rim).
 * @param gain Extra opacity added at the silhouette rim.
 * @returns Combined factor in [base, base + gain] — multiply by the
 *   material's base opacity to get the fragment alpha.
 */
export function fresnelFactor(
  viewDotNormal: number,
  power: number,
  base: number,
  gain: number,
): number {
  const d = Math.min(1, Math.max(0, Math.abs(viewDotNormal)));
  const rim = Math.pow(1 - d, power);
  return base + gain * rim;
}

/**
 * Vertical end fade (pure): smooth 0→1→0 ramp over the first/last
 * `fadeFraction` of the shaft (uv.y ∈ [0, 1]). An `openEnded` cylinder
 * therefore dissolves at both mouths instead of ending on a hard edge.
 * `fadeFraction` is clamped to [0, 0.5] (both fades must fit in [0, 1]).
 */
export function endFade(v: number, fadeFraction: number): number {
  const f = Math.min(0.5, Math.max(0, fadeFraction));
  if (f === 0) return 1;
  const head = Math.min(1, Math.max(0, v / f));
  const tail = Math.min(1, Math.max(0, (1 - v) / f));
  // Smoothstep-shaped ramps (3t² − 2t³) for a soft, C1-continuous fade.
  const headSmooth = head * head * (3 - 2 * head);
  const tailSmooth = tail * tail * (3 - 2 * tail);
  return headSmooth * tailSmooth;
}

/** Tuned beam parameters for the light-shaft preset (issue #194). */
export const SHAFT_BEAM = {
  /** Fresnel exponent (rim tightness). */
  fresnelPower: 1.6,
  /** Face-on opacity floor (relative to the base opacity). */
  fresnelBase: 0.35,
  /** Rim opacity gain (relative to the base opacity). */
  fresnelGain: 0.65,
  /** Fraction of the shaft height faded at each end. */
  endFadeFraction: 0.22,
} as const;

/** Tuned beam parameters for the ShadowCaster normal-vision cone (#194). */
export const REFLECTOR_BEAM = {
  /** Fresnel exponent — tighter rim so the beam reads as a volume. */
  fresnelPower: 2,
  /** Face-on opacity floor. */
  fresnelBase: 0.18,
  /** Rim opacity gain. */
  fresnelGain: 0.82,
  /** Fraction of the cone height faded at each end. */
  endFadeFraction: 0.15,
  /** Peak fragment opacity (multiplied by the fresnel+fade factors). */
  peakOpacity: 0.28,
} as const;

/**
 * Beam-cone geometry params (pure): the open-ended cylinder that visually
 * fills a spotlight cone of FULL angle `focusAngleRad` over a slant reach of
 * `reachM`, starting with a small mouth radius at the lamp (so the cone does
 * not pinch to a degenerate point at the apex).
 */
export function beamConeParams(
  focusAngleRad: number,
  reachM: number,
  mouthRadiusM = 0.08,
): { mouthRadius: number; baseRadius: number; length: number } {
  const halfAngle = Math.max(0.001, focusAngleRad / 2);
  const baseRadius = Math.max(mouthRadiusM, Math.tan(halfAngle) * reachM);
  return { mouthRadius: mouthRadiusM, baseRadius, length: reachM };
}
