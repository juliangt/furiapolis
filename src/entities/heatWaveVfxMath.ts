/**
 * Pure math for the MOLOCH Phase-1 heat-wave shader (issue #197).
 *
 * Split from `entities/HeatWave.tsx` so the radial hot/trailing profile and
 * flicker curves are unit-testable without three.js (AGENTS.md #5, same
 * precedent as `volumeVfxMath`). The GLSL in `heatWaveMaterial.ts` mirrors
 * these formulas on the SAME pooled torus geometry — the band-width/hit-test
 * contract is untouched, only the surface look changes.
 *
 * Radial convention (torus object space, major radius 1 / tube 1): the local
 * radial coordinate r = length(position.xy) runs 0 (tube center plane... the
 * wave INNER trailing side) to 2 (outer leading rim). The wave expands
 * outward, so the LEADING edge is the outer rim (r → 2) — white-hot — and
 * the TRAILING dissipation falls off toward the inner rim.
 */

/** Heat-wave shader look parameters (defaults used by the factory). */
export interface HeatWaveSurfaceParams {
  /** Base fragment opacity before radial/flicker/life factors. */
  opacity: number;
  /** Normalized radius where the white-hot rim ramp begins (1..2). */
  hotRimStart: number;
  /** Trailing (inner) fade width in normalized radius units. */
  trailingWidth: number;
  /** Flicker speed (rad/s) of the primary shimmer wave. */
  flickerSpeedRadS: number;
}

export const HEAT_WAVE_SURFACE: HeatWaveSurfaceParams = {
  opacity: 0.75,
  hotRimStart: 1.3,
  trailingWidth: 0.7,
  flickerSpeedRadS: 9.1,
};

/**
 * White-hot leading factor (0..1): 0 below `hotRimStart`, → 1 at the outer
 * rim (r = 2) via smoothstep — the readable "here it comes" crest.
 */
export function heatLeadingFactor(r: number, hotRimStart: number): number {
  const t = Math.min(1, Math.max(0, (r - hotRimStart) / Math.max(1e-6, 2 - hotRimStart)));
  return t * t * (3 - 2 * t);
}

/**
 * Trailing dissipation factor (0..1): 1 at/above the tube center (r = 1,
 * the wave crest plane), fading to 0 across `trailingWidth` toward the
 * inner rim — the cooled wake left behind the leading edge.
 */
export function heatTrailingFactor(r: number, trailingWidth: number): number {
  const t = Math.min(1, Math.max(0, 1 - (1 - r) / Math.max(1e-6, trailingWidth)));
  return t * t * (3 - 2 * t);
}

/**
 * Shimmer flicker (0..1) at time `tS` and angular seed `seed` (radians):
 * two detuned sines — fast shimmer over a slow throb.
 */
export function heatFlicker(tS: number, seed: number, flickerSpeedRadS: number): number {
  const fast = Math.sin(tS * flickerSpeedRadS + seed);
  const slow = Math.sin(tS * flickerSpeedRadS * 0.37 + seed * 2.3);
  return Math.min(1, Math.max(0, 0.5 + 0.35 * fast + 0.15 * slow));
}

/**
 * Final wave alpha (0..1): base × trailing × flicker × life fade
 * (life fade comes from the existing end-of-run dissipate, 0..1).
 */
export function heatWaveAlpha(
  baseOpacity: number,
  trailing: number,
  flicker: number,
  lifeFade: number,
): number {
  return Math.min(1, Math.max(0, baseOpacity * trailing * flicker * lifeFade));
}

/**
 * Hot/cool color mix weight (0..1): white-hot crest vs amber-red wake,
 * driven by the leading factor (and lifted slightly by the flicker).
 */
export function heatColorMix(leading: number, flicker: number): number {
  return Math.min(1, Math.max(0, leading * 0.85 + flicker * 0.15));
}
