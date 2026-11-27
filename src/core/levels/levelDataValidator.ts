/**
 * Level data validator (RF-139, SPEC 13 §12).
 *
 * PURE data validation — zero three.js / React / Rapier imports and no
 * upward imports (dependency invariant: `core/` never imports `scene/` or
 * `assets-pipeline/`). The registry context (asset ids, collider presets)
 * and the band table are passed in by the caller, so the Vitest gate can
 * wire the real level data + real registry without dragging scene render
 * code into the tests.
 *
 * Checks (SPEC 13 §12 + as-built sanity of E07c):
 *  1. Unique ids (nodes, stations, volumes, carriers, puzzles); every
 *     manifest puzzle has driving receivers.
 *  2. At least 2 Calibration Stations (SPEC 05 §2), matching the manifest.
 *  3. Every receiver is consumed by a mechanism; every emitter's Hz falls
 *     inside one of its declared bands (band table from SPEC 03 §1.1).
 *  4. Every kit piece references a registered asset; a solid piece must have
 *     a collider preset (registry or per-placement override); decorative
 *     `none` presets are only allowed for the whitelisted ids of SPEC 13
 *     §2.1; every walkable area (spawn, stations) sits over a slab.
 *  5. Pit kill volumes are level-specific; the validator enforces a GLOBAL
 *     catcher whose XZ AABB contains every floor slab's footprint, plus
 *     finite/positive sizes everywhere.
 *  6. Declared design gaps within the §10 limits: crossable ≤ 3.5 m,
 *     deliberately unjumpable ≥ 5.0 m (no ambiguous in-between).
 *  7. Sign texts are non-empty AND resolvable i18n catalog keys (RF-109,
 *     SPEC 11 §6): level data never carries written player text — only
 *     `core/i18n` catalog keys, resolved at render.
 *
 * Plus structural sanity: no NaN/Infinity anywhere, positive volume sizes,
 * valid hazard cycles (period > 0, 0 < onDuration ≤ period), valid carrier
 * configs (origin ≠ target on the travel axis, positive cruise/accel/dwell,
 * non-zero orbit speed, positive deck size).
 */

import type { Band, TurretDef, Vec3 } from '@/core/config';
import { WATCHER_FSM_CONFIG } from '@/core/config';
import { isTranslationKey } from '@/core/i18n';

// ---------------------------------------------------------------------------
// Input types (structural — level data files conform without importing this)
// ---------------------------------------------------------------------------

/** Hazard cycle declared in level data (mirrors `HazardCycleConfig`). */
export interface CycleData {
  periodS: number;
  onDurationS?: number;
  phaseS?: number;
}

/** Volume shape declared in level data (mirrors `VolumeShapeProps`). */
export interface VolumeShapeData {
  shape?: 'box' | 'sphere' | 'beam';
  size?: Vec3;
  yawRad?: number;
  radius?: number;
  direction?: Vec3;
  beamLength?: number;
}

/** A damage or trigger volume declared in level data. */
export interface VolumeData extends VolumeShapeData {
  id: string;
  kind?: string;
  position: Vec3;
  cycle?: CycleData;
}

/** Carrier config declared in level data (mirrors `KinematicCarrierProps`). */
export interface CarrierData {
  id: string;
  axis: 'x' | 'y' | 'z' | 'orbit';
  origin: Vec3;
  target: Vec3;
  size: Vec3;
  cruiseSpeed?: number;
  accel?: number;
  dwellS?: number;
  rideBandAbove?: number;
  orbitAngularSpeed?: number;
}

/** Frequency node (emitter/receiver) declared in level data. */
export interface FrequencyNodeData {
  id: string;
  kind: 'emitter' | 'receiver';
  bands: readonly Band[];
  hz?: number;
  /**
   * Receiver: accepts ONLY the special 0 Hz sample (RF-017 / SPEC 03 §1.2 —
   * N3 tractable rail sections). Optional; default false.
   */
  acceptsZeroHz?: boolean;
  /** Node center (optional: entities default to the origin). */
  position?: Vec3;
}

/** Watcher patrol route declared in level data (mirrors `WatcherRouteDef`). */
export interface WatcherRouteData {
  id: string;
  /** Patrol loop waypoints, XZ ground positions (world space). */
  waypoints: ReadonlyArray<readonly [number, number]>;
  /** Ground height for the body mount (optional; entity defaults 0). */
  groundY?: number;
  /** Initial facing yaw (rad; optional; entity defaults toward first leg). */
  initialYaw?: number;
  /** Optional patrol speed override (m/s; finite and > 0 when present). */
  patrolSpeedMps?: number;
}

/**
 * Spark Swarm spawn declared in level/boss data (mirrors the `SparkSwarm`
 * mount contract — issue #130): unique id + world base position (the entity
 * hovers `SPARK_SWARM_CONFIG.hoverHeightM` above it).
 */
export interface SwarmSpawnData {
  id: string;
  position: Vec3;
}

/** Kit piece placement (mirrors `KitPiecePlacement`). */
export interface KitPlacementData {
  asset: string;
  position: Vec3;
  /** Per-placement collider override (`null` = deliberately no collision). */
  collider?: unknown;
}

/** Floor slab (mirrors `LevelFloorSlab`). */
export interface FloorSlabData {
  position: Vec3;
  size: Vec3;
}

/** Kill volume (E02 axis-aligned box). */
export interface KillVolumeData {
  id: string;
  position: Vec3;
  size: Vec3;
}

/** Calibration Station placement. */
export interface StationData {
  id: string;
  levelId: string;
  position: Vec3;
}

/** Declared design gap (SPEC 13 §10 limits), derived by the caller. */
export interface DesignGapData {
  id: string;
  widthM: number;
  /** true = must be jumpable (≤ maxGap); false = deliberately unjumpable. */
  crossable: boolean;
}

/** Full level data as consumed by `validateLevelData`. */
export interface LevelDataInput {
  id: string;
  spawn: Vec3;
  kit: readonly KitPlacementData[];
  floors: readonly FloorSlabData[];
  nodes: readonly FrequencyNodeData[];
  /** Receiver id → mechanism kind (mirrors `LEVEL_01_MECHANISMS`). */
  mechanisms: Record<string, string>;
  /** Puzzles of the level (manifest) with their driving receivers. */
  puzzles: ReadonlyArray<{ id: string; receiverIds: readonly string[] }>;
  stations: readonly StationData[];
  killVolumes: readonly KillVolumeData[];
  damageVolumes: readonly VolumeData[];
  triggerVolumes?: readonly VolumeData[];
  carriers?: readonly CarrierData[];
  /** Watcher patrol routes mounted by this level (E12 part 6: intro N4). */
  watcherRoutes?: readonly WatcherRouteData[];
  /**
   * Live Searchlight Turret mounts (E13 contract, issue #130: N8 access
   * turrets). Sanity: finite numbers, unique ids, a usable sweep arc and a
   * sane downtilt/reach.
   */
  turretMounts?: readonly TurretDef[];
  /** Spark Swarm spawns (issue #130: the boss phase-2 pair). */
  swarmSpawns?: readonly SwarmSpawnData[];
  signs?: ReadonlyArray<{ text: string }>;
  designGaps?: readonly DesignGapData[];
}

/** Test room (sandbox): only the pieces that exist outside a full level. */
export interface TestRoomDataInput {
  id: string;
  killVolumes?: readonly KillVolumeData[];
  damageVolumes?: readonly VolumeData[];
  triggerVolumes?: readonly VolumeData[];
  carriers?: readonly CarrierData[];
  /** Watcher patrol routes (E09 part 6: stealth test rooms / levels). */
  watcherRoutes?: readonly WatcherRouteData[];
}

/** Registry/band context the caller supplies (keeps `core` leaf-level). */
export interface LevelValidatorContext {
  /** Registered model asset ids (`MODEL_ASSETS` keys). */
  assetIds: ReadonlySet<string>;
  /** Asset ids whose registry preset is `kind: 'solid'` (proxy exists). */
  solidColliderIds: ReadonlySet<string>;
  /**
   * Asset ids allowed to ship WITHOUT a proxy (decorative per SPEC 13 §2.1:
   * gears, pipes above 2.2 m, plate-floor, dome, mansard).
   */
  noProxyAllowedIds: ReadonlySet<string>;
  /** Band table (SPEC 03 §1.1) for emitter Hz coherence. */
  bands: ReadonlyArray<{ id: Band; minHz: number; maxHz: number }>;
  /** Manifest station ids for this level (SPEC 05 §2). */
  stationIds: readonly string[];
  /** Manifest puzzle ids for this level (SPEC 09). */
  puzzleIds: readonly string[];
}

// ---------------------------------------------------------------------------
// Limits (SPEC 13 §10) and result types
// ---------------------------------------------------------------------------

/** §10 design limits used by the checks. */
export const LEVEL_DESIGN_LIMITS = {
  /** Max crossable gap, m (run-jump 4.16 m + timing margin). */
  maxCrossableGapM: 3.5,
  /** Min deliberately-unjumpable gap, m (below this, ambiguity). */
  minUnjumpableGapM: 5.0,
  /** Min walkable corridor, m. */
  minCorridorM: 1.2,
  /** Min headroom under moving platforms, m. */
  minHeadroomM: 2.0,
  /** Min Calibration Stations per level (SPEC 05 §2). */
  minStations: 2,
  /** XZ tolerance when checking "station over a slab", m. */
  slabContainmentMarginM: 0.5,
} as const;

/** A single validation failure: stable code + human-readable context. */
export interface LevelIssue {
  code: LevelIssueCode;
  path: string;
  message: string;
}

export type LevelIssueCode =
  | 'not-finite'
  | 'duplicate-id'
  | 'unknown-asset'
  | 'no-collider-proxy'
  | 'missing-mechanism'
  | 'unknown-receiver'
  | 'unknown-puzzle'
  | 'band-hz-mismatch'
  | 'too-few-stations'
  | 'station-mismatch'
  | 'station-off-slab'
  | 'spawn-off-slab'
  | 'no-global-catcher'
  | 'invalid-size'
  | 'invalid-shape'
  | 'invalid-cycle'
  | 'invalid-carrier'
  | 'invalid-route'
  | 'invalid-turret-mount'
  | 'invalid-swarm-spawn'
  | 'invalid-gap'
  | 'empty-sign'
  | 'invalid-sign-key';

export interface LevelValidationResult {
  ok: boolean;
  errors: LevelIssue[];
}

/** Known damage kinds (mirrors `DamageVolumeKind` in `entities`). */
const DAMAGE_KINDS = new Set(['steam-jet', 'desync-zone', 'electric-coil', 'turret-beam']);

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

function isFiniteTuple(values: readonly number[]): boolean {
  return values.every((n) => Number.isFinite(n));
}

/** Positive full extents (all components > 0). */
function positiveSize(size: readonly number[]): boolean {
  return size.every((n) => n > 0);
}

function err(code: LevelIssueCode, path: string, message: string): LevelIssue {
  return { code, path, message };
}

// ---------------------------------------------------------------------------
// Shared checks
// ---------------------------------------------------------------------------

/** No NaN/Infinity in any numeric field of the volumes. */
export function validateVolumesFinite(volumes: readonly VolumeData[], label: string): LevelIssue[] {
  const errors: LevelIssue[] = [];
  for (const volume of volumes) {
    const numbers: number[] = [...volume.position];
    if (volume.size) numbers.push(...volume.size);
    if (volume.radius !== undefined) numbers.push(volume.radius);
    if (volume.beamLength !== undefined) numbers.push(volume.beamLength);
    if (volume.direction) numbers.push(...volume.direction);
    if (volume.cycle) {
      numbers.push(volume.cycle.periodS, volume.cycle.onDurationS ?? 0, volume.cycle.phaseS ?? 0);
    }
    if (!isFiniteTuple(numbers)) {
      errors.push(err('not-finite', `${label}[${volume.id}]`, 'contains a NaN/Infinity numeric field'));
    }
  }
  return errors;
}

/** Id unique so far (`seen` maps id → first collection that used it). */
function checkUniqueId(id: string, path: string, seen: Map<string, string>): LevelIssue[] {
  const previous = seen.get(id);
  if (previous) {
    return [err('duplicate-id', path, `duplicate id "${id}" (first used by ${previous})`)];
  }
  seen.set(id, path);
  return [];
}

/** Shape validity: known shape, positive dimensions, sane optional cycle. */
export function validateVolumeShape(volume: VolumeData, label: string): LevelIssue[] {
  const errors: LevelIssue[] = [];
  const path = `${label}[${volume.id}]`;
  if (volume.kind && !DAMAGE_KINDS.has(volume.kind)) {
    errors.push(err('invalid-shape', path, `unknown damage kind "${volume.kind}"`));
  }
  switch (volume.shape ?? 'box') {
    case 'box':
      if (!volume.size || !positiveSize(volume.size)) {
        errors.push(err('invalid-size', path, `box size must be positive (got ${JSON.stringify(volume.size)})`));
      }
      break;
    case 'sphere':
      if (volume.radius === undefined || !(volume.radius > 0)) {
        errors.push(err('invalid-size', path, 'sphere requires radius > 0'));
      }
      break;
    case 'beam': {
      if (volume.radius === undefined || !(volume.radius > 0)) {
        errors.push(err('invalid-size', path, 'beam requires radius > 0'));
      }
      if (volume.beamLength === undefined || !(volume.beamLength > 0)) {
        errors.push(err('invalid-size', path, 'beam requires beamLength > 0'));
      }
      if (volume.direction && !volume.direction.some((n) => n !== 0)) {
        errors.push(err('invalid-shape', path, 'beam direction must be non-zero'));
      }
      break;
    }
    default:
      errors.push(err('invalid-shape', path, `unknown shape "${String(volume.shape)}"`));
  }
  if (volume.cycle) {
    const { periodS, onDurationS, phaseS } = volume.cycle;
    if (!(periodS > 0)) {
      errors.push(err('invalid-cycle', path, `cycle period must be > 0 (got ${periodS})`));
    }
    const on = onDurationS ?? periodS / 2;
    if (!(on > 0) || on > periodS) {
      errors.push(err('invalid-cycle', path, `cycle ON duration must be in (0, period] (got ${on})`));
    }
    if (phaseS !== undefined && !Number.isFinite(phaseS)) {
      errors.push(err('invalid-cycle', path, 'cycle phase must be finite'));
    }
  }
  return errors;
}

/** Carrier sanity: finite numbers, sane speeds, origin ≠ target on axis. */
export function validateCarrier(carrier: CarrierData): LevelIssue[] {
  const errors: LevelIssue[] = [];
  const path = `carriers[${carrier.id}]`;
  if (!isFiniteTuple([...carrier.origin, ...carrier.target, ...carrier.size])) {
    errors.push(err('not-finite', path, 'origin/target/size contain NaN/Infinity'));
  }
  if (carrier.axis === 'orbit') {
    // Orbit mode: size[0] is the disc diameter, size[1] its thickness; the
    // disc spins in place (origin === target is the norm), but the spin
    // must be a non-zero finite angular speed.
    if (!(carrier.size[0] > 0) || !(carrier.size[1] > 0)) {
      errors.push(err('invalid-size', path, 'orbit disc requires positive diameter and thickness'));
    }
    const speed = carrier.orbitAngularSpeed;
    if (speed === undefined || !Number.isFinite(speed) || speed === 0) {
      errors.push(err('invalid-carrier', path, 'orbit requires a non-zero finite orbitAngularSpeed'));
    }
    return errors;
  }
  const axisIndex = { x: 0, y: 1, z: 2 } as const;
  const i = axisIndex[carrier.axis];
  if (carrier.origin[i] === carrier.target[i]) {
    errors.push(err('invalid-carrier', path, `origin and target must differ on axis "${carrier.axis}"`));
  }
  if (!positiveSize(carrier.size)) {
    errors.push(err('invalid-size', path, `carrier size must be positive (got ${JSON.stringify(carrier.size)})`));
  }
  const cruise = carrier.cruiseSpeed;
  if (cruise === undefined || !Number.isFinite(cruise) || cruise <= 0) {
    errors.push(err('invalid-carrier', path, 'cruiseSpeed must be > 0'));
  }
  const accel = carrier.accel;
  if (accel === undefined || !Number.isFinite(accel) || accel <= 0) {
    errors.push(err('invalid-carrier', path, 'accel must be > 0'));
  }
  const dwell = carrier.dwellS;
  // dwellS = 0 is valid: one-way rides (e.g. the N1 funicular) never wait.
  if (dwell === undefined || !Number.isFinite(dwell) || dwell < 0) {
    errors.push(err('invalid-carrier', path, 'dwellS must be >= 0'));
  }
  if (carrier.rideBandAbove !== undefined && !(carrier.rideBandAbove >= 0)) {
    errors.push(err('invalid-carrier', path, 'rideBandAbove must be >= 0'));
  }
  return errors;
}

/** Slab containment: is the XZ point inside (or within margin of) any slab? */
function isOverASlab(
  point: readonly [number, number],
  floors: readonly FloorSlabData[],
  margin: number,
): boolean {
  return floors.some((floor) => {
    const [cx, , cz] = floor.position;
    const [sx, , sz] = floor.size;
    return (
      Math.abs(point[0] - cx) <= sx / 2 + margin && Math.abs(point[1] - cz) <= sz / 2 + margin
    );
  });
}

/**
 * Turret mount sanity (issue #130, E13 `TurretDef` contract): finite
 * numbers everywhere, unique id, a NON-trivial sweep arc (0 < halfArc ≤ π —
 * 0 would freeze the mount facing one way, > π would double-cover), a sane
 * downtilt (0 ≤ pitch ≤ π/2) and a positive beam reach override when the
 * level supplies one.
 */
export function validateTurretMount(mount: TurretDef, allMounts: readonly TurretDef[]): LevelIssue[] {
  const errors: LevelIssue[] = [];
  const path = `turretMounts[${mount.id}]`;
  if (allMounts.filter((other) => other.id === mount.id).length > 1) {
    errors.push(err('duplicate-id', path, 'duplicate turret mount id'));
  }
  if (!isFiniteTuple([...mount.position, mount.yaw])) {
    errors.push(err('not-finite', path, 'position/yaw contain NaN/Infinity'));
  }
  if (!(mount.sweepHalfArcRad > 0) || mount.sweepHalfArcRad > Math.PI) {
    errors.push(
      err('invalid-turret-mount', path, `sweepHalfArcRad must be in (0, π] (got ${mount.sweepHalfArcRad})`),
    );
  }
  if (
    !Number.isFinite(mount.pitchDownRad) ||
    mount.pitchDownRad < 0 ||
    mount.pitchDownRad > Math.PI / 2
  ) {
    errors.push(
      err('invalid-turret-mount', path, `pitchDownRad must be in [0, π/2] (got ${mount.pitchDownRad})`),
    );
  }
  if (mount.beamRangeM !== undefined && (!Number.isFinite(mount.beamRangeM) || mount.beamRangeM <= 0)) {
    errors.push(err('invalid-turret-mount', path, `beamRangeM override must be > 0 (got ${mount.beamRangeM})`));
  }
  return errors;
}

/** Spark Swarm spawn sanity (issue #130): unique id + finite position. */
export function validateSwarmSpawn(spawn: SwarmSpawnData, allSpawns: readonly SwarmSpawnData[]): LevelIssue[] {
  const errors: LevelIssue[] = [];
  const path = `swarmSpawns[${spawn.id}]`;
  if (allSpawns.filter((other) => other.id === spawn.id).length > 1) {
    errors.push(err('duplicate-id', path, 'duplicate swarm spawn id'));
  }
  if (!isFiniteTuple(spawn.position)) {
    errors.push(err('not-finite', path, 'position contains NaN/Infinity'));
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Full level validation (SPEC 13 §12)
// ---------------------------------------------------------------------------

export function validateLevelData(
  level: LevelDataInput,
  ctx: LevelValidatorContext,
): LevelValidationResult {
  const errors: LevelIssue[] = [];
  const seen = new Map<string, string>();

  // --- §12.1: unique ids + manifest puzzles have driving receivers. -------
  const idPaths: ReadonlyArray<readonly [string, string]> = [
    ...level.nodes.map((n) => [`node:${n.id}`, 'nodes'] as const),
    ...level.stations.map((s) => [`station:${s.id}`, 'stations'] as const),
    ...level.killVolumes.map((v) => [`killVolume:${v.id}`, 'killVolumes'] as const),
    ...level.damageVolumes.map((v) => [`damageVolume:${v.id}`, 'damageVolumes'] as const),
    ...(level.triggerVolumes ?? []).map((v) => [`triggerVolume:${v.id}`, 'triggerVolumes'] as const),
    ...(level.carriers ?? []).map((c) => [`carrier:${c.id}`, 'carriers'] as const),
    ...level.puzzles.map((p) => [`puzzle:${p.id}`, 'puzzles'] as const),
    ...(level.turretMounts ?? []).map((m) => [`turret:${m.id}`, 'turretMounts'] as const),
    ...(level.swarmSpawns ?? []).map((s) => [`swarm:${s.id}`, 'swarmSpawns'] as const),
  ];
  for (const [id, collection] of idPaths) {
    errors.push(...checkUniqueId(id, collection, seen));
  }

  if (!isFiniteTuple(level.spawn)) {
    errors.push(err('not-finite', 'spawn', 'spawn position contains NaN/Infinity'));
  }
  for (const station of level.stations) {
    if (!isFiniteTuple(station.position)) {
      errors.push(err('not-finite', `stations[${station.id}]`, 'station position contains NaN/Infinity'));
    }
  }

  const nodeById = new Map(level.nodes.map((n) => [n.id, n]));
  for (const puzzle of level.puzzles) {
    if (!ctx.puzzleIds.includes(puzzle.id)) {
      errors.push(err('unknown-puzzle', `puzzles[${puzzle.id}]`, 'puzzle not in the level manifest'));
    }
    if (puzzle.receiverIds.length === 0) {
      errors.push(err('missing-mechanism', `puzzles[${puzzle.id}]`, 'puzzle has no driving receivers'));
    }
    for (const receiverId of puzzle.receiverIds) {
      if (!nodeById.has(receiverId)) {
        errors.push(err('unknown-receiver', `puzzles[${puzzle.id}]`, `unknown receiver "${receiverId}"`));
      }
    }
  }

  // --- §12.2: at least 2 stations, matching the manifest. -----------------
  if (level.stations.length < LEVEL_DESIGN_LIMITS.minStations) {
    errors.push(
      err(
        'too-few-stations',
        'stations',
        `level needs >= ${LEVEL_DESIGN_LIMITS.minStations} Calibration Stations (got ${level.stations.length})`,
      ),
    );
  }
  const stationIds = new Set(level.stations.map((s) => s.id));
  for (const manifestId of ctx.stationIds) {
    if (!stationIds.has(manifestId)) {
      errors.push(err('station-mismatch', 'stations', `manifest station "${manifestId}" missing from the data`));
    }
  }
  for (const station of level.stations) {
    if (!ctx.stationIds.includes(station.id)) {
      errors.push(err('station-mismatch', `stations[${station.id}]`, 'station not in the level manifest'));
    }
    if (station.levelId !== level.id) {
      errors.push(err('station-mismatch', `stations[${station.id}]`, `station belongs to level "${station.levelId}"`));
    }
    if (!isOverASlab([station.position[0], station.position[2]], level.floors, LEVEL_DESIGN_LIMITS.slabContainmentMarginM)) {
      errors.push(err('station-off-slab', `stations[${station.id}]`, 'station is not over any floor slab (§12.4: walkable = slab)'));
    }
  }

  // --- §12.3: receivers consumed by mechanisms; emitter Hz in its band. ---
  for (const node of level.nodes) {
    if (node.position && !isFiniteTuple([...node.position, node.hz ?? 0])) {
      errors.push(err('not-finite', `nodes[${node.id}]`, 'position/hz contain NaN/Infinity'));
    }
    if (node.kind === 'receiver') {
      if (!level.mechanisms[node.id]) {
        errors.push(err('missing-mechanism', `nodes[${node.id}]`, 'receiver is not consumed by any mechanism (§12.3)'));
      }
    } else {
      const hz = node.hz;
      if (hz === undefined || !(hz >= 0)) {
        errors.push(err('band-hz-mismatch', `nodes[${node.id}]`, 'emitter requires a non-negative hz (0 = nullifier, RF-017)'));
      } else if (hz === 0) {
        // Nullifier emitter (RF-017 / SPEC 03 §1.2): emits the special 0 Hz
        // sample and belongs to NO band — declaring bands would be a lie.
        if (node.bands.length > 0) {
          errors.push(
            err(
              'band-hz-mismatch',
              `nodes[${node.id}]`,
              'nullifier emitter (0 Hz) must declare no bands [SPEC 03 §1.2]',
            ),
          );
        }
      } else {
        const inSomeBand = node.bands.some((band) => {
          const def = ctx.bands.find((b) => b.id === band);
          return def !== undefined && hz >= def.minHz && hz <= def.maxHz;
        });
        if (!inSomeBand) {
          errors.push(
            err(
              'band-hz-mismatch',
              `nodes[${node.id}]`,
              `emitter hz ${hz} falls outside its declared bands [${node.bands.join(', ')}]`,
            ),
          );
        }
        for (const band of node.bands) {
          if (!ctx.bands.some((b) => b.id === band)) {
            errors.push(err('band-hz-mismatch', `nodes[${node.id}]`, `unknown band "${band}"`));
          }
        }
      }
    }
  }

  // --- §12.4: kit assets registered + collider proxies; slabs underfoot. --
  for (const piece of level.kit) {
    if (!ctx.assetIds.has(piece.asset)) {
      errors.push(err('unknown-asset', `kit[${piece.asset}]`, 'placement references an unregistered asset'));
      continue;
    }
    const solidPreset = ctx.solidColliderIds.has(piece.asset);
    const allowedNoProxy = ctx.noProxyAllowedIds.has(piece.asset);
    const override = piece.collider !== undefined ? piece.collider : undefined;
    if (override === null && !allowedNoProxy) {
      errors.push(err('no-collider-proxy', `kit[${piece.asset}]`, 'solid kit piece must NOT disable its collider preset'));
    }
    if (!solidPreset && !allowedNoProxy) {
      errors.push(err('no-collider-proxy', `kit[${piece.asset}]`, 'solid kit piece has no collider preset in the registry (§12.4)'));
    }
    if (!isFiniteTuple(piece.position)) {
      errors.push(err('not-finite', `kit[${piece.asset}]`, 'placement position contains NaN/Infinity'));
    }
  }
  for (const floor of level.floors) {
    if (!isFiniteTuple([...floor.position, ...floor.size]) || !positiveSize(floor.size)) {
      errors.push(err('invalid-size', 'floors', `floor slab at ${JSON.stringify(floor.position)} needs finite positive size`));
    }
  }
  if (!isOverASlab([level.spawn[0], level.spawn[2]], level.floors, LEVEL_DESIGN_LIMITS.slabContainmentMarginM)) {
    errors.push(err('spawn-off-slab', 'spawn', 'spawn is not over any floor slab'));
  }

  // --- §12.5: kill volumes + global catcher. ------------------------------
  for (const kv of level.killVolumes) {
    if (!isFiniteTuple([...kv.position, ...kv.size]) || !positiveSize(kv.size)) {
      errors.push(err('invalid-size', `killVolumes[${kv.id}]`, 'kill volume needs finite positive size'));
    }
  }
  if (level.killVolumes.length > 0 && level.floors.length > 0) {
    // Global catcher: one kill volume whose XZ AABB contains every slab's
    // XZ footprint (E07 convention: `kv.<level>.global` under the level).
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const floor of level.floors) {
      minX = Math.min(minX, floor.position[0] - floor.size[0] / 2);
      maxX = Math.max(maxX, floor.position[0] + floor.size[0] / 2);
      minZ = Math.min(minZ, floor.position[2] - floor.size[2] / 2);
      maxZ = Math.max(maxZ, floor.position[2] + floor.size[2] / 2);
    }
    const hasCatcher = level.killVolumes.some((kv) => {
      const [kx, , kz] = kv.position;
      const [ksx, , ksz] = kv.size;
      return (
        kx - ksx / 2 <= minX && kx + ksx / 2 >= maxX && kz - ksz / 2 <= minZ && kz + ksz / 2 >= maxZ
      );
    });
    if (!hasCatcher) {
      errors.push(err('no-global-catcher', 'killVolumes', 'no kill volume spans the whole level footprint (§12.5 global catcher)'));
    }
  }

  // --- Volumes / carriers sanity (as-built E07c checks). ------------------
  errors.push(...validateVolumesFinite(level.damageVolumes, 'damageVolumes'));
  for (const volume of level.damageVolumes) errors.push(...validateVolumeShape(volume, 'damageVolumes'));
  for (const volume of level.triggerVolumes ?? []) errors.push(...validateVolumeShape(volume, 'triggerVolumes'));
  for (const carrier of level.carriers ?? []) errors.push(...validateCarrier(carrier));

  // --- §12.6: declared gaps within the §10 limits. ------------------------
  for (const gap of level.designGaps ?? []) {
    const okWidth = gap.crossable
      ? gap.widthM <= LEVEL_DESIGN_LIMITS.maxCrossableGapM
      : gap.widthM >= LEVEL_DESIGN_LIMITS.minUnjumpableGapM;
    if (!okWidth) {
      errors.push(
        err(
          'invalid-gap',
          `designGaps[${gap.id}]`,
          `gap ${gap.widthM} m is outside the §10 limits (${gap.crossable ? `crossable ≤ ${LEVEL_DESIGN_LIMITS.maxCrossableGapM}` : `unjumpable ≥ ${LEVEL_DESIGN_LIMITS.minUnjumpableGapM}`} m)`,
        ),
      );
    }
  }

  // --- Watcher routes mounted by the level (intro tuning, E12 part 6). ----
  const levelRoutes = level.watcherRoutes ?? [];
  for (const route of levelRoutes) errors.push(...validateWatcherRoute(route, levelRoutes));

  // --- Turret mounts + swarm spawns (issue #130, N8 access/phase-2). ------
  const mounts = level.turretMounts ?? [];
  for (const mount of mounts) errors.push(...validateTurretMount(mount, mounts));
  const spawns = level.swarmSpawns ?? [];
  for (const spawn of spawns) errors.push(...validateSwarmSpawn(spawn, spawns));

  // --- §12.7: signs — non-empty catalog keys (RF-109). ---------------------
  for (const [index, sign] of (level.signs ?? []).entries()) {
    if (!sign.text || sign.text.trim().length === 0) {
      errors.push(err('empty-sign', `signs[${index}]`, 'sign text must not be empty'));
      continue;
    }
    if (!isTranslationKey(sign.text)) {
      errors.push(
        err(
          'invalid-sign-key',
          `signs[${index}]`,
          `sign text must be an i18n catalog key, got: "${sign.text}"`,
        ),
      );
    }
  }

  return { ok: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// Test-room validation (sandbox carriers/volumes only — SPEC 13 §12 sanity)
// ---------------------------------------------------------------------------

export function validateTestRoomData(room: TestRoomDataInput): LevelValidationResult {
  const errors: LevelIssue[] = [];
  const seen = new Map<string, string>();
  const collections: ReadonlyArray<readonly (readonly [string, string])[]> = [
    (room.killVolumes ?? []).map((v) => [`killVolume:${v.id}`, 'killVolumes'] as const),
    (room.damageVolumes ?? []).map((v) => [`damageVolume:${v.id}`, 'damageVolumes'] as const),
    (room.triggerVolumes ?? []).map((v) => [`triggerVolume:${v.id}`, 'triggerVolumes'] as const),
    (room.carriers ?? []).map((c) => [`carrier:${c.id}`, 'carriers'] as const),
  ];
  for (const entries of collections) {
    for (const [id, collection] of entries) {
      errors.push(...checkUniqueId(id, collection, seen));
    }
  }
  for (const kv of room.killVolumes ?? []) {
    if (!isFiniteTuple([...kv.position, ...kv.size]) || !positiveSize(kv.size)) {
      errors.push(err('invalid-size', `killVolumes[${kv.id}]`, 'kill volume needs finite positive size'));
    }
  }
  errors.push(...validateVolumesFinite(room.damageVolumes ?? [], 'damageVolumes'));
  for (const volume of room.damageVolumes ?? []) errors.push(...validateVolumeShape(volume, 'damageVolumes'));
  for (const volume of room.triggerVolumes ?? []) errors.push(...validateVolumeShape(volume, 'triggerVolumes'));
  for (const carrier of room.carriers ?? []) errors.push(...validateCarrier(carrier));
  for (const route of room.watcherRoutes ?? []) errors.push(...validateWatcherRoute(route, room.watcherRoutes ?? []));
  return { ok: errors.length === 0, errors };
}

/**
 * Watcher route sanity (E09 part 6, SPEC 07 §5): unique id, at least TWO
 * waypoints (the entity patrols them in a loop), every waypoint/height/yaw
 * finite, and the FSM movement speeds they imply are positive (routes do
 * not carry speeds — the entity moves at `WATCHER_FSM_CONFIG`
 * patrol/chase speeds, so a non-positive constant would stall ANY route).
 */
export function validateWatcherRoute(
  route: WatcherRouteData,
  allRoutes: readonly WatcherRouteData[],
): LevelIssue[] {
  const errors: LevelIssue[] = [];
  const duplicates = allRoutes.filter((other) => other.id === route.id);
  if (duplicates.length > 1) {
    errors.push(err('duplicate-id', `watcherRoutes[${route.id}]`, 'duplicate watcher route id'));
  }
  if (!Array.isArray(route.waypoints) || route.waypoints.length < 2) {
    errors.push(err('invalid-route', `watcherRoutes[${route.id}]`, 'route needs at least 2 waypoints'));
    return errors;
  }
  for (const [index, waypoint] of route.waypoints.entries()) {
    if (!isFiniteTuple([...waypoint])) {
      errors.push(err('not-finite', `watcherRoutes[${route.id}].waypoints[${index}]`, 'waypoint must be a finite [x, z] pair'));
    }
  }
  if (route.groundY !== undefined && !Number.isFinite(route.groundY)) {
    errors.push(err('not-finite', `watcherRoutes[${route.id}].groundY`, 'groundY must be finite'));
  }
  if (route.initialYaw !== undefined && !Number.isFinite(route.initialYaw)) {
    errors.push(err('not-finite', `watcherRoutes[${route.id}].initialYaw`, 'initialYaw must be finite'));
  }
  if (route.patrolSpeedMps !== undefined && (!Number.isFinite(route.patrolSpeedMps) || route.patrolSpeedMps <= 0)) {
    errors.push(err('invalid-route', `watcherRoutes[${route.id}].patrolSpeedMps`, 'patrol speed override must be finite and positive'));
  }
  if (WATCHER_FSM_CONFIG.patrolSpeedMps <= 0 || WATCHER_FSM_CONFIG.chaseSpeedMps <= 0) {
    errors.push(err('invalid-route', 'WATCHER_FSM_CONFIG', 'patrol/chase speeds must be positive'));
  }
  return errors;
}
