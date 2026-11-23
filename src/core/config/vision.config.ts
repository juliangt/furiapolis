/**
 * Schematic Vision (VISION ESQUEMÁTICA) tunables — SPEC 04.
 *
 * Pure constants; no three.js / React / Rapier dependencies (core/config must
 * stay leaf-level). Visual applications of these values live in
 * `scene/vision/`.
 */

/** Normative schematic palette (SPEC 04 §3). */
export interface VisionPalette {
  /** Solid geometry fill: bone white, flat 2-level shading, no color. */
  solid: string;
  /** Line work / outlines: ink black, constant screen-space width. */
  lines: string;
  /** Sky / background: deep black with a subtle 2 m technical grid (later phases). */
  background: string;
}

/** Mesh-exclusion categories (SPEC 04 §3 rows that get their own treatment). */
export type VisionExclusionCategory =
  | 'sky-background'
  | 'particles'
  | 'hud-sprite'
  | 'ghost-reveal';

export interface VisionExclusionRule {
  /** Category tag stored in `userData.visionExclude`. */
  category: VisionExclusionCategory;
  /** Human-readable reason (dev diagnostics only). */
  reason: string;
}

export const VISION_CONFIG = {
  palette: {
    solid: '#EDEAE2',
    lines: '#141414',
    background: '#141414',
  } satisfies VisionPalette,

  /** On/off cross-fade duration in seconds (issue #5). */
  transitionTimeS: 0.3,

  /**
   * Per-mesh opt-out tag: set `mesh.userData.excludeVision = true` (or
   * `userData.visionExclude = <category>`) to keep a mesh's original
   * materials while the vision mode is active. The check walks ancestors
   * too, so tagging a group excludes its whole subtree.
   */
  excludeTag: 'excludeVision' as const,
  excludeCategoryTag: 'visionExclude' as const,

  /**
   * Category-level exclusions: things that must NOT be flattened because
   * SPEC 04 gives them dedicated treatments (outlines, band colors, reveal
   * layers) in later phases of issue #5. Meshes opt in by tagging
   * `userData.visionExclude = <category>`; the dedicated render paths then
   * own their look.
   */
  exclusions: [
    { category: 'sky-background', reason: 'Sky/background gets the deep-black + grid treatment (SPEC 04 §3).' },
    { category: 'particles', reason: 'Particles are volumetric effects, not architectural geometry.' },
    { category: 'hud-sprite', reason: '3D HUD sprites must stay readable over the blueprint.' },
    { category: 'ghost-reveal', reason: 'Ghost/reveal-layer meshes get their own phase (outlines + reveal).' },
  ] satisfies readonly VisionExclusionRule[],
} as const;

/** Convenience type mirroring the frozen config object. */
export type VisionConfig = typeof VISION_CONFIG;
