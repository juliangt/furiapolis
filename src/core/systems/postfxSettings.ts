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
