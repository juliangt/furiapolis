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
    /** Player ink-silhouette fill (SPEC 04 §3: Kael row). */
    ink: string;
    /** Player ink-silhouette contour (SPEC 04 §3: Kael row — white outline). */
    playerOutline: string;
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
    ink: '#141414',
    playerOutline: '#FFFFFF',
  } satisfies VisionPalette,

  /** On/off cross-fade duration in seconds (issue #5). */
  transitionTimeS: 0.3,

  /**
   * Re-scan interval in seconds of GAME delta while vision is active (E07b
   * phase 7): how often the scene graph is re-walked to catch meshes mounted
   * after the activation walk (enemies/props spawned mid-vision). Cost is one
   * `scene.traverse` per interval; only not-yet-swapped eligible meshes are
   * touched, via the known-set diff in `schematicCandidates.ts`.
   */
  rescanIntervalS: 0.25,

  /**
   * Pure B/W shading quantization (issue #199, SPEC 04 §3): the schematic
   * fills' LIT Lambert output is stepped to two neutral gray tones so the
   * colored level lights (Abysal orange, Portuary blue) never tint the
   * blueprint. The Rec. 709 luminance weights live in
   * `scene/vision/schematicShadingMath.ts` (mirrored in GLSL). Applied with
   * the shared `uVisionMix` ramp, so the crossfade stays smooth.
   */
  shading: {
    /** Luminance threshold separating the dark and light tones. */
    threshold: 0.5,
    /** Neutral gray level emitted below the threshold. */
    darkLevel: 0.14,
    /** Neutral gray level emitted above the threshold. */
    lightLevel: 0.92,
  },

  /**
   * Screen-space outline pass (SPEC 04 §3 line work, E04 phase 2). Pure
   * numbers only: the scene layer derives three.js-specific values (texel
   * offsets, resolution scaling) from these.
   */
  outline: {
    /** Nominal edge width in pixels at `referenceHeightPx` (SPEC 04: ~2 px @ 1080p). */
    widthPx: 2,
    /** Resolution the `widthPx` value is calibrated for; width scales linearly with height. */
    referenceHeightPx: 1080,
    /**
     * Relative depth discontinuity (fraction of the center pixel's depth)
     * that counts as a silhouette edge.
     */
    depthThreshold: 0.02,
    /** View-space normal distance that counts as a crease/interior edge. */
    normalThreshold: 0.25,
    /**
     * Anti-alias ramp half-width as a FRACTION of each threshold (issue
     * #199): the binary `step()` edge tests become symmetric `smoothstep`
     * ramps of this half-width, killing the 1-px flicker of hard thresholding
     * while keeping the same nominal edge positions (0.5 = one threshold
     * either side).
     */
    aaWidth: 0.5,
    /**
     * Far-distance edge fade in meters (issue #199): line opacity starts
     * ramping down at `farFadeStartM` view distance and is fully gone at
     * `farFadeEndM`, so the 1-px silhouettes of distant geometry fade out
     * instead of aliasing.
     */
    farFadeStartM: 40,
    farFadeEndM: 80,
    /** Line opacity over the schematic fill. */
    opacity: 1.0,
  },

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

  /**
   * Per-mesh/group treatment tag (SPEC 04 §3, E07d phase 6): set
   * `userData.visionTreatment = 'ink-silhouette'` on a mesh or group and the
   * schematic swap assigns the dedicated ink-silhouette materials (black fill
   * + white inverted-hull outline) instead of the shared bone-white fill.
   * The tag is inherited down the subtree (checked in the same traversal as
   * the exclusions), so tagging the player root covers its skinned meshes and
   * any tool mounted on them. Value is a treatment id from `treatments`.
   */
  treatmentTag: 'visionTreatment' as const,

  /** Treatment ids for `treatmentTag` (SPEC 04 §3 rows). */
  treatments: {
    /** Kael under Vision: black fill + white contour, reads as ink silhouette. */
    'ink-silhouette': true,
  } as Record<string, true>,

  /** Ink-silhouette treatment parameters (SPEC 04 §3, Kael row). */
  inkSilhouette: {
    /** Contour shell width in world units (inverted-hull offset along normals). */
    outlineWidthM: 0.022,
  },

  /**
   * Per-mesh reveal-layer tag (SPEC 04 §2 pass 3, E04 phase 4): set
   * `mesh.userData.revealLayer = <RevealLayerId>` (or on a Group to tag the
   * whole subtree). Flagged meshes are invisible in normal mode and render
   * ONLY while vision is active, with their own ghost treatment — so they are
   * implicitly excluded from the schematic material swap. Levels flag meshes;
   * the reveal API (scene/vision) only reads this tag — no entity/level
   * imports, the scene composes.
   */
  revealTag: 'revealLayer' as const,

  /** Ghost reveal layers (SPEC 04 §2 pass 3 / §3 "cables y tuberías"). */
  reveal: {
    /** Ghost fill opacity for the dashed-line look (cables/pipes). */
    ghostOpacity: 0.35,
    /** Vision-cone fill opacity (SPEC 04 §3: 30% translucency). */
    coneOpacity: 0.3,
    /**
     * Per-layer ghost color. Cables/pipes = thick black lines (SPEC 04 §3);
     * vision cones = the accent yellow, 30%.
     */
    layerColors: {
      cables: '#141414',
      pipes: '#141414',
      'vision-cone': '#D8B84A',
    } satisfies Record<RevealLayerId, string>,
  },

  /**
   * Pure placeholder parameters for building vision-cone meshes in scene code
   * (E09 will feed real FSM data; SPEC 04 §4: the drawn cone IS the detection
   * cone). `angle` is the FULL cone angle in radians; `direction` need not be
   * normalized.
   */
  coneDefaults: {
    /** 30° full-angle placeholder; replaced by FSM data in E09. */
    angle: Math.PI / 6,
    distance: 6,
  },

  /**
   * Watcher detection-cone layer (SPEC 04 §4, E09 part 5 — RF-065): the cone
   * drawn in Vision is the DETECTION cone, registered by each Watcher in
   * `core/systems/watcherCones.ts` (same `WATCHER_DETECTION_CONFIG` params +
   * frame-side eye/yaw). Fill opacity reuses `reveal.coneOpacity`; these are
   * the per-FSM-phase fill colors.
   */
  watcherCone: {
    /** Neutral phase (patrol / search / stunned): the accent yellow. */
    neutralColor: '#D8B84A',
    /**
     * Pre-confirm suspicion ramp target (issue #186): the fill lerps
     * neutral → suspicious with `confirmedS / hysteresisS` so the 0.3 s
     * grace window reads in Vision too, before the binary alert flip.
     */
    suspiciousColor: '#E88A3A',
    /** Threat phase (alert / chase — acquired, SPEC 07 §1): warning orange. */
    alertColor: '#E4572E',
    /** Solid rim (line work over the 30% fill). */
    rimColor: '#141414',
    rimOpacity: 0.9,
  },

  /**
   * Reflector lit-volume layer (SPEC 04 §4, E13 part 2 — D-17): each
   * ShadowCaster registers its LIVE focus in `core/systems/reflectorFocus`
   * and Vision draws the exact lit volume (same origin/direction/angle the
   * detection condition 3 consumes). Fill opacity reuses
   * `reveal.coneOpacity`; the color is distinct from the watcher-cone yellow
   * so reflector light reads as ENVIRONMENT, not threat.
   */
  reflectorVolume: {
    /** Lit-volume fill: warm lamp tone, distinguishable from watcher cones. */
    fillColor: '#7FD8C9',
    /** Solid rim (line work over the fill, same convention as cones). */
    rimColor: '#141414',
    rimOpacity: 0.7,
  },

  /**
   * Camera FOV override while Vision is active (SPEC 04 §4, P2 — issue
   * #128): the gameplay camera blends its mode FOV toward this value with
   * the shared `visionMixState` ramp (no snap; reversible mid-ramp).
   */
  camera: {
    /** FOV in degrees during Vision. */
    fovDegrees: 55,
  },

  /**
   * Technical grid background (SPEC 04 §3, issue #128): deep black backdrop
   * with a subtle technical-plan grid, visible only while Vision is active.
   * Rendered as a camera-following additive backdrop plane; scene code
   * (`scene/vision/VisionBackground`) derives sizes/repeats from these with
   * `visionBackdropMath.ts`.
   */
  background: {
    /** Grid cell size in meters at the backdrop depth (SPEC 04: 2 m). */
    gridCellM: 2,
    /** Grid line opacity multiplier over the mix ramp (subtle). */
    lineOpacity: 0.35,
    /** Backdrop plane distance from the camera (m); geometry closer hides it. */
    depthM: 40,
  },
} as const;

/** Known reveal layers (E04 phase 4). E09 reuses 'vision-cone' for FSM cones. */
export type RevealLayerId = 'cables' | 'pipes' | 'vision-cone';

/**
 * Reveal layers the player can toggle in Settings (SPEC 04 §4 — RF-022,
 * issue #124): the three mesh reveal layers PLUS the reflector light-volume
 * layer (drawn by `scene/vision/ReflectorVolumes`, not a `revealLayer` tag).
 */
export type RevealLayerSettingId = RevealLayerId | 'light-volume';

/** Display/config order of the toggleable reveal layers. */
export const REVEAL_LAYER_SETTING_IDS = [
  'cables',
  'pipes',
  'vision-cone',
  'light-volume',
] as const satisfies readonly RevealLayerSettingId[];

/**
 * Accessibility "reduce flicker" (SPEC 04 §4 — RF-106, issue #124): the
 * sweeping reflector spotlight is the game's strobe-like light source.
 * Purely VISUAL dampening — detection is geometric (raycast + cone math) and
 * never reads the real light, so halving the spotlight intensity changes no
 * gameplay outcome.
 */
export const REDUCE_FLICKER_LIGHT_SCALE = 0.5;

/**
 * Pure parameters for building/placing a vision-cone mesh (scene code turns
 * these into geometry; the reveal API stays free of entity/level imports).
 */
export interface RevealConeParams {
  /** Cone apex, world space. */
  origin: [number, number, number];
  /** Cone opening direction (normalized internally). */
  direction: [number, number, number];
  /** FULL cone angle in radians. */
  angle: number;
  /** Slant length from apex to base rim. */
  distance: number;
}

/** Convenience type mirroring the frozen config object. */
export type VisionConfig = typeof VISION_CONFIG;
