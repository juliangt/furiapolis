import type { Vec3 } from './game.config';

/**
 * City backdrop layer (issue #170, SPEC 09 "Envolvente urbana"). PURE data
 * — no Three.js, no React. `scene/CityBackdrop` composes from these params
 * only (dependency invariant: config holds data, scene composes).
 *
 * Every level gets a backdrop so no play space reads as floating in the
 * void: a gradient sky dome, a distant instanced skyline ring (open strata),
 * perimeter façade walls (interior strata), a ground plane or abyss dressing
 * below the play volume, and — on walls — Metropolis-style murals whose
 * Spanish text lives in the i18n catalog (AGENTS.md rule 4).
 *
 * Landmark silhouettes are config-driven so future landmark assets (see
 * issue #131) only add an entry with a registry asset id.
 */

/** Enclosure kind: `open` (skyline ring) or `walled` (perimeter façades). */
export type BackdropEnclosure = 'open' | 'walled';

/** Below the play volume: distant ground plane, cloud/abyss layer, or none. */
export type BackdropGroundKind = 'plane' | 'abyss' | 'none';

/**
 * Gradient sky dome (issue #198): 4-stop vertical gradient — horizon,
 * horizon haze band, mid sky, zenith. `midColor`/`hazeColor` are optional:
 * when absent the dome derives them by mixing horizon → zenith. `stormClouds`
 * adds the subtle Celeste storm cloud bands near the horizon.
 */
export interface BackdropSky {
  /** Zenith color (top of the dome). */
  topColor: string;
  /** Horizon color (fades into the level fog). */
  horizonColor: string;
  /** Mid-sky color between horizon and zenith (optional, derived if absent). */
  midColor?: string;
  /** Horizon haze band color just above the horizon line (optional). */
  hazeColor?: string;
  /** Celeste strata: draw subtle storm cloud bands near the horizon. */
  stormClouds?: boolean;
}

/** Distant instanced silhouette ring around the playable area. */
export interface BackdropSkyline {
  /** Ring center (world XZ; Y = `yBase`). */
  center: Vec3;
  /** Ring radius (buildings sit ON the ring, jittered ±`radiusJitter`). */
  radius: number;
  /** Random-free placement jitter amplitude (m). */
  radiusJitter: number;
  /** Instance count. */
  count: number;
  /** Footprint width/depth range (m). */
  minWidth: number;
  maxWidth: number;
  /** Height range (m) — silhouettes tower over the play space. */
  minHeight: number;
  maxHeight: number;
  /** Instance base Y (buildings grow up from here). */
  yBase: number;
  /** Deterministic yaw jitter amplitude (rad, default 0 — axis aligned). */
  yawJitter: number;
  /** Silhouette palette (per-stratum; indexed deterministically). */
  palette: string[];
}

/** Perimeter façade wall ring: segments of a cylinder around the level. */
export interface BackdropWallRing {
  /** Ring center (world XZ; Y = `yBase`). */
  center: Vec3;
  /** Ring radius (walls stand ON the ring, facing inward). */
  radius: number;
  /** Wall height (m) and per-segment arc length (m). */
  height: number;
  segmentLength: number;
  /** Segment base Y. */
  yBase: number;
  /** Wall palette: [innerFace, variation] indexed deterministically. */
  palette: string[];
}

/** Mural panel projected onto a wall ring (rendered with i18n canvas text). */
export interface BackdropMural {
  /** Angle around the wall ring (rad, 0 = +X, CCW seen from above). */
  angle: number;
  /** Panel size (m). */
  width: number;
  height: number;
  /** Panel center Y. */
  y: number;
  /** i18n catalog key for the mural text (player-facing Spanish). */
  textKey: string;
  /** Ink color of the painted text/graphics. */
  inkColor: string;
  /** Panel base color (plaster). */
  baseColor: string;
}

/** Hero landmark silhouette slotted into the backdrop (config-driven). */
export interface BackdropLandmark {
  /** Registry model asset id (validated against MODEL_ASSETS in scene). */
  asset: string;
  position: Vec3;
  rotationY: number;
  /** Uniform scale (default 1). */
  scale: number;
}

/** Full backdrop spec for one level (looked up by level id). */
export interface BackdropConfig {
  enclosure: BackdropEnclosure;
  sky: BackdropSky;
  /** Ground/void dressing below the play volume. */
  ground: {
    kind: BackdropGroundKind;
    /** Plane/abyss layer Y (well below the play volume). */
    y: number;
    /** Extent (half-size) of the plane (m; abyss layers use a big disc). */
    extent: number;
    color: string;
  };
  skyline?: BackdropSkyline;
  walls?: BackdropWallRing;
  murals?: BackdropMural[];
  landmarks?: BackdropLandmark[];
}

// ---------------------------------------------------------------------------
// Per-level backdrops (SPEC 09 N1-N8). Centers/radii wrap each level's play
// volume; fog densities are tuned per level so silhouettes read hazy (see
// levels.config.ts comments and SPEC 09).
// ---------------------------------------------------------------------------

/** N1 — Las Bóvedas del Subte Profundo: walled vault, plane ground. */
const BACKDROP_01: BackdropConfig = {
  enclosure: 'walled',
  sky: {
    topColor: '#1a0c05',
    midColor: '#4d2009',
    hazeColor: '#6c2f10',
    horizonColor: '#8a3d16',
  },
  ground: { kind: 'plane', y: -3, extent: 220, color: '#170d08' },
  walls: {
    center: [10, 0, 0],
    // Inside the N1 fog read band (0.022 density ≈ 69 m) so the vault
    // enclosure actually reads (issue #170 fog pairing).
    radius: 68,
    height: 18,
    segmentLength: 24,
    yBase: -3,
    palette: ['#3a2318', '#2c1a12'],
  },
  murals: [
    {
      angle: Math.PI * 0.75,
      width: 14,
      height: 7,
      y: 5,
      textKey: 'mural.usina.warning',
      inkColor: '#ffb15e',
      baseColor: '#241408',
    },
    {
      angle: -Math.PI * 0.25,
      width: 14,
      height: 7,
      y: 5,
      textKey: 'mural.city.slogan',
      inkColor: '#e8a94f',
      baseColor: '#241408',
    },
  ],
};

/** N2 — La Usina del Riachuelo: walled industrial cathedral. */
const BACKDROP_02: BackdropConfig = {
  enclosure: 'walled',
  sky: {
    topColor: '#160a04',
    midColor: '#5c2408',
    hazeColor: '#7e330d',
    horizonColor: '#a34414',
  },
  ground: { kind: 'plane', y: -4, extent: 180, color: '#140b06' },
  walls: {
    center: [218, 0, 0],
    radius: 75,
    height: 24,
    segmentLength: 26,
    yBase: -4,
    palette: ['#33200f', '#271808'],
  },
  murals: [
    {
      angle: Math.PI * 0.5,
      width: 16,
      height: 8,
      y: 6,
      textKey: 'mural.usina.warning',
      inkColor: '#ff8a3d',
      baseColor: '#1d1006',
    },
    {
      angle: -Math.PI * 0.5,
      width: 16,
      height: 8,
      y: 6,
      textKey: 'mural.city.slogan',
      inkColor: '#ffb15e',
      baseColor: '#1d1006',
    },
  ],
};

/** N3 — Los Diques: FIRST EXTERIOR — port skyline must read through fog. */
const BACKDROP_03: BackdropConfig = {
  enclosure: 'open',
  sky: {
    topColor: '#31404f',
    midColor: '#5c6e80',
    hazeColor: '#78899a',
    horizonColor: '#8b99a8',
  },
  ground: { kind: 'plane', y: -8, extent: 420, color: '#2b3642' },
  skyline: {
    center: [-10, 0, 0],
    radius: 170,
    radiusJitter: 22,
    count: 64,
    minWidth: 10,
    maxWidth: 26,
    minHeight: 24,
    maxHeight: 70,
    yBase: -8,
    yawJitter: Math.PI / 8,
    palette: ['#3d4c5c', '#34424f', '#46586a', '#2e3a46'],
  },
};

/** N4 — El Palacio de las Aguas: portuario INTERIOR, walled halls. */
const BACKDROP_04: BackdropConfig = {
  enclosure: 'walled',
  sky: {
    topColor: '#101820',
    midColor: '#263448',
    hazeColor: '#3a4a5c',
    horizonColor: '#48586a',
  },
  ground: { kind: 'plane', y: -4, extent: 160, color: '#151b22' },
  walls: {
    center: [20, 0, 0],
    radius: 70,
    height: 22,
    segmentLength: 24,
    yBase: -4,
    palette: ['#2a3644', '#1f2833'],
  },
  murals: [
    {
      angle: 0,
      width: 14,
      height: 7,
      y: 6,
      textKey: 'mural.aguas.slogan',
      inkColor: '#7fb6c4',
      baseColor: '#182129',
    },
    {
      angle: Math.PI,
      width: 14,
      height: 7,
      y: 6,
      textKey: 'mural.city.slogan',
      inkColor: '#ffb15e',
      baseColor: '#182129',
    },
  ],
};

/** N5 — La Avenida Cívica: civic skyline; Obelisco closes the EAST view. */
const BACKDROP_05: BackdropConfig = {
  enclosure: 'open',
  sky: {
    topColor: '#1c1730',
    midColor: '#3a3252',
    hazeColor: '#4c4266',
    horizonColor: '#5e5274',
  },
  ground: { kind: 'plane', y: -6, extent: 460, color: '#232030' },
  skyline: {
    center: [60, 0, 0],
    radius: 190,
    radiusJitter: 26,
    count: 72,
    minWidth: 12,
    maxWidth: 30,
    minHeight: 30,
    maxHeight: 90,
    yBase: -6,
    yawJitter: Math.PI / 8,
    palette: ['#2c2440', '#241d34', '#352c4e', '#1e1830'],
  },
  landmarks: [
    // EAST perspective closure (SPEC 09 N5): the Chronometric Obelisk reads
    // down the whole avenue (x −6..126 at z ±9) from the spawn.
    { asset: 'landmark.obelisco', position: [210, -6, 0], rotationY: -Math.PI / 2, scale: 1 },
  ],
};

/** N6 — El Gran Auditorio: walled monumental shell. */
const BACKDROP_06: BackdropConfig = {
  enclosure: 'walled',
  sky: {
    topColor: '#120e1e',
    midColor: '#262040',
    hazeColor: '#332b4b',
    horizonColor: '#3e3356',
  },
  ground: { kind: 'plane', y: -4, extent: 170, color: '#181426' },
  walls: {
    center: [0, 0, 0],
    radius: 70,
    height: 28,
    segmentLength: 26,
    yBase: -4,
    palette: ['#2a2440', '#201b32'],
  },
  murals: [
    {
      angle: Math.PI * 0.5,
      width: 16,
      height: 8,
      y: 8,
      textKey: 'mural.auditorio.slogan',
      inkColor: '#b39ddb',
      baseColor: '#191430',
    },
    {
      angle: -Math.PI * 0.5,
      width: 16,
      height: 8,
      y: 8,
      textKey: 'mural.city.slogan',
      inkColor: '#d8a94e',
      baseColor: '#191430',
    },
  ],
};

/** N7 — La Torre de Varga: walled machine tower shaft. */
const BACKDROP_07: BackdropConfig = {
  enclosure: 'walled',
  sky: {
    // Celeste stratum: stormy horizon (issue #198) — haze band + storm clouds.
    topColor: '#0e1118',
    midColor: '#20293a',
    hazeColor: '#2c3646',
    horizonColor: '#333c4c',
    stormClouds: true,
  },
  ground: { kind: 'plane', y: -6, extent: 200, color: '#12161d' },
  walls: {
    center: [-40, 0, 0],
    radius: 90,
    height: 30,
    segmentLength: 30,
    yBase: -6,
    palette: ['#232b38', '#1a2029'],
  },
  murals: [
    {
      angle: Math.PI * 0.25,
      width: 14,
      height: 7,
      y: 7,
      textKey: 'mural.torre.warning',
      inkColor: '#7f9bd9',
      baseColor: '#141a24',
    },
    {
      angle: -Math.PI * 0.75,
      width: 14,
      height: 7,
      y: 7,
      textKey: 'mural.city.slogan',
      inkColor: '#d8a94e',
      baseColor: '#141a24',
    },
  ],
};

/** N8 — El Estrato Celeste: OPEN sky city over a cloud abyss. */
const BACKDROP_08: BackdropConfig = {
  enclosure: 'open',
  sky: {
    // Celeste stratum: blinding golden haze into stormy blue zenith (issue #198).
    topColor: '#24365a',
    midColor: '#5b7398',
    hazeColor: '#7c93b6',
    horizonColor: '#8fa3c6',
    stormClouds: true,
  },
  ground: { kind: 'abyss', y: -70, extent: 520, color: '#8fa3c6' },
  skyline: {
    center: [0, 34, 0],
    radius: 180,
    radiusJitter: 24,
    count: 56,
    minWidth: 12,
    maxWidth: 28,
    minHeight: 28,
    maxHeight: 84,
    yBase: -50,
    yawJitter: Math.PI / 8,
    palette: ['#3a4a6e', '#31405f', '#455a82', '#2a3752'],
  },
};

/** Backdrop per level id (`scene/` looks these up by `LevelDefinition.id`). */
export const LEVEL_BACKDROPS: Record<string, BackdropConfig> = {
  'level-01': BACKDROP_01,
  'level-02': BACKDROP_02,
  'level-03': BACKDROP_03,
  'level-04': BACKDROP_04,
  'level-05': BACKDROP_05,
  'level-06': BACKDROP_06,
  'level-07': BACKDROP_07,
  'level-08': BACKDROP_08,
};
