import { t } from '@/core/i18n';
import type { Vec3 } from './game.config';

/**
 * Configuración de niveles (SPEC 02 §2.5 / SPEC 09). PURE data — no Three.js,
 * no React. `scene/levels/` consumes it declaratively; rules live in core.
 *
 * Structure: the ordered campaign list currently holds ONLY level-01 (E07
 * part 1). level-02+ append to `LEVELS` following the same shape — the
 * framework (`scene/levels/levelFramework.tsx`) needs no changes.
 */

/** Estratos verticales de Furiapolis (GDD §6): id tentativo estable. */
export type StratumId = 'abisal' | 'portuario' | 'colosal' | 'altisferico';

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
  /** Post-processing preset reference (see PostFX presets, E04 / E08). */
  postPreset: string;
}

/** Puzles del nivel (SPEC 09: ids `PUZ-NN-X`, usados en guardado). */
export type PuzzleId = 'PUZ-01-A' | 'PUZ-01-B' | 'PUZ-01-C' | 'PUZ-01-D';

/** Un nivel de la campaña: orden + ambiente + ids declarativos. */
export interface LevelDefinition {
  /** Stable id used by save/checkpoint (`levelId`). */
  id: string;
  /** Player-facing name (resolved from the i18n catalog, RF-109). */
  name: string;
  /** Depth plate, e.g. −60 m (diegetic sign at spawn). */
  cota: string;
  stratum: StratumId;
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
  stratum: 'abisal',
  ambience: {
    fog: { color: '#c2571e', density: 0.055 },
    accents: [
      { color: '#ff8a3d', intensity: 24, distance: 26, decay: 2, position: [-30, 4, 0] },
      { color: '#ffb15e', intensity: 24, distance: 26, decay: 2, position: [8, 4, 0] },
      { color: '#e8a94f', intensity: 18, distance: 26, decay: 2, position: [50, 5, 0] },
    ],
    // E08 part 1 (issue #9): per-stratum light rig moved from the global
    // scaffold into the manifest. Abisal (SPEC 09 N1): dense orange fog,
    // HARD shadows (one shadowed key), warm sodium key vs. cold rim.
    lighting: {
      ambient: { color: '#3a2318', intensity: 0.5 },
      hemisphere: { sky: '#9a5c38', ground: '#180d08', intensity: 0.4 },
      key: {
        color: '#ffcf9a',
        intensity: 2.4,
        position: [8, 30, 14],
        shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 62 },
      },
      rim: { color: '#4a6a96', intensity: 1.3, position: [-32, 16, -28] },
      fill: { color: '#5c3624', intensity: 0.5, position: [-20, 10, 26] },
      // Cheap volumetric pools (shadow-free spots read through the fog).
      spots: [
        { color: '#ffb877', intensity: 180, position: [7.5, 8.2, 0], target: [7.5, 0, 0], angle: 0.5, penumbra: 0.7, distance: 20, decay: 1.6 },
        { color: '#ffb877', intensity: 160, position: [30, 7.5, 0], target: [30, 0, 0], angle: 0.45, penumbra: 0.7, distance: 18, decay: 1.6 },
        { color: '#ffc98f', intensity: 180, position: [52, 8.5, 0], target: [52, 0, 0], angle: 0.5, penumbra: 0.6, distance: 20, decay: 1.6 },
      ],
    },
    postPreset: 'abisal',
  },
  spawn: { position: [-34, 0], yaw: 0 },
  stationIds: ['st-n1-01', 'st-n1-02'],
  puzzleIds: ['PUZ-01-A', 'PUZ-01-B', 'PUZ-01-C', 'PUZ-01-D'],
};

/** Campaña en orden (SPEC 02 §2.5). Only level-01 exists; append level-02+. */
export const LEVELS: readonly LevelDefinition[] = [LEVEL_01];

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
