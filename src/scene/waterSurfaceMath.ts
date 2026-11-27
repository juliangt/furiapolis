/**
 * Pure math for the procedural water surface shader (issue #197).
 *
 * Split from `scene/WaterChamber.tsx` so the wave, foam, Fresnel and
 * uniform-driving curves are unit-testable without three.js — same
 * precedent as `volumetricBeamMath` / `frequencyVfxMath` (AGENTS.md #5:
 * extract the testable math of visual wiring).
 *
 * The shader itself (`waterSurfaceMaterial.ts`) mirrors these GLSL form
 * formulas: dual-scrolling sine ripples displaced in the vertex stage,
 * shore foam from a smoothstep band at the sheet edges, and a Fresnel
 * deep/shallow tint mix in the fragment stage.
 */

/** Parameters for one water surface material (defaults below). */
export interface WaterSurfaceParams {
  /** Ripple amplitude (m) of each of the two wave components. */
  rippleAmpM: number;
  /** Wavelength (m) shared by both wave components. */
  rippleLengthM: number;
  /** Scroll speed (m/s) of wave component A. */
  scrollSpeedAMps: number;
  /** Scroll speed (m/s) of wave component B (different direction). */
  scrollSpeedBMps: number;
  /** Foam band width at the sheet edges (m). */
  foamWidthM: number;
  /** Foam peak opacity multiplier (0..1 — scales the white rim). */
  foamStrength: number;
  /** Fresnel power (higher = tighter rim). */
  fresnelPower: number;
  /** Face-on floor of the Fresnel tint factor. */
  fresnelBase: number;
  /** Rim gain of the Fresnel tint factor. */
  fresnelGain: number;
  /** Peak vertical displacement the vertex shader may apply (m). */
  maxDisplacementM: number;
}

export const WATER_SURFACE: WaterSurfaceParams = {
  rippleAmpM: 0.02,
  rippleLengthM: 1.6,
  scrollSpeedAMps: 0.35,
  scrollSpeedBMps: 0.22,
  foamWidthM: 0.55,
  foamStrength: 0.85,
  fresnelPower: 2.4,
  fresnelBase: 0.25,
  fresnelGain: 0.6,
  maxDisplacementM: 0.05,
};

/**
 * Wave elevation (m) of the two-component ripple field at surface point
 * (`x`, `y`) and time `tS`: component A travels +X, component B travels
 * the diagonal (1, 0.6) normalized — the mismatch breaks the periodic
 * look. Peak-to-peak ≤ `2 × rippleAmpM` per component.
 */
export function rippleHeightM(
  x: number,
  y: number,
  tS: number,
  p: Pick<WaterSurfaceParams, 'rippleAmpM' | 'rippleLengthM' | 'scrollSpeedAMps' | 'scrollSpeedBMps'>,
): number {
  const [a, b] = rippleComponents(x, y, tS, p);
  return p.rippleAmpM * (a + b);
}

/** The two raw wave components (−1..1 each): `[waveA, waveB]`. */
export function rippleComponents(
  x: number,
  y: number,
  tS: number,
  p: Pick<WaterSurfaceParams, 'rippleLengthM' | 'scrollSpeedAMps' | 'scrollSpeedBMps'>,
): [number, number] {
  const k = (2 * Math.PI) / p.rippleLengthM;
  const waveA = Math.sin(k * (x - p.scrollSpeedAMps * tS));
  const waveB = Math.sin(k * (0.857 * x + 0.515 * y - p.scrollSpeedBMps * tS));
  return [waveA, waveB];
}

/**
 * Distance (m) from a surface UV (0..1 square) to the nearest sheet edge,
 * given the plane's [width, depth] in meters. 0 exactly at an edge.
 */
export function edgeDistanceM(u: number, v: number, widthM: number, depthM: number): number {
  const du = Math.min(u, 1 - u) * widthM;
  const dv = Math.min(v, 1 - v) * depthM;
  return Math.min(du, dv);
}

/**
 * Foam factor (0..1): 1 at the very edge, fading to 0 at `foamWidthM`
 * inland (smoothstep — no hard seam). Beyond the band it is exactly 0.
 */
export function foamFactor(edgeDistM: number, foamWidthM: number): number {
  if (foamWidthM <= 0) return 0;
  const t = Math.min(1, Math.max(0, edgeDistM / foamWidthM));
  return 1 - t * t * (3 - 2 * t); // 1 - smoothstep(0, 1, t)
}

/**
 * Fresnel tint factor (0..1+): `fresnelBase` face-on, rising by
 * `fresnelGain` toward grazing view angles with exponent `fresnelPower`.
 * `ndotV` is the clamped |n·viewDir| (1 face-on, 0 grazing).
 * GLSL-mirror of `fresnelFactor` in `volumetricBeamMath.ts`.
 */
export function waterFresnelFactor(
  ndotV: number,
  power: number,
  base: number,
  gain: number,
): number {
  const fres = Math.pow(1 - Math.min(1, Math.max(0, ndotV)), power);
  return base + gain * fres;
}

/**
 * Deep/shallow tint mix weight (0..1) from the normalized ripple height
 * (−1..1): crests lean shallow (1), troughs lean deep (0).
 */
export function depthMixWeight(normalizedWave: number): number {
  return Math.min(1, Math.max(0, normalizedWave * 0.5 + 0.5));
}

/** Vertex-stage uniform time value: plain seconds, wrapped at 1 h (precision). */
export function wrapShaderTime(tS: number): number {
  return tS % 3600;
}

/** Fragment-stage churn pulse (0..1) applied over the foam band. */
export function foamChurn(tS: number, u: number, v: number): number {
  return 0.5 + 0.5 * Math.sin(6.2831 * (u * 3.1 + v * 2.3) + tS * 1.7);
}
