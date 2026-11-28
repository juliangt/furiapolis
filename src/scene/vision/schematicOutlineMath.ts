/**
 * Pure math for the Schematic Vision outline pass (issue #199, SPEC 04 §3):
 * depth linearization, Roberts-cross edge response with smoothstep
 * anti-aliasing and far-distance opacity attenuation. Free of three.js
 * imports so every formula is unit-testable (AGENTS rule 5 — same pattern
 * as `visionBackdropMath.ts`).
 *
 * Consumer: `scene/vision/SchematicOutlineEffect.ts` — the GLSL in that
 * shader mirrors these formulas EXACTLY; if one changes, the other must
 * change with it.
 */

/**
 * Converts a non-linear perspective depth-buffer value [0, 1] to the signed
 * view-space distance to the fragment (negative, three.js convention).
 *
 * Exactly three's `perspectiveDepthToViewZ` (packing.glsl): -near maps to 0,
 * -far maps to 1, so `viewZ = (near * far) / ((far - near) * depth - far)`.
 */
export function perspectiveDepthToViewZ(
  depth: number,
  near: number,
  far: number,
): number {
  return (near * far) / ((far - near) * depth - far);
}

/**
 * Roberts-cross depth edge response with smoothstep anti-aliasing (issue
 * #199): the four diagonal samples produce the two cross differences
 * `d1 = |z1 - z3|`, `d2 = |z2 - z4|` (LINEARIZED view distances, positive).
 *
 * The relative threshold `threshold` is compared against the response scaled
 * by the fragment's own linear distance `viewDistance` (relative metric keeps
 * silhouettes stable across the depth range), and the hard binary step is
 * replaced by a symmetric `smoothstep` ramp of half-width `aaWidth ·
 * threshold`, which removes the 1-px flicker of hard thresholding.
 *
 * Returns the edge intensity in [0, 1].
 */
export function robertsCrossDepthEdge(
  z1: number,
  z2: number,
  z3: number,
  z4: number,
  viewDistance: number,
  threshold: number,
  aaWidth: number,
): number {
  const diff = Math.max(Math.abs(z1 - z4), Math.abs(z2 - z3));
  const metric = diff / Math.max(viewDistance, 1e-6);
  const lo = threshold * (1 - aaWidth);
  const hi = threshold * (1 + aaWidth);
  return smoothstep(lo, hi, metric);
}

/**
 * Normal edge response with smoothstep anti-aliasing (issue #199): same ramp
 * as the depth edge but on an absolute view-space normal distance, since
 * crease strength does not scale with distance.
 */
export function normalEdge(
  normalDiff: number,
  threshold: number,
  aaWidth: number,
): number {
  return smoothstep(threshold * (1 - aaWidth), threshold * (1 + aaWidth), normalDiff);
}

/**
 * Far-distance attenuation (issue #199): past `fadeStartM` view distance the
 * edge opacity ramps linearly (smoothstep) down to 0 at `fadeEndM`, so the
 * noisy 1-px silhouettes of distant geometry fade out instead of flickering.
 * Returns a multiplier in [0, 1].
 */
export function farDistanceAttenuation(
  viewDistance: number,
  fadeStartM: number,
  fadeEndM: number,
): number {
  return 1 - smoothstep(fadeStartM, fadeEndM, viewDistance);
}

/** GLSL/HLSL `smoothstep(edge0, edge1, x)` semantics. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
