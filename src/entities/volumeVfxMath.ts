/**
 * Pure math for the DamageVolume procedural VFX (issue #197).
 *
 * Split from `entities/DamageVolume.tsx` so the steam billow and desync
 * interference curves are unit-testable without three.js — same precedent
 * as `scene/waterSurfaceMath` (AGENTS.md #5). The GLSL shaders in
 * `volumeVfxMaterials.ts` mirror these formulas.
 */

// ---------------------------------------------------------------------------
// Steam jet (vertical billowing noise column, faded at edges/ends)
// ---------------------------------------------------------------------------

/** Steam column look parameters (defaults used by the material factory). */
export interface SteamColumnParams {
  /** Base fragment opacity before edge/end/churn factors. */
  opacity: number;
  /** Rise speed of the billow pattern, cycles per second (uv space). */
  riseCyclesPerS: number;
  /** Billow spatial frequency across the column width (uv space). */
  churnFrequency: number;
  /** Fraction of the column height faded at the top end (uv, ≤0.5). */
  topFadeFraction: number;
  /** Fraction of the column height faded at the bottom end (uv, ≤0.5). */
  bottomFadeFraction: number;
  /** Fraction of the half-width faded at each side edge (uv, ≤0.5). */
  sideFadeFraction: number;
}

export const STEAM_COLUMN: SteamColumnParams = {
  opacity: 0.55,
  riseCyclesPerS: 0.9,
  churnFrequency: 7.3,
  topFadeFraction: 0.45,
  bottomFadeFraction: 0.25,
  sideFadeFraction: 0.35,
};

/** Raw billow wave (−1..1) at column UV `(u, v)` and time `tS`. */
export function steamBillow(
  u: number,
  v: number,
  tS: number,
  p: Pick<SteamColumnParams, 'churnFrequency' | 'riseCyclesPerS'>,
): number {
  const wave =
    Math.sin(u * p.churnFrequency + v * p.churnFrequency * 0.6 - tS * p.riseCyclesPerS * 6.2831) +
    Math.sin(u * p.churnFrequency * 1.7 - v * p.churnFrequency * 0.9 + tS * p.riseCyclesPerS * 4.7);
  return wave * 0.5;
}

/**
 * Side edge fade (0..1): 1 in the core, → 0 at the column silhouette
 * (|u − 0.5| → 0.5). `sideFadeFraction` controls the soft rim width.
 */
export function steamSideFade(u: number, sideFadeFraction: number): number {
  const edge = Math.abs(u - 0.5) / 0.5; // 0 center → 1 at sides
  const t = Math.min(1, Math.max(0, 1 - edge / Math.max(1e-6, sideFadeFraction)));
  return t * t * (3 - 2 * t);
}

/**
 * Vertical end fade (0..1): the base (v = 0) fades over
 * `bottomFadeFraction`, the mouth (v = 1) over `topFadeFraction` — the jet
 * dissolves into the air at the top and roots into the vent at the bottom.
 */
export function steamEndFade(
  v: number,
  topFadeFraction: number,
  bottomFadeFraction: number,
): number {
  const head = smooth01(Math.min(1, v / Math.max(1e-6, topFadeFraction)));
  const tail = smooth01(Math.min(1, (1 - v) / Math.max(1e-6, bottomFadeFraction)));
  return head * tail;
}

/**
 * Final column alpha (0..1): base opacity × side × end × churn.
 * `churn` is the 0..1 normalized billow (see `steamChurn`).
 */
export function steamAlpha(
  baseOpacity: number,
  side: number,
  end: number,
  churn: number,
): number {
  return Math.min(1, Math.max(0, baseOpacity * side * end * (0.7 + 0.3 * churn)));
}

/** Normalized churn pulse (0..1) from the raw billow wave. */
export function steamChurn(billow: number): number {
  return Math.min(1, Math.max(0, billow * 0.5 + 0.5));
}

// ---------------------------------------------------------------------------
// Desync zone (Fresnel interference-wave shell)
// ---------------------------------------------------------------------------

/** Desync shell look parameters (defaults used by the material factory). */
export interface DesyncShellParams {
  opacity: number;
  /** Interference spatial frequency along u (uv space). */
  frequencyU: number;
  /** Interference spatial frequency along v (uv space). */
  frequencyV: number;
  /** Interference phase speeds (rad/s) for the two waves. */
  phaseSpeedU: number;
  phaseSpeedV: number;
  fresnelPower: number;
  fresnelBase: number;
  fresnelGain: number;
}

export const DESYNC_SHELL: DesyncShellParams = {
  opacity: 0.32,
  frequencyU: 9.4,
  frequencyV: 6.2,
  phaseSpeedU: 1.4,
  phaseSpeedV: -0.9,
  fresnelPower: 2.2,
  fresnelBase: 0.15,
  fresnelGain: 0.85,
};

/**
 * Interference term (−1..1) of two counter-phased plane waves over the
 * shell UV — the moiré the Fresnel rim rides on.
 */
export function desyncInterference(
  u: number,
  v: number,
  tS: number,
  p: Pick<DesyncShellParams, 'frequencyU' | 'frequencyV' | 'phaseSpeedU' | 'phaseSpeedV'>,
): number {
  const waveU = Math.sin(u * p.frequencyU * 6.2831 + tS * p.phaseSpeedU);
  const waveV = Math.sin(v * p.frequencyV * 6.2831 + tS * p.phaseSpeedV);
  return (waveU + waveV) * 0.5;
}

/**
 * Shell alpha (0..1): base opacity breathing over the interference term,
 * lifted at the Fresnel rim (ndv = clamped |n·view|).
 */
export function desyncAlpha(
  baseOpacity: number,
  interference: number,
  fresnelFactor: number,
): number {
  const breathe = 0.72 + 0.28 * interference;
  return Math.min(1, Math.max(0, baseOpacity * breathe * (0.35 + 0.65 * fresnelFactor)));
}

/** Shared smoothstep(0,1,x). */
function smooth01(t: number): number {
  return t * t * (3 - 2 * t);
}
