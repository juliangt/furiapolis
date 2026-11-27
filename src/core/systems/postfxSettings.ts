import type { PostProcessingConfig } from '@/core/config';

/**
 * Pure post-processing accessibility/gating logic (issue #196). `scene/PostFX`
 * calls these per frame / per mount; kept pure so the gating rules are unit
 * testable (see `postfxSettings.test.ts`).
 */

/**
 * Effective film-grain opacity. The 1927-celluloid grain is a flicker
 * effect: it must vanish entirely when the player enables the
 * `reduceFlicker` accessibility setting or Schematic Vision is active
 * (the flat B/W schematic look is the point of vision mode — grain would
 * fight it, mirroring the vignette/aberration attenuation in PostFX).
 */
export function grainOpacity(
  baseOpacity: number,
  gates: { reduceFlicker: boolean; visionActive: boolean },
): number {
  if (gates.reduceFlicker || gates.visionActive) return 0;
  return baseOpacity;
}

/**
 * Whether the half-resolution N8AO pass runs for this quality preset.
 * Only `high` enables it (crevice grounding is a budget-dependent nicety);
 * the guard also tolerates presets with no `ao` block at all.
 */
export function isAoActive(postProcessing: PostProcessingConfig): boolean {
  return postProcessing.ao?.enabled ?? false;
}

/**
 * Hue-rotation basis for the `HueSaturationEffect` `hue` VEC3 uniform
 * (issue #196). The shader rotates RGB channels by dot products against this
 * basis; the effect's radians accessor fills it exactly like this. Extracted
 * so the frame driver can write the uniform directly (its accessor property
 * is lint-hostile for ref-derived writes) with testable pure math.
 */
export function hueBasis(hueRadians: number): { x: number; y: number; z: number } {
  const sin = Math.sin(hueRadians);
  const cos = Math.cos(hueRadians);
  return {
    x: (2 * cos + 1) / 3,
    y: (-Math.sqrt(3) * sin - cos + 1) / 3,
    z: (Math.sqrt(3) * sin - cos + 1) / 3,
  };
}
