/**
 * Pure math for the Schematic Vision B/W shading (issue #199, SPEC 04 §3
 * "pure 2-level architectural shading"): Rec. 709 luminance + 2-tone
 * quantization. Free of three.js imports so every formula is unit-testable
 * (AGENTS rule 5 — same pattern as `schematicOutlineMath.ts`).
 *
 * Consumer: `scene/vision/SchematicVision.tsx` — the GLSL injected via
 * `onBeforeCompile` mirrors these formulas EXACTLY; if one changes, the
 * other must change with it. The colored level lights (Abysal orange,
 * Portuary blue) tint the lit Lambert output; quantizing the LIT color to
 * two neutral gray levels removes the tint entirely: gray is the only
 * fixed point of any light-color multiply.
 */

/** Default tuning, mirrored in `VISION_CONFIG.shading` (kept in sync). */
export const SCHEMATIC_SHADING_DEFAULTS = {
  /** Rec. 709 luminance weights (linear-light dots). */
  weights: [0.2126, 0.7152, 0.0722],
  /** Luminance threshold separating the dark and light tones. */
  threshold: 0.5,
  /** Neutral gray level emitted below the threshold. */
  darkLevel: 0.14,
  /** Neutral gray level emitted above the threshold. */
  lightLevel: 0.92,
} as const;

/** Rec. 709 luminance of a linear RGB color. */
export function luminance(
  r: number,
  g: number,
  b: number,
  weights: readonly [number, number, number] = SCHEMATIC_SHADING_DEFAULTS.weights,
): number {
  return r * weights[0] + g * weights[1] + b * weights[2];
}

/**
 * 2-tone quantization of a lit color (issue #199): the luminance is stepped
 * at `threshold` and the chosen tone is emitted as flat NEUTRAL gray
 * (darkLevel / lightLevel), so no colored light can tint the blueprint.
 * Returns [r, g, b] with r = g = b = tone.
 */
export function twoTone(
  r: number,
  g: number,
  b: number,
  params: {
    threshold: number;
    darkLevel: number;
    lightLevel: number;
    weights: readonly [number, number, number];
  } = SCHEMATIC_SHADING_DEFAULTS,
): [number, number, number] {
  const tone = luminance(r, g, b, params.weights) > params.threshold
    ? params.lightLevel
    : params.darkLevel;
  return [tone, tone, tone];
}
