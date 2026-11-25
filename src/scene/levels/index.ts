import type { ComponentType } from 'react';
import { preloadAssets } from '@/assets-pipeline';
import type { ModelAssetId } from '@/assets-pipeline/registry';
import { LEVEL_01_KIT } from './level-01/level-01.data';
import { Level01 } from './level-01/Level01';
import { LEVEL_02_KIT } from './level-02/level-02.data';
import { Level02 } from './level-02/Level02';
import { LEVEL_03_KIT } from './level-03/level-03.data';
import { Level03 } from './level-03/Level03';
import { LEVEL_04_KIT } from './level-04/level-04.data';
import { Level04 } from './level-04/Level04';
import { LEVEL_05_KIT } from './level-05/level-05.data';
import { Level05 } from './level-05/Level05';
import { LEVEL_06_KIT } from './level-06/level-06.data';
import { Level06 } from './level-06/Level06';
import { Level07 } from './level-07/Level07';
import { Level08 } from './level-08/Level08';
// E15 part 6: level-07 mounts no kit array (the tower is Blender modules +
// graybox slabs composed inside its own components), so LEVEL_07_KIT stays
// an empty list — the mechanism assets below carry the preload set.
const LEVEL_07_KIT: Array<{ asset: ModelAssetId }> = [];

// E16 part 1: level-08 mounts no kit array (the arena is graybox geometry
// composed in its own components), so LEVEL_08_KIT stays an empty list —
// the boss assets below carry the preload set.
const LEVEL_08_KIT: Array<{ asset: ModelAssetId }> = [];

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
  'level-03': Level03,
  'level-04': Level04,
  'level-05': Level05,
  'level-06': Level06,
  'level-07': Level07,
  'level-08': Level08,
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

/** Per-level asset id sets, keyed by manifest level id. Total vs `LEVELS`. */
const LEVEL_ASSET_IDS: Readonly<Record<string, readonly ModelAssetId[]>> = {
  'level-01': levelAssetIds(LEVEL_01_KIT, [...LEVEL_01_MECHANISM_ASSETS]),
  'level-02': levelAssetIds(LEVEL_02_KIT, [...LEVEL_02_MECHANISM_ASSETS]),
  'level-03': levelAssetIds(LEVEL_03_KIT, [...LEVEL_03_MECHANISM_ASSETS]),
  'level-04': levelAssetIds(LEVEL_04_KIT, [...LEVEL_04_MECHANISM_ASSETS]),
  'level-05': levelAssetIds(LEVEL_05_KIT, [...LEVEL_05_MECHANISM_ASSETS]),
  'level-06': levelAssetIds(LEVEL_06_KIT, [...LEVEL_06_MECHANISM_ASSETS]),
  'level-07': levelAssetIds(LEVEL_07_KIT, [...LEVEL_07_MECHANISM_ASSETS]),
  'level-08': levelAssetIds(LEVEL_08_KIT, [...LEVEL_08_MECHANISM_ASSETS]),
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
