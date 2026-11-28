import { lazy } from 'react';
import type { ComponentType, LazyExoticComponent } from 'react';
import { preloadAssets } from '@/assets-pipeline';
import type { ModelAssetId } from '@/assets-pipeline/registry';
import { LEVELS, getNextLevelId } from '@/core/config';

// Issue #21 part 2 (RF-084): every level module is a DYNAMIC import, so each
// level (component + its data) lands in its own build chunk instead of the
// main bundle. `LEVEL_COMPONENTS` exposes React.lazy wrappers around the
// cached loaders below; ALL level entries (boot, `?level=` fixture, save
// restore, post-credits restart) go through the same async loader via
// `CampaignScene`, so the chunk boundary holds for every boot path.

/** Minimal shape of a kit placement for set computation (see LevelKit). */
interface AssetBearer {
  asset: ModelAssetId;
}

/** What a per-level chunk yields: the scene component + its kit placements. */
interface LevelModule {
  component: ComponentType;
  kit: readonly AssetBearer[];
}

type LevelModuleLoader = () => Promise<LevelModule>;

// E15 part 6 / E16 part 1: levels 07/08 mount no kit array (tower/arena are
// Blender modules + graybox composed inside their own components), so their
// kits stay empty lists — the mechanism assets below carry the preload set.
const EMPTY_KIT: readonly AssetBearer[] = [];

const LEVEL_LOADERS: Readonly<Record<string, LevelModuleLoader>> = {
  'level-01': async () => {
    const [{ Level01 }, { LEVEL_01_KIT }] = await Promise.all([
      import('./level-01/Level01'),
      import('./level-01/level-01.data'),
    ]);
    return { component: Level01, kit: LEVEL_01_KIT };
  },
  'level-02': async () => {
    const [{ Level02 }, { LEVEL_02_KIT }] = await Promise.all([
      import('./level-02/Level02'),
      import('./level-02/level-02.data'),
    ]);
    return { component: Level02, kit: LEVEL_02_KIT };
  },
  'level-03': async () => {
    const [{ Level03 }, { LEVEL_03_KIT }] = await Promise.all([
      import('./level-03/Level03'),
      import('./level-03/level-03.data'),
    ]);
    return { component: Level03, kit: LEVEL_03_KIT };
  },
  'level-04': async () => {
    const [{ Level04 }, { LEVEL_04_KIT }] = await Promise.all([
      import('./level-04/Level04'),
      import('./level-04/level-04.data'),
    ]);
    return { component: Level04, kit: LEVEL_04_KIT };
  },
  'level-05': async () => {
    const [{ Level05 }, { LEVEL_05_KIT }] = await Promise.all([
      import('./level-05/Level05'),
      import('./level-05/level-05.data'),
    ]);
    return { component: Level05, kit: LEVEL_05_KIT };
  },
  'level-06': async () => {
    const [{ Level06 }, { LEVEL_06_KIT }] = await Promise.all([
      import('./level-06/Level06'),
      import('./level-06/level-06.data'),
    ]);
    return { component: Level06, kit: LEVEL_06_KIT };
  },
  'level-07': async () => {
    const { Level07 } = await import('./level-07/Level07');
    return { component: Level07, kit: EMPTY_KIT };
  },
  'level-08': async () => {
    const { Level08 } = await import('./level-08/Level08');
    return { component: Level08, kit: EMPTY_KIT };
  },
};

/** Cached per-level module loaders: one `import()` per level, ever. */
const moduleCache = new Map<string, Promise<LevelModule>>();

/**
 * Load (and memoize) a level module. Unknown ids fall back to the first
 * level (config error, fail-safe — same convention as `LEVEL_COMPONENTS`).
 */
export function loadLevelModule(levelId: string): Promise<LevelModule> {
  const id = LEVEL_LOADERS[levelId] ? levelId : 'level-01';
  let promise = moduleCache.get(id);
  if (!promise) {
    promise = LEVEL_LOADERS[id]();
    moduleCache.set(id, promise);
  }
  return promise;
}

/**
 * Campaign level registry (E07e part 3, SPEC 02 §2.5): maps manifest level
 * ids to their LAZY scene entry components (issue #21 part 2). The campaign
 * scene consumes it via `CampaignScene`; a new level appends both a `LEVELS`
 * entry in `core/config/levels.config.ts` and a loader above — nothing else
 * changes.
 *
 * Registry is total against `LEVELS`: a manifest id without an entry falls
 * back to the first level at the consumption site (config error, fail-safe).
 */
export const LEVEL_COMPONENTS: Readonly<Record<string, LazyExoticComponent<ComponentType>>> = Object.fromEntries(
  Object.keys(LEVEL_LOADERS).map((id) => [
    id,
    lazy(() => loadLevelModule(id).then((mod) => ({ default: mod.component }))),
  ]),
) as Readonly<Record<string, LazyExoticComponent<ComponentType>>>;

// ---------------------------------------------------------------------------
// Per-level preloading (E07e part 4, issue #40 — RF-084)
// ---------------------------------------------------------------------------

/**
 * Assets the PLAYER mounts in every level (the playable body + tool): they
 * are part of every level's set regardless of what the level data places.
 */
const PLAYER_ASSET_IDS = ['char.juan', 'tool.diapason'] as const satisfies readonly ModelAssetId[];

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

/** E10 parts 1+7: N2 mounts the checkpoint altar plus the puzzle-component
    props (piston decks ride inside the PUZ-02-A carriers; the master valve
    body dresses PUZ-02-C). `prop.n2.boiler`/`prop.n2.turbine` come via the
    kit array; `game.lift-platform` has no N2 consumer yet (not preloaded). */
const LEVEL_02_MECHANISM_ASSETS = [
  'game.calibration-station',
  'prop.n2.piston',
  'prop.n2.master-valve',
] as const;

/** E11 part 2: N3 mounts the checkpoint altar + the node housings; the
    gondola deck is procedural (KinematicCarrier graybox, no prop asset). */
const LEVEL_03_MECHANISM_ASSETS = [
  'game.calibration-station',
  'game.node-turbine',
  'game.node-coil',
] as const;

/** E12 part 2 + props task: N4 mounts the checkpoint altar, the PUZ-04-A
    sealed-chamber VISUAL (collision stays on the puzzle's CuboidColliders)
    and the PUZ-04-B valve-station panels (mounted in ValveCrossing).
    `prop.n4.iron-tank` comes via the kit array. */
const LEVEL_04_MECHANISM_ASSETS = [
  'game.calibration-station',
  'prop.n4.pressure-chamber',
  'prop.n4.hydraulic-panel',
] as const;

/** E13 part 3 + assets task: N5 mounts the checkpoint altar, the PROP-N5-01
    searchlight visuals (mounted by every ShadowCaster) and the PROP-N5-04
    tram station (kit placement at the avenue's east end). The PROP-N5-03
    tram joins with PUZ-05-C (mounted inside its KinematicCarrier). */
const LEVEL_05_MECHANISM_ASSETS = [
  'game.calibration-station',
  'prop.n5.searchlight',
  'prop.n5.tram-station',
] as const;

/** E14 part 5: N6 mounts the checkpoint altar, the Balance Valve console,
    the PUZ-06-A resonator housings (inside the Resonator entities), the
    PUZ-06-B palco props (inside the box carriers) and the stage-rig gear
    train (mounted by Stage06). */
const LEVEL_06_MECHANISM_ASSETS = [
  'game.calibration-station',
  'game.balance-valve',
  'prop.n6.resonator',
  'prop.n6.box-seat',
  'prop.n6.stage-rig',
] as const;

/** E15 part 6: N7 mounts the checkpoint altar + the Balance Valve console,
    the vertigo-spine modules (stair/walkway/coil/emitter — BlenderAsset in
    TowerSpine07/VargaLab07), the lightning rods and the lab's NPC + swarm
    bodies. `enemy.watcher` is included even though the setback Watchers
    only mount AFTER their PUZ-07-D relay step: a cache miss there suspends
    inside the App-level Suspense boundary, which tears down and remounts
    the WHOLE level subtree (VargaLab07 state reset, story conductor reset —
    Varga's paso1 beat lost). Issue #16 integration pass. */
const LEVEL_07_MECHANISM_ASSETS = [
  'game.calibration-station',
  'game.balance-valve',
  'prop.n7.spiral-stairs',
  'prop.n7.glass-walkway',
  'prop.n7.tesla-coil',
  'prop.n7.pulse-emitter',
  'prop.n8.lightning-rod',
  'char.varga',
  'enemy.spark-swarm',
  'enemy.watcher',
] as const;

/** E16 part 1: N8 mounts the checkpoint altar + the 5 BOSS MOLOCH assets
    (core + 4 ring-walkways, composed inside the BossMoloch entity). */
const LEVEL_08_MECHANISM_ASSETS = [
  'game.calibration-station',
  'boss.moloch.core',
  'boss.moloch.ring-a',
  'boss.moloch.ring-b',
  'boss.moloch.ring-c',
  'boss.moloch.ring-d',
] as const;

/** Per-level mechanism asset ids, keyed by manifest level id. Total vs `LEVELS`. */
const LEVEL_MECHANISM_ASSETS: Readonly<Record<string, readonly ModelAssetId[]>> = {
  'level-01': LEVEL_01_MECHANISM_ASSETS,
  'level-02': LEVEL_02_MECHANISM_ASSETS,
  'level-03': LEVEL_03_MECHANISM_ASSETS,
  'level-04': LEVEL_04_MECHANISM_ASSETS,
  'level-05': LEVEL_05_MECHANISM_ASSETS,
  'level-06': LEVEL_06_MECHANISM_ASSETS,
  'level-07': LEVEL_07_MECHANISM_ASSETS,
  'level-08': LEVEL_08_MECHANISM_ASSETS,
};

/**
 * Kick off the download of ONLY the given level's assets. Resolves the level
 * chunk first (cached loader), so the kit placements come from the level's
 * own dynamic chunk. The fetches land in DefaultLoadingManager, so
 * `useProgress` (LoadingScreen) reports real progress and gates the "Entrar"
 * button on actual completion. Unknown ids are a no-op (fail-safe, same
 * convention as `LEVEL_COMPONENTS`).
 */
export async function preloadLevelAssets(levelId: string): Promise<void> {
  const [mod, mechanisms] = await Promise.all([
    loadLevelModule(levelId),
    Promise.resolve(LEVEL_MECHANISM_ASSETS[levelId] ?? []),
  ]);
  preloadAssets(levelAssetIds(mod.kit, [...mechanisms]));
}

// ---------------------------------------------------------------------------
// Next-level preload (RF-084, issue #21 part 2): kick off the NEXT level's
// chunk + assets while the player is still in the current level, so the
// transition's LoadingScreen resolves from cache with no hitch.
// ---------------------------------------------------------------------------

/** Next levels already warm-started (module chunk + asset downloads). */
const preloadedNext = new Set<string>();

/**
 * Fire-and-forget warm start of the level AFTER `levelId`: dynamic-import
 * its chunk and start its asset downloads. Idempotent — only the first call
 * per level does any work (import cache dedupes regardless). No-op on the
 * last level (end of campaign) and on unknown ids.
 */
export function preloadNextLevel(levelId: string): void {
  const next = getNextLevelId(levelId);
  if (!next || preloadedNext.has(next)) return;
  preloadedNext.add(next);
  void loadLevelModule(next).catch(() => undefined);
  void preloadLevelAssets(next).catch(() => undefined);
}

/**
 * Whether `stationId` is the PENULTIMATE Calibration Station of `levelId`
 * (the RF-084 preload trigger: by the time the player reaches the last
 * station / level exit, the next level is already warm). Pure — exported
 * for tests. Unknown level ids / null stations (boot seed) are false.
 */
export function isPenultimateCheckpoint(levelId: string, stationId: string | null): boolean {
  const stations = LEVELS.find((entry) => entry.id === levelId)?.stationIds ?? [];
  if (!stationId || stations.length < 2) return false;
  return stationId === stations[stations.length - 2];
}
