import { t } from '@/core/i18n';
import type { MusicPresetId } from './audio.config';
import type { Vec3 } from './game.config';

/**
 * Configuración de niveles (SPEC 02 §2.5 / SPEC 09). PURE data — no Three.js,
 * no React. `scene/levels/` consumes it declaratively; rules live in core.
 *
 * Structure: the ordered campaign list holds the full demo arc (levels
 * 01–08, N1–N8). Future levels append to `LEVELS` following the same shape —
 * the framework (`scene/levels/levelFramework.tsx`) needs no changes.
 *
 * Fog densities are tuned (issue #170) so the city backdrop layer reads:
 * interiors are thinned until their perimeter wall ring is inside the
 * FogExp2 read band (~1.52/density meters), exteriors until the skyline
 * ring reads as a hazy silhouette. Paired with backdrops.config.ts.
 */

/** Estratos verticales de Furiapolis (GDD §6): canonical ids (SPEC 12 §3, D-16). */
export type StratumId = 'abisal' | 'portuario' | 'civico' | 'celeste';

/**
 * Ambiente por estrato. `fog` maps 1:1 to THREE.FogExp2 (color + density):
 * Abisal = dense orange ("niebla naranja densa, sombras duras", SPEC 09 N1).
 * `postPreset` is a REFERENCE to a PostFX tuning entry (key of the post
 * config table, consumed by `scene/PostFX` once per-level post lands) —
 * kept as a string so core stays structural.
 */
/** Shadow parameters for the stratum's ONE dynamic-shadow light (E08 rule). */
export interface StratumKeyLight {
  color: string;
  intensity: number;
  position: Vec3;
  shadow?: {
    bias: number;
    normalBias: number;
    /** Shadow frustum half-extent (orthographic, centered on the origin). */
    cameraExtent: number;
  };
}

/**
 * Per-stratum lighting block (E08 part 1 — moved from the global scaffold
 * rig `environment.config.ts` into the level manifest). Rule: emissives +
 * fog first; AT MOST one dynamic-shadow light per view (`key`), everything
 * else is shadow-free. Levels WITHOUT this block keep the global scaffold.
 */
export interface StratumLighting {
  ambient: { color: string; intensity: number };
  hemisphere: { sky: string; ground: string; intensity: number };
  /** The single dynamic-shadow light of the stratum. */
  key: StratumKeyLight;
  rim: { color: string; intensity: number; position: Vec3 };
  fill: { color: string; intensity: number; position: Vec3 };
  /** Cheap volumetric: shadow-free spotlights read as pools through the fog. */
  spots: Array<{
    color: string;
    intensity: number;
    position: Vec3;
    /** Aim point (spotLight.target is driven imperatively from this). */
    target: Vec3;
    angle: number;
    penumbra: number;
    distance: number;
    decay: number;
  }>;
}

export interface LevelAmbience {
  fog: { color: string; density: number };
  /** Light accents for the stratum (positions/colors from the art pass). */
  accents: Array<{ color: string; intensity: number; position: Vec3; distance: number; decay: number }>;
  /** Optional per-stratum light rig (replaces the global scaffold lighting). */
  lighting?: StratumLighting;
  /**
   * Per-stratum Image-Based Lighting (issue #191): base
   * `scene.environmentIntensity` for the procedural PMREM studio derived
   * from `lighting` (key/rim/horizon palette). Consumed by
   * `scene/ProceduralIBL`; zeroed during Schematic Vision.
   */
  ibl?: { intensity: number };
  /** Post-processing preset reference (see PostFX presets, E04 / E08). */
  postPreset: string;
}

/** Puzles del nivel (SPEC 09: ids `PUZ-NN-X`, usados en guardado). */
export type PuzzleId =
  | 'PUZ-01-A'
  | 'PUZ-01-B'
  | 'PUZ-01-C'
  | 'PUZ-01-D'
  // RF-055 drawbridge (issue #138 decision B): Túnel 2 zanja crossing.
  | 'PUZ-01-E'
  | 'PUZ-02-A'
  | 'PUZ-02-B'
  | 'PUZ-02-C'
  | 'PUZ-03-A'
  | 'PUZ-03-B'
  | 'PUZ-03-C'
  | 'PUZ-03-D'
  | 'PUZ-04-A'
  | 'PUZ-04-B'
  | 'PUZ-04-C'
  | 'PUZ-05-A'
  | 'PUZ-05-B'
  | 'PUZ-05-C'
  | 'PUZ-06-A'
  | 'PUZ-06-B'
  | 'PUZ-06-C'
  // E15 part 2 (issue #16): PUZ-07-A/B latched from the sandbox prototype
  // room; the level-07 module (parts 5-6) absorbs them with the manifest.
  | 'PUZ-07-A'
  | 'PUZ-07-B'
  // E15 part 4 (issue #16): PUZ-07-C (coil-stretch swarm management) and
  // PUZ-07-D (Varga's lab 3-step emitter disconnection) latched from the
  // `?scene=lab` sandbox; same absorption note as A/B above.
  | 'PUZ-07-C'
  | 'PUZ-07-D';

/** Un nivel de la campaña: orden + ambiente + ids declarativos. */
export interface LevelDefinition {
  /** Stable id used by save/checkpoint (`levelId`). */
  id: string;
  /** Player-facing name (resolved from the i18n catalog, RF-109). */
  name: string;
  /** Depth plate, e.g. −60 m (diegetic sign at spawn). */
  cota: string;
  /**
   * Ten-Hour Clock face value at this level (issue #134 decision A): the
   * campaign covers ONE full cycle of the Reloj de Diez Horas, so the
   * manifest climbs hora 0 (N1) → hora 9 (N8). Rendered on the diegetic
   * clock plate beside the spawn cota (see `scene/levels/ClockSign`).
   */
  clockHour: number;
  stratum: StratumId;
  /**
   * Tango porteño music layer for this level (issue #172, SPEC 12 §7):
   * layered ON TOP of the `stratum` ambience (D-16 intact). `undefined`
   * = no music (ambience-only scenes: N2, N4, N7, N8). Crossfaded by the
   * MusicScheduler on level entry (`core/audio/hooks.ts`).
   */
  music?: MusicPresetId;
  ambience: LevelAmbience;
  /** Player spawn (XZ ground position + yaw; Y is capsule-derived). */
  spawn: { position: [number, number]; yaw: number };
  /** Calibration Stations in the level (SPEC 05 §2: ≥ 2 per level). */
  stationIds: string[];
  /** Puzzles in this level (SPEC 09 ids). */
  puzzleIds: PuzzleId[];
}

// ---------------------------------------------------------------------------
// LEVEL 1 — Las Bóvedas del Subte Profundo (cota −60 m) · SPEC 09 N1
// Stratum Abisal: dense orange FogExp2, hard shadows, sodium/gold accents.
// Graybox geometry: kit pieces are placed in scene/levels/level-01/data.
// ---------------------------------------------------------------------------

const LEVEL_01: LevelDefinition = {
  id: 'level-01',
  name: t('level-01.name'),
  cota: t('level-01.sign.cota'),
  // Cycle start: deep night in the Abisal vaults (one full cycle, #134 A).
  clockHour: 0,
  stratum: 'abisal',
  // Issue #172 (phase 5, optional flavor): the menu theme heard DISTANT and
  // heavily filtered — a bandoneón leaking from a subnet café two levels up.
  music: 'subte',
  ambience: {
    // Issue #221: fog thinned (0.022 → 0.018) and desaturated a step — the
    // old values replaced 30–60% of every surface color with saturated orange
    // inside the 0–40 m gameplay band.
    fog: { color: '#a54b20', density: 0.018 },
    accents: [
      { color: '#ff8a3d', intensity: 24, distance: 26, decay: 2, position: [-34, 4, 0] },
      { color: '#ffb15e', intensity: 24, distance: 26, decay: 2, position: [8, 4, 0] },
      { color: '#e8a94f', intensity: 18, distance: 26, decay: 2, position: [50, 5, 0] },
    ],
    // E08 part 1 (issue #9): per-stratum light rig moved from the global
    // scaffold into the manifest. Abisal (SPEC 09 N1): dense orange fog,
    // HARD shadows (one shadowed key), warm sodium key vs. cold rim.
    // Issue #221: ambient/fill lifted off near-black so unlit PBR surfaces
    // (metalness 0.55–0.85, diffuse ∝ (1−metalness)) don't crush to black;
    // first accent moved over the spawn platform (was x=−30, spawn x=−34).
    lighting: {
      ambient: { color: '#4a3020', intensity: 0.8 },
      hemisphere: { sky: '#9a5c38', ground: '#180d08', intensity: 0.5 },
      key: {
        color: '#ffcf9a',
        intensity: 2.4,
        position: [8, 30, 14],
        shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 62 },
      },
      rim: { color: '#4a6a96', intensity: 1.3, position: [-32, 16, -28] },
      fill: { color: '#5c3624', intensity: 0.8, position: [-20, 10, 26] },
      // Cheap volumetric pools (shadow-free spots read through the fog). The
      // first pool lights the spawn platform itself (issue #221).
      spots: [
        { color: '#ffb877', intensity: 180, position: [-34, 8.2, 0], target: [-34, 0, 0], angle: 0.5, penumbra: 0.7, distance: 20, decay: 1.6 },
        { color: '#ffb877', intensity: 180, position: [7.5, 8.2, 0], target: [7.5, 0, 0], angle: 0.5, penumbra: 0.7, distance: 20, decay: 1.6 },
        { color: '#ffb877', intensity: 160, position: [30, 7.5, 0], target: [30, 0, 0], angle: 0.45, penumbra: 0.7, distance: 18, decay: 1.6 },
        { color: '#ffc98f', intensity: 180, position: [52, 8.5, 0], target: [52, 0, 0], angle: 0.5, penumbra: 0.6, distance: 20, decay: 1.6 },
      ],
    },
    ibl: { intensity: 0.6 },
    postPreset: 'abisal',
  },
  spawn: { position: [-34, 0], yaw: 0 },
  stationIds: ['st-n1-01', 'st-n1-02'],
  puzzleIds: ['PUZ-01-A', 'PUZ-01-B', 'PUZ-01-C', 'PUZ-01-D', 'PUZ-01-E'],
};

// ---------------------------------------------------------------------------
// LEVEL 2 — La Usina del Riachuelo (cota −30 m) · SPEC 09 N2
// Same Abisal stratum (one stratum higher), industrial cathedral ambience.
// E10 part 1: LAYOUT ONLY — no puzzles yet (PUZ-02-A..C land in parts 2-4
// and are appended to `puzzleIds` then; the validator only enforces manifest
// puzzles, so an empty list keeps RF-139 green while the level is a shell).
// ---------------------------------------------------------------------------

const LEVEL_02: LevelDefinition = {
  id: 'level-02',
  name: t('level-02.name'),
  cota: t('level-02.sign.cota'),
  clockHour: 1,
  stratum: 'abisal',
  ambience: {
    // Same Abisal fog family as N1, a touch thinner and darker (higher
    // stratum, bigger hall — the vertical volume must read through it).
    // Issue #221: thinned/desaturated in step with N1.
    fog: { color: '#9c451c', density: 0.017 },
    accents: [
      { color: '#ff8a3d', intensity: 26, distance: 30, decay: 2, position: [203, 6, 0] },
      { color: '#ffb15e', intensity: 26, distance: 30, decay: 2, position: [218, 8, 0] },
      { color: '#e8a94f', intensity: 20, distance: 30, decay: 2, position: [231, 6, 0] },
      { color: '#ff6a2a', intensity: 30, distance: 24, decay: 2, position: [218, 7, 0] },
    ],
    // Abisal light rig (one shadowed key + cold rim + warm spots), aimed at
    // the boiler hall: spots pool over the climb, the pit and the center top.
    // Issue #221: ambient/fill lifted off near-black (same rationale as N1).
    lighting: {
      ambient: { color: '#452a15', intensity: 0.8 },
      hemisphere: { sky: '#94542e', ground: '#150b06', intensity: 0.5 },
      key: {
        color: '#ffcf9a',
        intensity: 2.4,
        position: [218, 34, 18],
        shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 40 },
      },
      rim: { color: '#4a6a96', intensity: 1.4, position: [176, 20, -30] },
      fill: { color: '#5c3624', intensity: 0.8, position: [252, 14, 30] },
      spots: [
        { color: '#ffb877', intensity: 190, position: [206, 9, 9], target: [206, 0, 9], angle: 0.5, penumbra: 0.7, distance: 20, decay: 1.6 },
        { color: '#ffb877', intensity: 190, position: [227, 9, 7.5], target: [227, 1.6, 7.5], angle: 0.5, penumbra: 0.7, distance: 20, decay: 1.6 },
        { color: '#ffc98f', intensity: 220, position: [218, 12, 0], target: [218, 6.1, 0], angle: 0.55, penumbra: 0.6, distance: 24, decay: 1.6 },
        { color: '#ff9a4d', intensity: 170, position: [218, 9, -9], target: [218, -6.9, -9], angle: 0.5, penumbra: 0.7, distance: 24, decay: 1.6 },
      ],
    },
    ibl: { intensity: 0.6 },
    postPreset: 'abisal',
  },
  // Spawn on the ground ring, west side, facing east along the south lane.
  spawn: { position: [203, 9], yaw: 0 },
  stationIds: ['st-n2-01', 'st-n2-02'],
  // E10 parts 2-4 deliver PUZ-02-A (alternating piston phase climb), PUZ-02-B
  // (boiler pressure stabilization) and PUZ-02-C (master valve, 90 s cycle).
  puzzleIds: ['PUZ-02-A', 'PUZ-02-B', 'PUZ-02-C'],
};

// ---------------------------------------------------------------------------
// LEVEL 3 — Los Diques y el Puente Transbordador (cota 0 m) · SPEC 09 N3
// FIRST EXTERIOR level: Portuario stratum — blue-grey fog, sodium lamps.
  // E11 part 2 (issue #12): LAYOUT + the transbordador gondola; PUZ-03-A
  // lands in part 5 and PUZ-03-B..D in later parts (appended to
  // `puzzleIds` as each mounts).
// ---------------------------------------------------------------------------

const LEVEL_03: LevelDefinition = {
  id: 'level-03',
  name: t('level-03.name'),
  cota: t('level-03.sign.cota'),
  // Dawn breaks over the estuary (first exterior, open air).
  clockHour: 3,
  stratum: 'portuario',
  // Issue #172: bandoneón + guitar 2×4 over the dock ambience — rioplatense
  // dawn-at-the-docks.
  music: 'docks',
  ambience: {
    // Portuario (SPEC 09 N3): blue-grey foggy port, visibly thinner than the
    // Abisal interiors (open air) but still foggy — the silhouettes of the
    // cranes/silos must read through it. Full art pass lands in part 7.
    fog: { color: '#5c6b7d', density: 0.011 },
    accents: [
      // Sodium lamps (warm orange) over the blue-grey base — the N3 palette.
      { color: '#ffb15e', intensity: 26, distance: 32, decay: 2, position: [-30, 5, 30] },
      { color: '#ff9a4d', intensity: 26, distance: 32, decay: 2, position: [8, 5, 32] },
      { color: '#ffb15e', intensity: 22, distance: 30, decay: 2, position: [30, 5, -8] },
      { color: '#ffb15e', intensity: 22, distance: 30, decay: 2, position: [-30, 5, -30] },
    ],
    // Portuario light rig: cold overcast key (the only shadow light), warm
    // sodium rim/fill accents, sodium spot pools on the docks.
    // Issue #221: ambient/fill lifted for the shared readability baseline.
    lighting: {
      ambient: { color: '#2c3a4a', intensity: 0.8 },
      hemisphere: { sky: '#54657a', ground: '#141a22', intensity: 0.55 },
      key: {
        color: '#cdd6e2',
        intensity: 1.9,
        position: [18, 36, 22],
        shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 60 },
      },
      rim: { color: '#b87a3a', intensity: 1.1, position: [-46, 18, -30] },
      fill: { color: '#2e3c4c', intensity: 0.75, position: [40, 14, 40] },
      spots: [
        { color: '#ffb877', intensity: 180, position: [-28, 8, 32], target: [-28, 0, 32], angle: 0.5, penumbra: 0.7, distance: 22, decay: 1.6 },
        { color: '#ffb877', intensity: 180, position: [-8, 8, 30], target: [-8, 0, 30], angle: 0.5, penumbra: 0.7, distance: 22, decay: 1.6 },
        { color: '#ffb877', intensity: 180, position: [0, 8, 22], target: [0, 0, 22], angle: 0.5, penumbra: 0.7, distance: 22, decay: 1.6 },
        { color: '#ffb877', intensity: 160, position: [5, 8, 5], target: [5, 0, 5], angle: 0.45, penumbra: 0.7, distance: 18, decay: 1.6 },
      ],
    },
    ibl: { intensity: 0.55 },
    postPreset: 'portuario',
  },
  // Spawn on the south outer dock (muelle A), facing east along the waterfront.
  spawn: { position: [-30, 34], yaw: 0 },
  stationIds: ['st-n3-01', 'st-n3-02'],
  // E11/#12 part 5 delivers PUZ-03-A: inject a MEDIA sample into
  // `rx.n3.barquilla` to slow the gondola to 25 % — the slowdown LATCHES
  // (RF-087 persistence) instead of the interim effect-hold timer. Part 6
  // delivers PUZ-03-B: freeze the 3 island gantry cranes aligned (one band
  // each) to release their suspended containers and clear the north passage.
  // Part 7 delivers PUZ-03-C: the timing-hop lane over the north river
  // (gated by PUZ-03-B; a traversal puzzle — no frequency receiver). Part 8
  // delivers PUZ-03-D: brake the Sabueso (0 Hz at the braking section) and
  // divert it (inverted media at the aguja) to open the galpón route.
  puzzleIds: ['PUZ-03-A', 'PUZ-03-B', 'PUZ-03-C', 'PUZ-03-D'],
};

// ---------------------------------------------------------------------------
// LEVEL 4 — El Palacio de las Aguas y los Tanques (cota +25 m) · SPEC 09 N4
// Portuario INTERIOR: the labyrinthine cast-iron palace. E12 part 2
// (issue #13): LAYOUT ONLY — no puzzles yet (PUZ-04-A..C land in later parts
// and are appended to `puzzleIds` as each mounts, same convention as the N2
// part-1 shell). New mechanic arrives with PUZ-04-A: water level/pressure.
// ---------------------------------------------------------------------------

const LEVEL_04: LevelDefinition = {
  id: 'level-04',
  name: t('level-04.name'),
  cota: t('level-04.sign.cota'),
  clockHour: 4,
  stratum: 'portuario',
  ambience: {
    // Portuario INTERIOR (SPEC 09 N4): the same blue-grey family as N3 but
    // thicker (sealed iron halls, no open sky) and dimmer — sodium accents +
    // wet teal glints carry the "agua" read through the fog.
    // Issue #221: lightened/thinned so the iron halls don't crush to black.
    fog: { color: '#485665', density: 0.017 },
    accents: [
      { color: '#ffb15e', intensity: 22, distance: 26, decay: 2, position: [4, 6, 8] },
      { color: '#ffb15e', intensity: 22, distance: 26, decay: 2, position: [22, 6, -8] },
      { color: '#ffb15e', intensity: 20, distance: 26, decay: 2, position: [40, 6, 6] },
      { color: '#4f8fa0', intensity: 16, distance: 24, decay: 2, position: [40, 3, -4] },
    ],
    // Interior light rig: one cold shadowed key high in the atrium vault,
    // warm sodium rim/fill, sodium spot pools per room (atrium, galleries,
    // tank hall). Issue #221: ambient/fill lifted.
    lighting: {
      ambient: { color: '#2a3642', intensity: 0.75 },
      hemisphere: { sky: '#48586a', ground: '#10151b', intensity: 0.5 },
      key: {
        color: '#cdd6e2',
        intensity: 1.7,
        position: [10, 30, 10],
        shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 40 },
      },
      rim: { color: '#b87a3a', intensity: 1.0, position: [-20, 14, -24] },
      fill: { color: '#2e3c4c', intensity: 0.7, position: [56, 12, 24] },
      spots: [
        { color: '#ffb877', intensity: 170, position: [6, 8, 8], target: [6, 0, 8], angle: 0.5, penumbra: 0.7, distance: 20, decay: 1.6 },
        { color: '#ffb877', intensity: 170, position: [21, 8, 0], target: [21, 0, 0], angle: 0.5, penumbra: 0.7, distance: 22, decay: 1.6 },
        { color: '#ffb877', intensity: 170, position: [40, 8, -4], target: [40, 0, -4], angle: 0.5, penumbra: 0.7, distance: 22, decay: 1.6 },
      ],
    },
    ibl: { intensity: 0.55 },
    postPreset: 'portuario',
  },
  // Spawn in the atrio (west end), facing east into the palace.
  spawn: { position: [4, 8], yaw: 0 },
  stationIds: ['st-n4-01', 'st-n4-02'],
  // E12/#13 part 4 delivers PUZ-04-A: the sealed-chamber level puzzle —
  // float the deck up (climb latch) and drain to reveal the lower passage.
  // Part 5 delivers PUZ-04-B: the 3-valve crossing — operate them in order;
  // wrong/late = kind failure (alarm + partial reset, never death). Part 6
  // delivers PUZ-04-C: the column-hall traversal past 2 slow intro Watchers
  // (steam columns + door gates cut the sight lines; reloj markers read the
  // safe windows; the east-exit trigger solves — PUZ-03-C convention).
  puzzleIds: ['PUZ-04-A', 'PUZ-04-B', 'PUZ-04-C'],
};

// ---------------------------------------------------------------------------
// LEVEL 5 — Las Galerías de la Avenida Colosal (cota +60 m) · SPEC 09 N5
// FIRST CÍVICO-stratum level: open civic exterior. E13 part 3 (issue #14):
// LAYOUT ONLY — the monumental avenue with 3 surveillance zones, each with a
// DESIGNED shadow corridor (see level-05.data for the light/shadow plan).
// PUZ-05-A..C land in later parts and are appended to `puzzleIds` as each
// mounts (N2 part-1 shell convention). New mechanic: shadow manipulation
// (reflectors + real shadows break detection, SPEC 07 §0.1).
// ---------------------------------------------------------------------------

export const LEVEL_05: LevelDefinition = {
  id: 'level-05',
  name: t('level-05.name'),
  cota: t('level-05.sign.cota'),
  // Mid-cycle: the avenue's night equals the clock's half turn.
  clockHour: 5,
  stratum: 'civico',
  // Issue #172: night street-bandoneón lament under the Obelisco backdrop.
  music: 'avenue',
  ambience: {
    // Cívico (SPEC 09 N5): open monumental avenue at night — the thinnest
    // fog so far (the Obelisco backdrop must read down the whole avenue),
    // cold night base + sodium façade accents. Contrast matters twice here:
    // artistically (Art Déco) and MECHANICALLY — "iluminado vs en sombra"
    // must be readable without opening Visión (plan risk #2).
    fog: { color: '#2e3644', density: 0.009 },
    accents: [
      { color: '#ffb15e', intensity: 24, distance: 34, decay: 2, position: [20, 7, 10] },
      { color: '#ffb15e', intensity: 24, distance: 34, decay: 2, position: [55, 7, -10] },
      { color: '#ffb15e', intensity: 24, distance: 34, decay: 2, position: [90, 7, 10] },
      { color: '#4f8fa0', intensity: 18, distance: 40, decay: 2, position: [120, 10, 0] },
    ],
    // Colosal light rig: one cold MOON key (the only shadow light — it gives
    // the avenue its ambient shadow structure), sodium rim/fill, warm spot
    // pools per zone plaza. Issue #221: ambient/fill lifted MODERATELY — the
    // reflector mechanic needs "lit vs shadow" contrast, so this stratum
    // keeps the darkest baseline of the campaign.
    lighting: {
      ambient: { color: '#26303e', intensity: 0.65 },
      hemisphere: { sky: '#3e4e64', ground: '#10141b', intensity: 0.5 },
      key: {
        color: '#b8c4d6',
        intensity: 1.6,
        position: [30, 50, 30],
        shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 70 },
      },
      rim: { color: '#b87a3a', intensity: 1.0, position: [-40, 20, -36] },
      fill: { color: '#2a3546', intensity: 0.65, position: [150, 18, 36] },
      spots: [
        { color: '#ffb877', intensity: 170, position: [25, 10, 8], target: [25, 0, 4], angle: 0.5, penumbra: 0.7, distance: 22, decay: 1.6 },
        { color: '#ffb877', intensity: 170, position: [60, 10, -8], target: [60, 0, -4], angle: 0.5, penumbra: 0.7, distance: 22, decay: 1.6 },
        { color: '#ffb877', intensity: 170, position: [95, 10, 8], target: [95, 0, 4], angle: 0.5, penumbra: 0.7, distance: 22, decay: 1.6 },
      ],
    },
    ibl: { intensity: 0.45 },
    postPreset: 'civico',
  },
  // Spawn at the west mouth of the avenue (boca de calle), facing east.
  spawn: { position: [4, 4], yaw: 0 },
  stationIds: ['st-n5-01', 'st-n5-02'],
  // PUZ-05-A (rotate 3 reflectors, free order) mounted in E13 part 4, PUZ-05-B
  // (absorb 2 turret motors at the safe sweep moment) in part 5 and PUZ-05-C
  // (aerial tram cycle sync + rear disembark) in part 6.
  puzzleIds: ['PUZ-05-A', 'PUZ-05-B', 'PUZ-05-C'],
};

// ---------------------------------------------------------------------------
// LEVEL 6 — El Teatro Colón Mecánico (cota +95 m) · SPEC 09 N6
// CÍVICO-stratum INTERIOR: the colossal mechanical auditorium. E14 (issue
// #15): playable in graybox — the resonance-chain mechanic (PUZ-06-A chain
// with 20 s echoes + conduits as Vision order hints), the desynced mobile
// boxes up to the rotating stage (PUZ-06-B, angular carry) and the dual-band
// double gate (PUZ-06-C, slot-3 skill check) closing toward the
// Kavanagh-Moloch air bridge. Gentle garrison (Vigía ×2 + Torreta ×1) and
// Válvula #6 as the level exit.
// ---------------------------------------------------------------------------

export const LEVEL_06: LevelDefinition = {
  id: 'level-06',
  name: t('level-06.name'),
  cota: t('level-06.sign.cota'),
  clockHour: 6,
  // SPEC 09 §N6's "Estrato Cívico" IS the manifest stratum (canonical ids,
  // SPEC 12 §3 / D-16 — renamed from the provisional `colosal` in E18).
  stratum: 'civico',
  // Issue #172: the fullest arrangement — the auditorium's own tango (the
  // chainOpen triad resolves inside this harmony).
  music: 'theater',
  ambience: {
    // Cívico INTERIOR (the auditorium): a touch thicker than the N5 avenue
    // fog (sealed hall), warm brass/gold accent base — the acoustic machinery
    // reads through the fog as glowing rims on the resonators and conduits.
    // Issue #221: lightened one step (same family as N5).
    fog: { color: '#332d44', density: 0.016 },
    accents: [
      { color: '#e8a94f', intensity: 22, distance: 30, decay: 2, position: [-12, 8, -10] },
      { color: '#e8a94f', intensity: 22, distance: 30, decay: 2, position: [0, 9, 10] },
      { color: '#e8a94f', intensity: 20, distance: 30, decay: 2, position: [24, 8, 0] },
      { color: '#45C8D8', intensity: 16, distance: 24, decay: 2, position: [-26, 5, -3] },
    ],
    // Interior light rig: one warm shadowed key over the auditorium core,
    // cold rim from the west exit alcove, warm spot pools per puzzle area.
    // Issue #221: ambient/fill lifted.
    lighting: {
      ambient: { color: '#322c40', intensity: 0.75 },
      hemisphere: { sky: '#4c4460', ground: '#12101a', intensity: 0.5 },
      key: {
        color: '#ffd9a0',
        intensity: 1.9,
        position: [4, 32, 8],
        shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 55 },
      },
      rim: { color: '#4a6a96', intensity: 1.2, position: [-40, 16, -20] },
      fill: { color: '#3a3050', intensity: 0.7, position: [44, 14, 24] },
      spots: [
        { color: '#ffc98f', intensity: 190, position: [-2, 10, -10], target: [-2, 1.6, -10], angle: 0.5, penumbra: 0.7, distance: 22, decay: 1.6 },
        { color: '#ffc98f', intensity: 200, position: [0, 11, 8], target: [0, 0.6, 8], angle: 0.55, penumbra: 0.6, distance: 24, decay: 1.6 },
        { color: '#ffb877', intensity: 170, position: [24, 9, 0], target: [24, 0, 0], angle: 0.5, penumbra: 0.7, distance: 22, decay: 1.6 },
      ],
    },
    ibl: { intensity: 0.45 },
    postPreset: 'civico',
  },
  // Spawn at the hall's west-south corner (the entry foyer), facing east into
  // the auditorium.
  spawn: { position: [-22, 10], yaw: Math.PI / 2 },
  stationIds: ['st-n6-01', 'st-n6-02'],
  // E14/#15: PUZ-06-A (resonance chain), PUZ-06-B (mobile boxes → rotating
  // stage) and PUZ-06-C (dual-band double gate — the level's exit latch).
  puzzleIds: ['PUZ-06-A', 'PUZ-06-B', 'PUZ-06-C'],
};

// ---------------------------------------------------------------------------
// LEVEL 7 — La Torre Barolo-Rotwang (cota +140 → +240 m) · SPEC 09 N7
// Celeste-stratum VERTICAL ascent (E15, issue #16): altered gravity (0.3×
// zones + an inverted stretch shipped as the documented strong-low fallback),
// the Spark Swarm emergent threat (RF-064), Varga's non-combat lab with the
// 3-step emitter disconnection, and Válvula #7 as the level exit. Level-08
// (N8 Babel) follows as the campaign finale.
// ---------------------------------------------------------------------------

export const LEVEL_07: LevelDefinition = {
  id: 'level-07',
  name: t('level-07.name'),
  cota: t('level-07.sign.cota'),
  // The storm sky of the Celeste stratum: the cycle's last stretch.
  clockHour: 8,
  // SPEC 09 §N7's "Estrato Celeste" IS the manifest stratum (canonical ids,
  // SPEC 12 §3 / D-16 — renamed from the provisional `altisferico` in E18).
  stratum: 'celeste',
  ambience: {
    // Vertigo interior (the tower shell): dense exp fog so the 100 m void
    // below fades out from any walkway (the part-5 measured value), tinted
    // toward the GDD §2 storm sky; golden accents on the machinery with a
    // teal counterpoint; dedicated `celeste` post preset (issue #127).
    // Relit per GDD §2 Celeste palette (issue #137, decision B): golden and
    // blinding white light over the stratum, storm-gray sky at the horizon.
    fog: { color: '#2b2f3a', density: 0.014 },
    accents: [
      { color: '#3fb8af', intensity: 18, distance: 30, decay: 2, position: [7, 12, 0] },
      { color: '#3fb8af', intensity: 18, distance: 30, decay: 2, position: [52, 28, 0] },
      { color: '#ffd27a', intensity: 24, distance: 30, decay: 2, position: [24, 36, 0] },
      { color: '#ffd27a', intensity: 22, distance: 26, decay: 2, position: [-40, 8, 0] },
    ],
    // One blinding warm-white shadowed key over the whole tower span
    // (course x −94..67), cold storm rim from the horizon below, warm spot
    // pools per puzzle area. Issue #221: ambient/fill lifted.
    lighting: {
      ambient: { color: '#463d2e', intensity: 0.75 },
      hemisphere: { sky: '#9a8a68', ground: '#181420', intensity: 0.6 },
      key: {
        color: '#ffe9c0',
        intensity: 2.6,
        position: [-10, 60, 10],
        shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 120 },
      },
      rim: { color: '#4a5a80', intensity: 1.2, position: [40, -10, -30] },
      fill: { color: '#4a4034', intensity: 0.7, position: [-60, 30, 30] },
      spots: [
        { color: '#ffe1a8', intensity: 180, position: [-63, 9, 0], target: [-63, 1, 0], angle: 0.5, penumbra: 0.7, distance: 20, decay: 1.6 },
        { color: '#ffe1a8', intensity: 180, position: [24.5, 20, 0], target: [24.5, 15.9, 0], angle: 0.5, penumbra: 0.7, distance: 20, decay: 1.6 },
        { color: '#ffc98f', intensity: 190, position: [40, 37, 0], target: [40, 31.8, 0], angle: 0.5, penumbra: 0.7, distance: 20, decay: 1.6 },
        { color: '#ffc98f', intensity: 190, position: [24, 37, 0], target: [24, 31.8, 0], angle: 0.5, penumbra: 0.7, distance: 22, decay: 1.6 },
      ],
    },
    ibl: { intensity: 0.4 },
    postPreset: 'celeste',
  },
  // Spawn at the gravity-course entry pedestal, facing +X (down-course).
  spawn: { position: [-86, 0], yaw: -Math.PI / 2 },
  stationIds: ['st-n7-01', 'st-n7-02'],
  // E15/#16: PUZ-07-A (0.3× vertical jumps), PUZ-07-B (inverted walkway,
  // strong-low fallback), PUZ-07-C (swarm coil corridor) and PUZ-07-D
  // (Varga's lab 3-step disconnection — the level's exit latch).
  puzzleIds: ['PUZ-07-A', 'PUZ-07-B', 'PUZ-07-C', 'PUZ-07-D'],
};

// ---------------------------------------------------------------------------
// LEVEL 8 — La Arena del Corazón (cota +350 m) · SPEC 08 §1 / SPEC 09 N8
// CELESTE-stratum BOSS ARENA (E16, issue #17): the cloud-top platform
// under Babel's dome — the central armillary MOLOCH core (Ø12, suspended)
// ringed by 4 concentric rotating ring-walkways. The boss fight is driven by
// the bossStore state machine and the composed BossMoloch asset — no puzzle
// content, so `puzzleIds` stays empty.
// ---------------------------------------------------------------------------

export const LEVEL_08: LevelDefinition = {
  id: 'level-08',
  name: t('level-08.name'),
  cota: t('level-08.sign.cota'),
  // Cycle end under Babel: the last hora before the Mediador recalibrates.
  clockHour: 9,
  // SPEC 08 is the dome top above N7; celeste stays its stratum family.
  stratum: 'celeste',
  ambience: {
    // Storm-top arena (SPEC 08 §1): platform suspended over the cloud sea
    // under electric storm — thin storm-gray fog so the ring silhouettes
    // read, one blinding white-gold key, warm bronze accents from the boss's
    // emissive core.
    // Relit per GDD §2 Celeste palette (issue #137, decision B): golden and
    // blinding white light, storm sky on the horizon ring.
    fog: { color: '#3d4456', density: 0.008 },
    accents: [
      { color: '#ffcf8a', intensity: 26, distance: 40, decay: 2, position: [0, 12, 0] },
      { color: '#4a5a80', intensity: 18, distance: 50, decay: 2, position: [-24, 6, -24] },
      { color: '#4a5a80', intensity: 18, distance: 50, decay: 2, position: [24, 6, 24] },
    ],
    lighting: {
      // Issue #221: ambient/fill lifted (shared readability baseline).
      ambient: { color: '#4a443a', intensity: 0.75 },
      hemisphere: { sky: '#8f8468', ground: '#1a1e28', intensity: 0.6 },
      key: {
        color: '#fff2d4',
        intensity: 2.8,
        position: [20, 60, 20],
        shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 90 },
      },
      rim: { color: '#5a6a92', intensity: 1.3, position: [-40, 20, -40] },
      fill: { color: '#4a4436', intensity: 0.7, position: [40, 12, 40] },
      spots: [
        { color: '#ffc98f', intensity: 200, position: [0, 16, 0], target: [0, 4, 0], angle: 0.5, penumbra: 0.6, distance: 40, decay: 1.6 },
        { color: '#ffb877', intensity: 160, position: [0, 10, 28], target: [0, 0.6, 28], angle: 0.5, penumbra: 0.7, distance: 24, decay: 1.6 },
      ],
    },
    ibl: { intensity: 0.4 },
    postPreset: 'celeste',
  },
  // Spawn on the south entry platform (the radial bridge runs north into the
  // rings), facing the suspended core.
  spawn: { position: [0, 34], yaw: 0 },
  stationIds: ['st-n8-01', 'st-n8-02'],
  // The boss fight has no puzzle content — `puzzleIds` stays empty by design.
  puzzleIds: [],
};

/** Campaña en orden (SPEC 02 §2.5). Append future levels following the shape. */
export const LEVELS: readonly LevelDefinition[] = [LEVEL_01, LEVEL_02, LEVEL_03, LEVEL_04, LEVEL_05, LEVEL_06, LEVEL_07, LEVEL_08];

/** Look up a level by id (throws on unknown id — config is compile-checked). */
export function getLevelConfig(id: string): LevelDefinition {
  const level = LEVELS.find((entry) => entry.id === id);
  if (!level) throw new Error(`[levels.config] unknown level id: ${id}`);
  return level;
}

/**
 * Next level in campaign order after `id` (SPEC 02 §2.5), or `null` when `id`
 * is the last level (end-of-demo / end-of-campaign). Unknown ids also yield
 * `null` — callers treat that as "no advance".
 */
export function getNextLevelId(id: string): string | null {
  const index = LEVELS.findIndex((entry) => entry.id === id);
  if (index === -1 || index + 1 >= LEVELS.length) return null;
  return LEVELS[index + 1].id;
}

/**
 * Campaign boot level (E07e part 3): the saved level when the E05 save
 * carries a valid one (SPEC 02 §4 `levelId`), otherwise the first level of
 * the manifest (new game). Unknown / stale saved ids fall back cleanly —
 * a save written against a removed level must never brick the boot.
 */
export function resolveBootLevelId(savedLevelId: string | null | undefined): string {
  if (savedLevelId && LEVELS.some((entry) => entry.id === savedLevelId)) {
    return savedLevelId;
  }
  return LEVELS[0].id;
}
