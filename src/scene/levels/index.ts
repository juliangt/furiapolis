import type { ComponentType } from 'react';
import { preloadAssets } from '@/assets-pipeline';
import type { ModelAssetId } from '@/assets-pipeline/registry';
import { LEVEL_01_KIT } from './level-01/level-01.data';
import { Level01 } from './level-01/Level01';
import { LEVEL_02_KIT } from './level-02/level-02.data';
import { Level02 } from './level-02/Level02';

/**
 * Campaign level registry (E07e part 3, SPEC 02 §2.5): maps manifest level
 * ids to their scene entry components. The campaign scene consumes it via
 * `CampaignScene`; a new level appends both a `LEVELS` entry in
 * `core/config/levels.config.ts` and a line here — nothing else changes.
 *
 * Registry is total against `LEVELS`: a manifest id without an entry falls
 * back to the first level at the consumption site (config error, fail-safe).
 */
export const LEVEL_COMPONENTS: Readonly<Record<string, ComponentType>> = {
  'level-01': Level01,
  'level-02': Level02,
};

// ---------------------------------------------------------------------------
// Per-level preloading (E07e part 4, issue #40 — RF-084)
// ---------------------------------------------------------------------------

/**
 * Assets the PLAYER mounts in every level (the playable body + tool): they
 * are part of every level's set regardless of what the level data places.
 */
const PLAYER_ASSET_IDS = ['char.kael', 'tool.diapason'] as const satisfies readonly ModelAssetId[];

/** Minimal shape of a kit placement for set computation (see LevelKit). */
interface AssetBearer {
  asset: ModelAssetId;
}

/**
 * Deduplicated asset id set for one level: every distinct kit piece the
 * level data places + the player assets + any mechanism props the puzzle
 * components mount directly (E08 part 1: the wagon and the funicular live in
 * `WagonPuzzle` / `FunicularPuzzle`, not in the kit array). Pure — exported
 * for tests.
 */
export function levelAssetIds(
  kit: readonly AssetBearer[],
  mechanismAssets: readonly ModelAssetId[] = [],
): ModelAssetId[] {
  const ids = new Set<ModelAssetId>(PLAYER_ASSET_IDS);
  for (const piece of kit) ids.add(piece.asset);
  for (const id of mechanismAssets) ids.add(id);
  return [...ids];
}

/** Puzzle-component/entity props per level (E08 parts 1 + 3), included in
    the preload set: puzzle-mounted props (wagon, funicular), the checkpoint
    altar (CalibrationStation) and the FrequencyNode housings + gate mesh. */
const LEVEL_01_MECHANISM_ASSETS = [
  'prop.n1.wagon',
  'prop.n1.funicular',
  'game.calibration-station',
  'game.node-turbine',
  'game.node-coil',
  'game.floodgate',
  'game.balance-valve', // E08 part 4: BalanceValve console (entity-mounted)
] as const;

/** E10 part 1: N2 places no puzzle mechanisms yet — only the stations. */
const LEVEL_02_MECHANISM_ASSETS = ['game.calibration-station'] as const;

/** Per-level asset id sets, keyed by manifest level id. Total vs `LEVELS`. */
const LEVEL_ASSET_IDS: Readonly<Record<string, readonly ModelAssetId[]>> = {
  'level-01': levelAssetIds(LEVEL_01_KIT, [...LEVEL_01_MECHANISM_ASSETS]),
  'level-02': levelAssetIds(LEVEL_02_KIT, [...LEVEL_02_MECHANISM_ASSETS]),
};

/**
 * Kick off the download of ONLY the given level's assets. The fetches land
 * in DefaultLoadingManager, so `useProgress` (LoadingScreen) reports real
 * progress and gates the "Entrar" button on actual completion. Unknown ids
 * are a no-op (fail-safe, same convention as `LEVEL_COMPONENTS`).
 */
export function preloadLevelAssets(levelId: string): void {
  preloadAssets(LEVEL_ASSET_IDS[levelId] ?? []);
}
