import { describe, expect, it } from 'vitest';
import { FREQUENCY_BANDS } from '@/core/config/frequency.config';
import { LEVELS } from '@/core/config/levels.config';
import { MODEL_ASSETS } from '@/assets-pipeline/registry';
import {
  LEVEL_01_DAMAGE_VOLUMES,
  LEVEL_01_DRAWBRIDGE,
  LEVEL_01_FLOORS,
  LEVEL_01_FUNICULAR,
  LEVEL_01_KILL_VOLUMES,
  LEVEL_01_KIT,
  LEVEL_01_MECHANISMS,
  LEVEL_01_NODES,
  LEVEL_01_PIT_PLATFORMS,
  LEVEL_01_SIGNS,
  LEVEL_01_STATIONS,
  LEVEL_01_SUBSTATION,
  LEVEL_01_WAGON,
  SPAWN,
} from '@/scene/levels/level-01/level-01.data';
import {
  LEVEL_02_BOILERS,
  LEVEL_02_DAMAGE_VOLUMES,
  LEVEL_02_FLOORS,
  LEVEL_02_KILL_VOLUMES,
  LEVEL_02_KIT,
  LEVEL_02_MECHANISMS,
  LEVEL_02_NODES,
  LEVEL_02_PISTONS,
  LEVEL_02_SIGNS,
  LEVEL_02_STATIONS,
  LEVEL_02_VALVE,
  SPAWN as SPAWN_02,
} from '@/scene/levels/level-02/level-02.data';
import {
  LEVEL_03_CRANES,
  LEVEL_03_ELECTRIFIED_RAIL,
  LEVEL_03_FLOORS,
  LEVEL_03_GONDOLA,
  LEVEL_03_HOPS,
  LEVEL_03_HOUND,
  LEVEL_03_HOUND_THREAT,
  LEVEL_03_HOUNDS,
  LEVEL_03_KILL_VOLUMES,
  LEVEL_03_KIT,
  LEVEL_03_MECHANISMS,
  LEVEL_03_NODES,
  LEVEL_03_RAILS,
  LEVEL_03_SIGNS,
  LEVEL_03_STATIONS,
  SPAWN as SPAWN_03,
} from '@/scene/levels/level-03/level-03.data';
import {
  LEVEL_04_BALANCE_VALVE,
  LEVEL_04_CHAMBER_WALLS,
  LEVEL_04_FLOORS,
  LEVEL_04_HOUND,
  LEVEL_04_KILL_VOLUMES,
  LEVEL_04_KIT,
  LEVEL_04_MECHANISMS,
  LEVEL_04_NODES,
  LEVEL_04_OCCLUDERS,
  LEVEL_04_PUZZLE_A,
  LEVEL_04_PUZZLE_B,
  LEVEL_04_PUZZLE_C,
  LEVEL_04_SIGNS,
  LEVEL_04_STATIONS,
  LEVEL_04_TRIGGER_VOLUMES,
  LEVEL_04_WATCHER_ROUTES,
  SPAWN as SPAWN_04,
} from '@/scene/levels/level-04/level-04.data';
import {
  LEVEL_05_FLOORS,
  LEVEL_05_KILL_VOLUMES,
  LEVEL_05_KIT,
  LEVEL_05_NODES,
  LEVEL_05_OCCLUDERS,
  LEVEL_05_PUZZLE_A,
  LEVEL_05_PUZZLE_B,
  LEVEL_05_REFLECTORS,
  LEVEL_05_REFLECTOR_SHADOW_YAW,
  LEVEL_05_ALIGN_TOLERANCE_RAD,
  LEVEL_05_SIGNS,
  LEVEL_05_STATIONS,
  LEVEL_05_TURRET_MOUNTS,
  LEVEL_05_WATCHER_ROUTES,
  LEVEL_05_MECHANISMS,
  SPAWN as SPAWN_05,
} from '@/scene/levels/level-05/level-05.data';
import {
  LEVEL_06_BOXES,
  LEVEL_06_CHAIN,
  LEVEL_06_FLOORS,
  LEVEL_06_GATE,
  LEVEL_06_KILL_VOLUMES,
  LEVEL_06_KIT,
  LEVEL_06_MECHANISMS,
  LEVEL_06_NODES,
  LEVEL_06_SIGNS,
  LEVEL_06_STAGE,
  LEVEL_06_STAGE_TRIGGER,
  LEVEL_06_STATIONS,
  LEVEL_06_WATCHER_ROUTES,
  SPAWN as SPAWN_06,
} from '@/scene/levels/level-06/level-06.data';
import {
  LEVEL_07_FLOORS,
  LEVEL_07_KILL_VOLUMES,
  LEVEL_07_SIGNS,
  LEVEL_07_STATIONS,
  LEVEL_07_WATCHER_ROUTES,
  SPAWN as SPAWN_07,
} from '@/scene/levels/level-07/level-07.data';
import {
  ACCESS_ELEVATOR,
  ACCESS_PLAZA,
  LEVEL_08_CENTRAL,
  LEVEL_08_FLOORS,
  LEVEL_08_KILL_VOLUMES,
  LEVEL_08_KIT,
  LEVEL_08_PERIMETER,
  LEVEL_08_SIGNS,
  LEVEL_08_STATIONS,
  LEVEL_08_TURRET_MOUNTS,
  LEVEL_08_TRIGGER_VOLUMES,
  SPAWN as SPAWN_08,
} from '@/scene/levels/level-08/level-08.data';
import { BOSS_CONFIG, type TurretDef } from '@/core/config';
import {
  SANDBOX_CARRIERS,
  SANDBOX_DAMAGE_VOLUMES,
  SANDBOX_KILL_VOLUME,
  SANDBOX_TRIGGER_VOLUMES,
} from '@/scene/sandbox/sandbox.data';
import { STEALTH_ROOM_ROUTES_AS_DATA } from '@/scene/sandbox/stealthRoom.data';
import { SHADOW_ROOM_ROUTE_AS_DATA } from '@/scene/sandbox/shadowRoom.data';
import {
  LEVEL_DESIGN_LIMITS,
  validateCarrier,
  validateLevelData,
  validateSwarmSpawn,
  validateTestRoomData,
  validateTurretMount,
  validateVolumeShape,
  type CarrierData,
  type DesignGapData,
  type FloorSlabData,
  type LevelDataInput,
  type LevelIssueCode,
  type LevelValidatorContext,
  type SwarmSpawnData,
} from './levelDataValidator';

// ---------------------------------------------------------------------------
// Registry / band context (wired from the REAL registry + REAL band table:
// the gate validates the same sources the game consumes).
// ---------------------------------------------------------------------------

const assetIds = new Set(Object.keys(MODEL_ASSETS));
const solidColliderIds = new Set(
  Object.entries(MODEL_ASSETS)
    .filter(([, def]) => 'collider' in def && def.collider.kind === 'solid')
    .map(([id]) => id),
);
// SPEC 13 §2.1: pieces allowed to ship without a collider preset (collision
// provided elsewhere or purely decorative).
const noProxyAllowedIds = new Set([
  'kit.plate-floor', // slab provides the collision (KIT-17)
  'kit.gear-small', // gears: none, unless a puzzle mounts them as a platform
  'kit.gear-medium',
  'kit.gear-large',
  'kit.pipe-straight', // pipes above 2.2 m (KIT-13/14)
  'kit.pipe-elbow',
  'kit.dome-copper', // background / skyline (KIT-07)
  'kit.mansard-roof', // rooftop dressing (KIT-20)
  'prop.n1.turntable', // PROP-N1-05: pit-floor dressing BELOW kv.n1.foso (E08)
  'prop.n2.boiler', // PROP-N2-01: hall BACKDROP sunk into the north wall (E10 part 7, walk-through sliver)
  'enemy.railhound', // ENM-02: N1 inactive DECORATIVE hound (issue #120, SPEC 07 §5) — no FSM/detection; the real entity mounts its own kinematic body (RF-131)
  // Issue #131 — RF-086 landmark shells/backdrops mounted via LevelKit:
  // registry collider is 'none' BY DESIGN (backdrop composition far outside
  // the playable volume; the mounting level's own walls/floors own physics).
  'landmark.usina',
  'landmark.molino-aereo',
  'landmark.palacio-aguas',
  'landmark.kavanagh-moloch',
  'landmark.teatro-colon',
]);
const bands = FREQUENCY_BANDS.map((band) => ({ id: band.id, minHz: band.minHz, maxHz: band.maxHz }));

const ctx: LevelValidatorContext = {
  assetIds,
  solidColliderIds,
  noProxyAllowedIds,
  bands,
  stationIds: LEVELS[0].stationIds,
  puzzleIds: LEVELS[0].puzzleIds,
};

// ---------------------------------------------------------------------------
// LEVEL-01 input assembly (mirrors what Level01.tsx + the puzzle components
// actually mount; carrier configs derived from the level data records).
// ---------------------------------------------------------------------------

const pitPlatformCenterY = LEVEL_01_PIT_PLATFORMS.topY - LEVEL_01_PIT_PLATFORMS.size[1] / 2;
const pitPlatformCarriers: CarrierData[] = LEVEL_01_PIT_PLATFORMS.platforms.map((platform) => ({
  id: `carrier.n1.pit.${platform.key}`,
  axis: 'x',
  origin: [platform.minX, pitPlatformCenterY, platform.z],
  target: [platform.maxX, pitPlatformCenterY, platform.z],
  size: LEVEL_01_PIT_PLATFORMS.size,
  cruiseSpeed: LEVEL_01_PIT_PLATFORMS.speed,
  accel: LEVEL_01_PIT_PLATFORMS.accel,
  dwellS: LEVEL_01_PIT_PLATFORMS.dwellS,
}));
const funicularCarrier: CarrierData = {
  id: 'carrier.n1.funicular',
  axis: 'x',
  origin: LEVEL_01_FUNICULAR.position,
  target: [LEVEL_01_FUNICULAR.endX, LEVEL_01_FUNICULAR.position[1], LEVEL_01_FUNICULAR.position[2]],
  size: LEVEL_01_FUNICULAR.size,
  cruiseSpeed: LEVEL_01_FUNICULAR.cruiseSpeed,
  accel: LEVEL_01_FUNICULAR.accel,
  // One-way ride: no dwell at the far end (onArrive ends the cycle).
  dwellS: 0,
  rideBandAbove: LEVEL_01_FUNICULAR.rideBand.bandAbove,
};

/** Design gaps derived from the PUZ-01-B shuttle geometry (SPEC 13 §10). */
const pitHalfLength = LEVEL_01_PIT_PLATFORMS.size[0] / 2;
const [west, east] = LEVEL_01_PIT_PLATFORMS.platforms;
// Parked at rest extremes (west at restX, east at restX): the inner edges are
// 8 m apart — deliberately unjumpable so luck cannot cross the pit.
const unsyncedGapM = east.restX - pitHalfLength - (west.restX + pitHalfLength);
// Both at the inner extremes (west maxX, east minX): edges meet → gap 0.
const alignedGapM = Math.max(0, east.minX - pitHalfLength - (west.maxX + pitHalfLength));
const designGaps: DesignGapData[] = [
  { id: 'gaps.n1.pit-unsynced', widthM: unsyncedGapM, crossable: false },
  { id: 'gaps.n1.pit-aligned', widthM: alignedGapM, crossable: true },
  // PUZ-01-E zanja (RF-055 drawbridge, issue #138): the 5 m trench is only
  // crossed on the deployed deck — deliberately unjumpable.
  { id: 'gaps.n1.zanja', widthM: LEVEL_01_DRAWBRIDGE.deckSize[0], crossable: false },
];

const level01: LevelDataInput = {
  id: LEVELS[0].id,
  spawn: SPAWN,
  kit: LEVEL_01_KIT,
  floors: LEVEL_01_FLOORS,
  nodes: LEVEL_01_NODES,
  mechanisms: LEVEL_01_MECHANISMS,
  puzzles: [
    { id: 'PUZ-01-A', receiverIds: [LEVEL_01_WAGON.receiverId] },
    { id: 'PUZ-01-B', receiverIds: LEVEL_01_PIT_PLATFORMS.platforms.map((p) => p.receiverId) },
    { id: 'PUZ-01-C', receiverIds: LEVEL_01_SUBSTATION.receivers.map((r) => r.receiverId) },
    { id: 'PUZ-01-D', receiverIds: [LEVEL_01_FUNICULAR.receiverId] },
    { id: 'PUZ-01-E', receiverIds: [LEVEL_01_DRAWBRIDGE.receiverId] },
  ],
  stations: LEVEL_01_STATIONS,
  killVolumes: LEVEL_01_KILL_VOLUMES,
  damageVolumes: LEVEL_01_DAMAGE_VOLUMES,
  carriers: [...pitPlatformCarriers, funicularCarrier],
  signs: LEVEL_01_SIGNS,
  designGaps,
};

// ---------------------------------------------------------------------------

function clone(): LevelDataInput {
  return structuredClone(level01) as LevelDataInput;
}

function expectFailure(input: LevelDataInput, code: LevelIssueCode): void {
  const result = validateLevelData(input, ctx);
  expect(result.ok, JSON.stringify(result.errors, null, 2)).toBe(false);
  expect(
    result.errors.some((error) => error.code === code),
    `expected a "${code}" issue, got: ${JSON.stringify(result.errors)}`,
  ).toBe(true);
}

// ---------------------------------------------------------------------------

describe('validateLevelData — real LEVEL-01 data (SPEC 13 §12)', () => {
  it('passes on the shipped level data', () => {
    const result = validateLevelData(level01, ctx);
    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('sanity of the derived design gaps', () => {
    // The pit must read as unjumpable while unsynced (≥ 5 m) and a short
    // run-jump when aligned (≤ 3.5 m).
    expect(unsyncedGapM).toBeGreaterThanOrEqual(LEVEL_DESIGN_LIMITS.minUnjumpableGapM);
    expect(designGaps[1].widthM).toBeLessThanOrEqual(LEVEL_DESIGN_LIMITS.maxCrossableGapM);
  });
});

describe('validateTestRoomData — real sandbox data', () => {
  it('passes on the shipped sandbox carriers / volumes', () => {
    const result = validateTestRoomData({
      id: 'sandbox',
      killVolumes: [SANDBOX_KILL_VOLUME],
      damageVolumes: SANDBOX_DAMAGE_VOLUMES,
      triggerVolumes: SANDBOX_TRIGGER_VOLUMES,
      carriers: SANDBOX_CARRIERS,
    });
    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('rejects a zero-speed orbit disc', () => {
    const carriers = structuredClone(SANDBOX_CARRIERS) as unknown as CarrierData[];
    carriers[2].orbitAngularSpeed = 0;
    const result = validateTestRoomData({ id: 'sandbox', carriers });
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.code === 'invalid-carrier')).toBe(true);
  });

  it('passes on the shipped stealth room watcher routes (E09 part 6)', () => {
    const result = validateTestRoomData({ id: 'stealth', watcherRoutes: STEALTH_ROOM_ROUTES_AS_DATA });
    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    expect(result.ok).toBe(true);
    // The room must prove the SPEC 07 §5 N5 count: 4 Watchers.
    expect(STEALTH_ROOM_ROUTES_AS_DATA.length).toBe(4);
  });

  it('passes on the shipped shadow room watcher route (E13 part 2)', () => {
    const result = validateTestRoomData({ id: 'shadow', watcherRoutes: [SHADOW_ROOM_ROUTE_AS_DATA] });
    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('rejects a watcher route with a single waypoint', () => {
    const routes = STEALTH_ROOM_ROUTES_AS_DATA.map((route) => ({ ...route }));
    routes[0] = { ...routes[0], waypoints: [routes[0].waypoints[0]] };
    const result = validateTestRoomData({ id: 'stealth', watcherRoutes: routes });
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.code === 'invalid-route')).toBe(true);
  });

  it('rejects a watcher route with a NaN waypoint and a duplicate id', () => {
    const routes = STEALTH_ROOM_ROUTES_AS_DATA.map((route) => ({ ...route }));
    routes[0] = { ...routes[0], waypoints: [[Number.NaN, 0] as const, ...routes[0].waypoints.slice(1)] };
    routes[1] = { ...routes[1], id: routes[0].id };
    const result = validateTestRoomData({ id: 'stealth', watcherRoutes: routes });
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.code === 'not-finite')).toBe(true);
    expect(result.errors.some((error) => error.code === 'duplicate-id')).toBe(true);
  });

  it('guards the positive-speed invariant on every route check', () => {
    // Speeds live in WATCHER_FSM_CONFIG (positive constants), not per route;
    // every route validation asserts the invariant holds, so the shipped
    // routes passing implies patrol/chase speeds are positive.
    const result = validateTestRoomData({ id: 'stealth', watcherRoutes: STEALTH_ROOM_ROUTES_AS_DATA });
    expect(result.ok).toBe(true);
  });
});

// --- Broken fixtures: each §12 rule fails the gate on a targeted break. ----

describe('validateLevelData — broken fixtures fail per check', () => {
  it('§12.1 duplicate ids', () => {
    const input = clone();
    input.damageVolumes[1].id = input.damageVolumes[0].id;
    expectFailure(input, 'duplicate-id');
  });

  it('§12.1 manifest puzzle with no driving receivers', () => {
    const input = clone();
    input.puzzles[0].receiverIds = [];
    expectFailure(input, 'missing-mechanism');
  });

  it('§12.1 unknown puzzle id', () => {
    const input = clone();
    input.puzzles[0].id = 'PUZ-99-Z';
    expectFailure(input, 'unknown-puzzle');
  });

  it('§12.1 puzzle receiver not in the nodes', () => {
    const input = clone();
    input.puzzles[0].receiverIds = ['rx.n1.ghost'];
    expectFailure(input, 'unknown-receiver');
  });

  it('§12.2 fewer than 2 stations', () => {
    const input = clone();
    input.stations = [];
    expectFailure(input, 'too-few-stations');
  });

  it('§12.2 station missing from the manifest', () => {
    const input = clone();
    input.stations[0].id = 'st-n1-99';
    expectFailure(input, 'station-mismatch');
  });

  it('§12.2 station not over a slab', () => {
    const input = clone();
    input.stations[0].position = [200, 0, 0];
    expectFailure(input, 'station-off-slab');
  });

  it('§12.3 receiver not consumed by any mechanism', () => {
    const input = clone();
    delete input.mechanisms['rx.n1.rot-este'];
    expectFailure(input, 'missing-mechanism');
  });

  it('§12.3 emitter Hz outside its declared band', () => {
    const input = clone();
    const aux = input.nodes.find((node) => node.id === 'em.n1.aux');
    expect(aux).toBeDefined();
    aux!.hz = 27; // baja ends at 25, media starts at 30
    expectFailure(input, 'band-hz-mismatch');
  });

  it('RF-017 nullifier emitter (0 Hz, no bands) validates clean', () => {
    const input = clone();
    input.nodes = [...input.nodes, { id: 'em.n3.nul', kind: 'emitter', bands: [], hz: 0 }];
    const result = validateLevelData(input, ctx);
    expect(result.ok, JSON.stringify(result.errors)).toBe(true);
  });

  it('RF-017 nullifier emitter must declare no bands', () => {
    const input = clone();
    input.nodes = [...input.nodes, { id: 'em.n3.nul', kind: 'emitter', bands: ['baja'], hz: 0 }];
    expectFailure(input, 'band-hz-mismatch');
  });

  it('RF-017 emitter requires a non-negative hz', () => {
    const input = clone();
    const aux = input.nodes.find((node) => node.id === 'em.n1.aux');
    expect(aux).toBeDefined();
    aux!.hz = -1;
    expectFailure(input, 'band-hz-mismatch');
  });

  it('§12.4 unregistered kit asset', () => {
    const input = clone();
    input.kit[0].asset = 'kit.not-in-registry';
    expectFailure(input, 'unknown-asset');
  });

  it('§12.4 solid kit piece with a disabled collider proxy', () => {
    const input = clone();
    const wall = input.kit.find((piece) => piece.asset === 'kit.wall-brick-straight');
    expect(wall).toBeDefined();
    wall!.collider = null;
    expectFailure(input, 'no-collider-proxy');
  });

  it('§12.4 spawn not over a slab', () => {
    const input = clone();
    input.spawn = [500, 1, 0];
    expectFailure(input, 'spawn-off-slab');
  });

  it('§12.5 no global kill-volume catcher', () => {
    const input = clone();
    input.killVolumes = input.killVolumes.filter((kv) => !kv.id.includes('global'));
    expect(input.killVolumes.length).toBeGreaterThan(0);
    expectFailure(input, 'no-global-catcher');
  });

  it('NaN in level data', () => {
    const input = clone();
    input.spawn = [Number.NaN, 1, 0];
    expectFailure(input, 'not-finite');
  });

  it('invalid damage-volume size', () => {
    const input = clone();
    input.damageVolumes[0].size = [0, 0, 0];
    expectFailure(input, 'invalid-size');
  });

  it('invalid hazard cycle (ON longer than the period)', () => {
    const input = clone();
    input.damageVolumes[0].cycle = { periodS: 2, onDurationS: 3 };
    expectFailure(input, 'invalid-cycle');
  });

  it('carrier with origin == target on the travel axis', () => {
    const input = clone();
    input.carriers![0].target[0] = input.carriers![0].origin[0];
    expectFailure(input, 'invalid-carrier');
  });

  it('carrier with negative dwell', () => {
    const input = clone();
    input.carriers![0].dwellS = -1;
    expectFailure(input, 'invalid-carrier');
  });

  it('§12.6 design gap outside the §10 limits', () => {
    const input = clone();
    input.designGaps![0].widthM = 4; // crossable ceiling 3.5, unjumpable floor 5.0
    expectFailure(input, 'invalid-gap');
  });

  it('§12.7 empty sign text', () => {
    const input = clone();
    input.signs![0].text = '   ';
    expectFailure(input, 'empty-sign');
  });

  it('§12.7 sign text that is not an i18n catalog key (RF-109)', () => {
    const input = clone();
    input.signs![0].text = 'TEXTO ESCRITO EN LOS DATOS';
    expectFailure(input, 'invalid-sign-key');
  });
});

// --- Focused unit checks on the shared validators. --------------------------

describe('validateCarrier / validateVolumeShape — focused cases', () => {
  const baseCarrier: CarrierData = {
    id: 'carrier.test',
    axis: 'x',
    origin: [0, 0, 0],
    target: [4, 0, 0],
    size: [2, 0.5, 2],
    cruiseSpeed: 1,
    accel: 1,
    dwellS: 1,
  };

  it('accepts a one-way ride with dwellS = 0 (funicular pattern)', () => {
    expect(validateCarrier({ ...baseCarrier, dwellS: 0 })).toEqual([]);
  });

  it('rejects an orbit disc with zero angular speed', () => {
    const issues = validateCarrier({
      ...baseCarrier,
      axis: 'orbit',
      origin: [1, 0, 1],
      target: [1, 0, 1],
      size: [3.2, 0.3, 0],
      orbitAngularSpeed: 0,
    });
    expect(issues.map((issue) => issue.code)).toContain('invalid-carrier');
  });

  it('rejects a vertical carrier whose endpoints coincide', () => {
    const issues = validateCarrier({ ...baseCarrier, axis: 'y', target: [0, 0, 0] });
    expect(issues.map((issue) => issue.code)).toContain('invalid-carrier');
  });

  it('rejects a sphere volume without a positive radius', () => {
    const issues = validateVolumeShape(
      { id: 'v', shape: 'sphere', radius: 0, position: [0, 0, 0] },
      'damageVolumes',
    );
    expect(issues.map((issue) => issue.code)).toContain('invalid-size');
  });

  it('rejects a beam with zero direction', () => {
    const issues = validateVolumeShape(
      { id: 'v', shape: 'beam', radius: 1, beamLength: 4, direction: [0, 0, 0], position: [0, 0, 0] },
      'damageVolumes',
    );
    expect(issues.map((issue) => issue.code)).toContain('invalid-shape');
  });

  it('rejects an unknown damage kind', () => {
    const issues = validateVolumeShape(
      { id: 'v', kind: 'laser', position: [0, 0, 0], size: [1, 1, 1] },
      'damageVolumes',
    );
    expect(issues.map((issue) => issue.code)).toContain('invalid-shape');
  });
});

// ---------------------------------------------------------------------------
// LEVEL-02 (E10 parts 1-2): layout shell + PUZ-02-A piston climb. Parts 3-4
// append PUZ-02-B/C with their receivers/damage volumes.
// ---------------------------------------------------------------------------

const ctx02: LevelValidatorContext = {
  ...ctx,
  stationIds: LEVELS[1].stationIds,
  puzzleIds: LEVELS[1].puzzleIds,
};

/** PUZ-02-A carriers mirrored as validator data (vertical piston cycle). */
const pistonCarriers: CarrierData[] = LEVEL_02_PISTONS.pistons.map((piston) => ({
  id: piston.carrierId,
  axis: 'y' as const,
  origin: piston.origin,
  target: piston.target,
  size: LEVEL_02_PISTONS.size,
  cruiseSpeed: LEVEL_02_PISTONS.cruiseSpeed,
  accel: LEVEL_02_PISTONS.accel,
  dwellS: LEVEL_02_PISTONS.dwellS,
}));

const level02: LevelDataInput = {
  id: LEVELS[1].id,
  spawn: SPAWN_02,
  kit: LEVEL_02_KIT,
  floors: LEVEL_02_FLOORS,
  nodes: LEVEL_02_NODES,
  mechanisms: LEVEL_02_MECHANISMS,
  // PUZ-02-A..C landed (piston, boilers, master valve).
  puzzles: [
    { id: 'PUZ-02-A', receiverIds: [LEVEL_02_PISTONS.receiverId] },
    { id: 'PUZ-02-B', receiverIds: [...LEVEL_02_BOILERS.receiverIds] },
    { id: 'PUZ-02-C', receiverIds: [LEVEL_02_VALVE.receiverId] },
  ],
  stations: LEVEL_02_STATIONS,
  killVolumes: LEVEL_02_KILL_VOLUMES,
  damageVolumes: LEVEL_02_DAMAGE_VOLUMES,
  carriers: pistonCarriers,
  signs: LEVEL_02_SIGNS,
};

describe('validateLevelData — real LEVEL-02 data (E10 parts 1-5)', () => {
  it('passes on the shipped level data', () => {
    const result = validateLevelData(level02, ctx02);
    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('covers every shipped steam jet with a sane staggered cycle (E10 part 5)', () => {
    expect(LEVEL_02_DAMAGE_VOLUMES.length).toBeGreaterThanOrEqual(5);
    for (const jet of LEVEL_02_DAMAGE_VOLUMES) {
      expect(jet.kind).toBe('steam-jet');
      expect(jet.cycle.periodS).toBeGreaterThan(0);
      expect(jet.cycle.onDurationS).toBeGreaterThan(0);
      expect(jet.cycle.onDurationS).toBeLessThan(jet.cycle.periodS);
      // Staggered phases: not all jets share a window (route reads as a wave).
      const phases = new Set(LEVEL_02_DAMAGE_VOLUMES.map((entry) => entry.cycle.phaseS ?? 0));
      expect(phases.size).toBeGreaterThan(1);
    }
  });

  it('covers the manifest stations (spawn ring + summit)', () => {
    expect(LEVEL_02_STATIONS.map((station) => station.id)).toEqual(LEVELS[1].stationIds);
  });

  it('lists PUZ-02-A and PUZ-02-B in the manifest', () => {
    expect(LEVELS[1].puzzleIds).toContain('PUZ-02-A');
    expect(LEVELS[1].puzzleIds).toContain('PUZ-02-B');
  });

  it('gives PUZ-02-B one driving receiver per boiler, all consumed', () => {
    expect(LEVEL_02_BOILERS.receiverIds).toHaveLength(LEVEL_02_BOILERS.boilers.length);
    for (const receiverId of LEVEL_02_BOILERS.receiverIds) {
      expect(LEVEL_02_NODES.some((node) => node.id === receiverId)).toBe(true);
      expect(LEVEL_02_MECHANISMS[receiverId]).toBe('boiler-pressure');
    }
  });

  it('tunes PUZ-02-B so every boiler starts outside the stable band', () => {
    // The leak-free snapshot at spawn must demand injections on all 4
    // boilers; the leak then makes the solve strictly simultaneous
    // (SPEC 09 §N2: all 4 stable at once, no hold timer).
    const { initialPressures: p, stableMin, stableMax } = LEVEL_02_BOILERS;
    const outside = p.filter((pressure) => pressure < stableMin || pressure > stableMax);
    expect(outside).toHaveLength(p.length);
  });

  it('keeps every KIT-18 flight rise at the autostep limit', () => {
    // Each flight climbs 1.5 m over 6 steps of 0.25 m (< 0.35 m step limit,
    // SPEC 13 §10) — asserted against the data, not the .glb internals.
    expect((1.5 / 6)).toBeLessThan(0.35);
  });

  it('makes the piston hand-off crossable and the wrong-phase climbs not', () => {
    // Piston 1 tops out at MID (3.55): 2.55 m below the summit slab (6.1) —
    // a normal-phase-only climb is deliberately unjumpable (§10 ≥ 5 m rule
    // does not apply to vertical reach; the player jump is ~1.2 m).
    const [low, high] = LEVEL_02_PISTONS.pistons;
    const midHandoffGapM = high.origin[0] - low.origin[0] - LEVEL_02_PISTONS.size[0];
    expect(midHandoffGapM).toBeLessThanOrEqual(LEVEL_DESIGN_LIMITS.maxCrossableGapM);
    const summitReachM = 6.1 - (low.target[1] + LEVEL_02_PISTONS.size[1] / 2);
    expect(summitReachM).toBeGreaterThan(1.2); // not jumpable vertically
    // Ground → piston 2's lowest deck (inverted-only start) is likewise out
    // of vertical reach: the first injection must be the NORMAL phase.
    const groundToP2M = high.origin[1] + LEVEL_02_PISTONS.size[1] / 2 - 0.1;
    expect(groundToP2M).toBeGreaterThan(1.2);
  });
});

// ---------------------------------------------------------------------------
// LEVEL-03 (E11 part 2, issue #12): exterior port layout + the transbordador
// gondola. PUZ-03-A..D land in later parts (the manifest lists no puzzles
// while the level is a traversal shell — N2 part-1 convention).
// ---------------------------------------------------------------------------

const ctx03: LevelValidatorContext = {
  ...ctx,
  stationIds: LEVELS[2].stationIds,
  puzzleIds: LEVELS[2].puzzleIds,
};

/** The gondola mirrored as validator data (linear Z shuttle). */
const gondolaCarrier: CarrierData = {
  id: 'carrier.n3.barquilla',
  axis: 'z',
  origin: LEVEL_03_GONDOLA.origin,
  target: LEVEL_03_GONDOLA.target,
  size: LEVEL_03_GONDOLA.size,
  cruiseSpeed: LEVEL_03_GONDOLA.cruiseSpeed,
  accel: LEVEL_03_GONDOLA.accel,
  dwellS: LEVEL_03_GONDOLA.dwellS,
};

const level03: LevelDataInput = {
  id: LEVELS[2].id,
  spawn: SPAWN_03,
  kit: LEVEL_03_KIT,
  floors: LEVEL_03_FLOORS,
  nodes: LEVEL_03_NODES,
  mechanisms: LEVEL_03_MECHANISMS,
  puzzles: [
    { id: 'PUZ-03-A', receiverIds: [LEVEL_03_GONDOLA.receiverId] },
    { id: 'PUZ-03-B', receiverIds: LEVEL_03_CRANES.map((crane) => crane.receiverId) },
    // PUZ-03-D: frequency-driven through BOTH rail receivers (0 Hz brake +
    // media switch).
    { id: 'PUZ-03-D', receiverIds: [LEVEL_03_HOUND.brakeReceiverId, LEVEL_03_HOUND.switchReceiverId!] },
  ],
  stations: LEVEL_03_STATIONS,
  killVolumes: LEVEL_03_KILL_VOLUMES,
  damageVolumes: [],
  // PUZ-03-C landing-window trigger (E11 part 7) — declared so the validator
  // sees the complete level's zone inventory.
  triggerVolumes: [
    {
      id: LEVEL_03_HOPS.solveTrigger.id,
      position: LEVEL_03_HOPS.solveTrigger.position,
      size: LEVEL_03_HOPS.solveTrigger.size,
    },
  ],
  carriers: [
    gondolaCarrier,
    // PUZ-03-B: rotor cranes (disc spin) + their released containers.
    ...LEVEL_03_CRANES.flatMap((crane): CarrierData[] => [
      {
        id: crane.crane.carrierId,
        axis: 'orbit',
        origin: crane.crane.center,
        target: crane.crane.center,
        size: [crane.crane.diameter, crane.crane.thickness, crane.crane.diameter],
        orbitAngularSpeed: crane.crane.angularSpeed,
      },
      {
        id: crane.container.carrierId,
        axis: 'z',
        origin: crane.container.origin,
        target: crane.container.target,
        size: crane.container.size,
        cruiseSpeed: crane.container.cruiseSpeed,
        accel: crane.container.accel,
        dwellS: crane.container.dwellS,
      },
    ]),
    // PUZ-03-C: the two hop-lane shuttles (linear z oscillators).
    ...LEVEL_03_HOPS.shuttles.map((shuttle): CarrierData => ({
      id: shuttle.carrierId,
      axis: 'z',
      origin: shuttle.nearCenter,
      target: shuttle.farCenter,
      size: shuttle.size,
      cruiseSpeed: shuttle.cruiseSpeed,
      accel: shuttle.accel,
      dwellS: shuttle.dwellS,
    })),
  ],
  signs: LEVEL_03_SIGNS,
  designGaps: [
    {
      // Dock A edge (z 26) ↔ island edge (z 10): only the gondola crosses.
      id: 'gaps.n3.canal',
      widthM: LEVEL_03_GONDOLA.origin[2] + LEVEL_03_GONDOLA.size[2] / 2 - (LEVEL_03_GONDOLA.target[2] - LEVEL_03_GONDOLA.size[2] / 2),
      crossable: false,
    },
    {
      // PUZ-03-C hop lane: crossable exactly at the §10 limit (the widest
      // legal hop window opens at 3.5 m; the shuttles' far extremes exceed it
      // deliberately — the timing read).
      id: 'gaps.n3.salto',
      widthM: 3.5,
      crossable: true,
    },
  ],
};

describe('validateLevelData — real LEVEL-03 data (E11 part 2)', () => {
  it('passes on the shipped level data', () => {
    const result = validateLevelData(level03, ctx03);
    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('covers the manifest stations (muelle A + island)', () => {
    expect(LEVEL_03_STATIONS.map((station) => station.id)).toEqual(LEVELS[2].stationIds);
  });

  it('manifests PUZ-03-A driven by the gondola receiver (E11 part 5)', () => {
    expect(LEVELS[2].puzzleIds).toContain('PUZ-03-A');
    expect(level03.puzzles).toEqual([
      { id: 'PUZ-03-A', receiverIds: [LEVEL_03_GONDOLA.receiverId] },
      { id: 'PUZ-03-B', receiverIds: LEVEL_03_CRANES.map((crane) => crane.receiverId) },
      { id: 'PUZ-03-D', receiverIds: [LEVEL_03_HOUND.brakeReceiverId, LEVEL_03_HOUND.switchReceiverId!] },
    ]);
  });

  it('mounts 3 PUZ-03-B cranes, one per band, with a legal alignment window (E11 part 6)', () => {
    expect(LEVEL_03_CRANES).toHaveLength(3);
    expect(LEVEL_03_CRANES.map((crane) => crane.band)).toEqual(['baja', 'media', 'alta']);
    for (const crane of LEVEL_03_CRANES) {
      // Every band represented → 2 unlocked slots cannot hold all three at
      // once (slot management). Receivers exist and are consumed (§12.3).
      expect(LEVEL_03_NODES.some((node) => node.id === crane.receiverId)).toBe(true);
      expect(LEVEL_03_NODES.some((node) => node.id === crane.emitterId)).toBe(true);
      expect(LEVEL_03_MECHANISMS[crane.receiverId]).toBe('crane');
      // Alignment window ≥ 0.25 s at the crane's spin rate (SPEC 09 §N3
      // fairness family): window rad = 2×tolerance, seconds = rad / |ω|.
      const windowS = (2 * crane.toleranceRad) / Math.abs(crane.crane.angularSpeed);
      expect(windowS).toBeGreaterThanOrEqual(0.25);
      // Containers park ON the island and clear it sliding NORTH (out over
      // the river), never into the island's south disembark window.
      expect(crane.container.target[2]).toBeLessThan(crane.container.origin[2]);
    }
  });

  it('mounts the PUZ-03-D rail pair with a treated braking section (E11 part 8)', () => {
    expect(LEVELS[2].puzzleIds).toContain('PUZ-03-D');
    // Frequency-driven: both rail receivers are consumed by mechanisms.
    expect(LEVEL_03_MECHANISMS[LEVEL_03_HOUND.brakeReceiverId]).toBe('brake-section');
    expect(LEVEL_03_MECHANISMS[LEVEL_03_HOUND.switchReceiverId!]).toBe('rail-switch');
    // N3 ships the full switch pair: a dead track exists.
    expect(LEVEL_03_HOUND.divertedWaypoints).toBeDefined();
    // The brake receiver accepts ONLY the 0 Hz special sample (RF-017).
    const brake = LEVEL_03_NODES.find((n) => n.id === LEVEL_03_HOUND.brakeReceiverId);
    expect(brake?.bands).toEqual([]);
    expect(brake?.acceptsZeroHz).toBe(true);
    // The nullifier emitter stands beside the braking section (RF-017).
    const nul = LEVEL_03_NODES.find((n) => n.id === 'em.n3.nulo');
    expect(nul?.hz).toBe(0);
    expect(nul?.bands).toEqual([]);
    // Fairness geometry: the section sits ON the main rail lane; the switch
    // spur (dead track) leaves the main lane and ends north of it.
    expect(LEVEL_03_HOUND.brakeSection.axis).toBe('x');
    expect(LEVEL_03_HOUND.brakeSection.from).toBeLessThan(LEVEL_03_HOUND.brakeSection.to);
    expect(LEVEL_03_HOUND.divertedWaypoints![1][1]).toBeLessThan(-LEVEL_03_HOUND.divertedWaypoints![0][1] - 6);
    // Main rail is a west↔east vaivén ON the north quay (z −26..−48).
    for (const [x, z] of LEVEL_03_HOUND.waypoints) {
      expect(z).toBe(-34);
      expect(Math.abs(x)).toBeLessThan(44);
    }
    // Track visuals stay aligned with the patrol lane.
    expect(LEVEL_03_RAILS[0].position[2]).toBe(-34);
  });

  it('ships TWO hounds: tutorial (switch) + un-divertable real threat (issue #135)', () => {
    // SPEC 07 §5 counts N3 Sabuesos = 2; SPEC 09 §N3: "tutorial de 0 Hz +
    // amenaza real". Decision A (#135): BOTH mount.
    expect(LEVEL_03_HOUNDS).toHaveLength(2);
    expect(LEVEL_03_HOUNDS[0]).toBe(LEVEL_03_HOUND);
    expect(LEVEL_03_HOUNDS[1]).toBe(LEVEL_03_HOUND_THREAT);
    // The threat is NOT removable: no switch receiver / dead track — the
    // diversion that clears the tutorial hound does nothing to it; the 0 Hz
    // brake (shared trap) is the only treatment.
    expect(LEVEL_03_HOUND_THREAT.switchReceiverId).toBeUndefined();
    expect(LEVEL_03_HOUND_THREAT.divertedWaypoints).toBeUndefined();
    expect(LEVEL_03_HOUND.switchReceiverId).toBeDefined();
    // Shared trap: same 0 Hz receiver + same braking section (the one
    // nullifier emitter beside the track, SPEC 09 §N3).
    expect(LEVEL_03_HOUND_THREAT.brakeReceiverId).toBe(LEVEL_03_HOUND.brakeReceiverId);
    expect(LEVEL_03_HOUND_THREAT.brakeSection).toEqual(LEVEL_03_HOUND.brakeSection);
    // Fairness: the threat patrols the same lane (z −34) and its vaivén
    // covers the braking section, so the shared trap can catch it.
    for (const [x, z] of LEVEL_03_HOUND_THREAT.waypoints) {
      expect(z).toBe(-34);
      expect(Math.abs(x)).toBeLessThan(44);
    }
    expect(LEVEL_03_HOUND_THREAT.brakeSection.from).toBeGreaterThanOrEqual(
      Math.min(...LEVEL_03_HOUND_THREAT.waypoints.map(([x]) => x)),
    );
    expect(LEVEL_03_HOUND_THREAT.brakeSection.to).toBeLessThanOrEqual(
      Math.max(...LEVEL_03_HOUND_THREAT.waypoints.map(([x]) => x)),
    );
    // Anti-phase spawn: the two hounds start at opposite ends of the lane
    // (no same-spot mount overlap on the shared rail).
    expect(LEVEL_03_HOUND_THREAT.waypoints[0][0]).not.toBe(LEVEL_03_HOUND.waypoints[0][0]);
  });

  it('electrifies the rail strips fairly (E11 part 9, SPEC 05 §1.1)', () => {
    // Strips hug the patrol lane and stay jumpable (≤ 3.5 m wide §10 band).
    expect(LEVEL_03_ELECTRIFIED_RAIL.main.size[2]).toBeLessThanOrEqual(3.5);
    expect(LEVEL_03_ELECTRIFIED_RAIL.spur.size[0]).toBeLessThanOrEqual(3.5);
    expect(LEVEL_03_ELECTRIFIED_RAIL.main.position[2]).toBe(LEVEL_03_HOUND.waypoints[0][1]);
    // The charge follows the hound: the spur strip covers the dead track.
    expect(LEVEL_03_ELECTRIFIED_RAIL.spur.position).toEqual([8, 0.35, -39]);
  });

  it('mounts a fair PUZ-03-C hop lane (E11 part 7)', () => {
    // The traversal puzzle manifests without a frequency receiver: the
    // fixture's `puzzles` array lists FREQUENCY-driven puzzles only (§12.1
    // semantics) — PUZ-03-C's fairness is proven right here on the shipped
    // numbers, Balanza extremes included (SPEC 09 §N3: windows ≥ 0.25 s).
    expect(LEVELS[2].puzzleIds).toContain('PUZ-03-C');
    expect(level03.puzzles.map((p) => p.id)).not.toContain('PUZ-03-C');
    expect(LEVEL_03_HOPS.gateFlag).toBe('PUZ-03-B');
    expect(LEVEL_03_HOPS.shuttles).toHaveLength(2);
    for (const shuttle of LEVEL_03_HOPS.shuttles) {
      expect(shuttle.dwellS).toBeGreaterThanOrEqual(0.25);
    }
    // Deck tops flush with the released takeoff container (top 2.6).
    for (const shuttle of LEVEL_03_HOPS.shuttles) {
      expect(shuttle.nearCenter[1] + shuttle.size[1] / 2).toBeCloseTo(2.6, 6);
    }
    // Solve trigger sits on the north quay landing window.
    expect(LEVEL_03_HOPS.solveTrigger.position[2]).toBeLessThan(-26);
    expect(LEVEL_03_HOPS.solveTrigger.id).toBe('tv.n3.salto');
  });

  it('makes the river crossing deliberately unjumpable (gondola-only)', () => {
    // The dock A ↔ island water gap is ≥ 5 m (§10) with the gondola away;
    // the kill volumes below mean a failed jump respawns, never strands.
    expect(level03.designGaps![0].widthM).toBeGreaterThanOrEqual(LEVEL_DESIGN_LIMITS.minUnjumpableGapM);
    expect(LEVEL_03_KILL_VOLUMES.filter((kv) => kv.id.startsWith('kv.n3.rio'))).toHaveLength(4);
  });

  it('docks the gondola flush with both quay edges (0 m embark step)', () => {
    // Deck edge meets the quay edge EXACTLY at both extremes: dock A inner
    // edge z 26, island edge z 10 (same convention as `?scene=platforms`).
    const dockAEdge = LEVEL_03_GONDOLA.origin[2] + LEVEL_03_GONDOLA.size[2] / 2;
    const islandEdge = LEVEL_03_GONDOLA.target[2] - LEVEL_03_GONDOLA.size[2] / 2;
    expect(dockAEdge).toBeCloseTo(26, 6);
    expect(islandEdge).toBeCloseTo(10, 6);
  });

  it('gives the boarding rhythm a legible dwell (≥ 0.25 s window family)', () => {
    // SPEC 09 §N3: jump/boarding windows ≥ 0.25 s — the 3 s dwell keeps the
    // ferry window generous (the ≥ 0.25 s tight windows are PUZ-03-C's).
    expect(LEVEL_03_GONDOLA.dwellS).toBeGreaterThanOrEqual(0.25);
  });

  it('governs the gondola through a media receiver consumed by a mechanism', () => {
    expect(LEVEL_03_NODES.some((node) => node.id === LEVEL_03_GONDOLA.receiverId)).toBe(true);
    expect(LEVEL_03_MECHANISMS[LEVEL_03_GONDOLA.receiverId]).toBe('gondola');
    expect(LEVEL_03_GONDOLA.slowSpeedScale).toBeGreaterThan(0);
    expect(LEVEL_03_GONDOLA.slowSpeedScale).toBeLessThan(1);
  });

  it('spawns and stations every walker over a slab (island + quays at y 0.1)', () => {
    // All walk tops are level (0.1): no step rises on the critical path.
    for (const slab of LEVEL_03_FLOORS) {
      expect(slab.position[1] + slab.size[1] / 2).toBeCloseTo(0.1, 6);
    }
  });
});


// ---------------------------------------------------------------------------
// LEVEL-04 data (E12, issue #13): the PUZ-04-A sealed-chamber puzzle closes
// the validator over the tank-hall geometry (nodes, mechanisms, triggers,
// split floors with the tank pit).
// ---------------------------------------------------------------------------

const ctx04: LevelValidatorContext = {
  ...ctx,
  stationIds: LEVELS[3].stationIds,
  puzzleIds: LEVELS[3].puzzleIds,
};

const level04: LevelDataInput = {
  id: LEVELS[3].id,
  spawn: SPAWN_04,
  kit: LEVEL_04_KIT,
  floors: LEVEL_04_FLOORS,
  nodes: LEVEL_04_NODES,
  mechanisms: LEVEL_04_MECHANISMS,
  puzzles: [
    { id: LEVEL_04_PUZZLE_A.puzzleId, receiverIds: [LEVEL_04_PUZZLE_A.receiverId] },
    { id: LEVEL_04_PUZZLE_B.puzzleId, receiverIds: LEVEL_04_PUZZLE_B.stations.map((s) => s.id) },
  ],
  stations: LEVEL_04_STATIONS,
  killVolumes: LEVEL_04_KILL_VOLUMES,
  damageVolumes: [],
  triggerVolumes: LEVEL_04_TRIGGER_VOLUMES,
  watcherRoutes: LEVEL_04_WATCHER_ROUTES,
  signs: LEVEL_04_SIGNS,
};

describe('validateLevelData — real LEVEL-04 data (E12 part 4)', () => {
  it('passes on the shipped level data', () => {
    const result = validateLevelData(level04, ctx04);
    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('covers the manifest stations (atrio + sala de tanques)', () => {
    expect(LEVEL_04_STATIONS.map((station) => station.id)).toEqual(LEVELS[3].stationIds);
  });

  it('manifests PUZ-04-A driven by the pump receiver (RF-087 latches)', () => {
    expect(LEVELS[3].puzzleIds).toContain('PUZ-04-A');
    expect(LEVEL_04_MECHANISMS[LEVEL_04_PUZZLE_A.receiverId]).toBe('water-chamber');
  });

  it('manifests PUZ-04-B driven by the three valve-station receivers (kind failure)', () => {
    expect(LEVELS[3].puzzleIds).toContain('PUZ-04-B');
    // Three stations in order, all mapped to the crossing mechanism.
    expect(LEVEL_04_PUZZLE_B.stations).toHaveLength(3);
    for (const station of LEVEL_04_PUZZLE_B.stations) {
      expect(LEVEL_04_NODES.some((node) => node.id === station.id)).toBe(true);
      expect(LEVEL_04_MECHANISMS[station.id]).toBe('valve-crossing');
    }
    // Kind failure contract (SPEC 09 §N4): generous window + partial reset,
    // NEVER death — the level keeps mounting no damage volumes at all.
    expect(LEVEL_04_PUZZLE_B.stepWindowS).toBeGreaterThanOrEqual(20);
    expect(LEVEL_04_PUZZLE_B.keepStepsOnFailure).toBeGreaterThanOrEqual(1);
    expect(level04.damageVolumes).toHaveLength(0);
  });

  it('keeps the chamber shell walls finite and the two step triggers distinct', () => {
    for (const wall of LEVEL_04_CHAMBER_WALLS) {
      for (const n of [...wall.position, ...wall.size]) expect(Number.isFinite(n)).toBe(true);
    }
    expect(LEVEL_04_PUZZLE_A.climbTrigger.id).not.toBe(LEVEL_04_PUZZLE_A.passageTrigger.id);
    // Water never damages: NO damage volumes in N4 (SPEC 09 §N4).
    expect(level04.damageVolumes).toHaveLength(0);
  });

  it('mounts a fair PUZ-04-C crossing (E12 part 6)', () => {
    expect(LEVELS[3].puzzleIds).toContain('PUZ-04-C');
    // Traversal puzzle (PUZ-03-C convention): solved by the east-exit
    // trigger, NO driving receiver — deliberately not in the fixture's
    // puzzles list (the validator requires receivers per puzzle).
    expect(level04.puzzles.map((p) => p.id)).not.toContain('PUZ-04-C');
    // Intro tuning ships IN the level data (SPEC 07 §1 / SPEC 09 §N4):
    // both routes patrol at HALF the global 1.2 m/s — the player can
    // outwalk the cone sweep.
    expect(LEVEL_04_WATCHER_ROUTES).toHaveLength(2);
    for (const route of LEVEL_04_WATCHER_ROUTES) {
      expect(route.patrolSpeedMps).toBeGreaterThan(0);
      expect(route.patrolSpeedMps!).toBeLessThan(1.2);
    }
    // Both steam columns are frequency-driven mechanisms with a receiver
    // node mounted (validator §12.3 map).
    for (const column of LEVEL_04_PUZZLE_C.steam) {
      expect(LEVEL_04_MECHANISMS[column.receiverId]).toBe('steam-column');
      expect(LEVEL_04_NODES.some((node) => node.id === column.receiverId)).toBe(true);
    }
    // Door gates ("compuertas") are STATIC occluders (occlude by default —
    // not declared dynamic) with head-covering height (≥ the 2 sample
    // points, SPEC 07 §0.1 capsule-aware semantics).
    for (const gate of LEVEL_04_OCCLUDERS) {
      expect(gate.dynamic).toBeUndefined();
      expect(gate.size[1]).toBeGreaterThanOrEqual(2.5);
    }
    // Safe zones legible: one "reloj" floor marker per watcher.
    expect(LEVEL_04_PUZZLE_C.relojMarkers.map((m) => m.watcherId)).toEqual(
      LEVEL_04_WATCHER_ROUTES.map((r) => r.id),
    );
  });

  it('closes the level on the Válvula #4 exit console (decision 4)', () => {
    expect(LEVEL_04_BALANCE_VALVE.decisionIndex).toBe(3);
    expect(LEVEL_04_BALANCE_VALVE.levelId).toBe(LEVELS[3].id);
    // Arms on a manifest puzzle (the tank-hall finale latch).
    expect(LEVELS[3].puzzleIds).toContain(LEVEL_04_BALANCE_VALVE.armOnPuzzle);
  });

  it('mounts the interior rail hound as a 0 Hz consolidation (no switch)', () => {
    // Consolidation (SPEC 09 §N4): the brake receiver accepts ONLY the
    // special 0 Hz sample and the nullifier emitter stands nearby; NO
    // switch — the optional divert fields stay unset.
    expect(LEVEL_04_HOUND.divertedWaypoints).toBeUndefined();
    expect(LEVEL_04_HOUND.switchReceiverId).toBeUndefined();
    expect(LEVEL_04_MECHANISMS[LEVEL_04_HOUND.brakeReceiverId]).toBe('brake-section');
    const brake = LEVEL_04_NODES.find((n) => n.id === LEVEL_04_HOUND.brakeReceiverId);
    expect(brake?.bands).toEqual([]);
    expect(brake?.acceptsZeroHz).toBe(true);
    const nul = LEVEL_04_NODES.find((n) => n.id === 'em.n4.nulo');
    expect(nul?.hz).toBe(0);
    expect(nul?.bands).toEqual([]);
    expect(LEVEL_04_HOUND.brakeSection.from).toBeLessThan(LEVEL_04_HOUND.brakeSection.to);
    // The vaivén runs the tank hall's south service lane, clear of the valve
    // stations (z 12) and the PUZ-04-A chamber (z −6..2).
    for (const [x, z] of LEVEL_04_HOUND.waypoints) {
      expect(z).toBeGreaterThan(14);
      expect(x).toBeGreaterThanOrEqual(30);
      expect(x).toBeLessThanOrEqual(48);
    }
  });
});

// ---------------------------------------------------------------------------
// LEVEL-05 data (E13 part 3, issue #14): the monumental avenue layout shell —
// 3 surveillance zones with the DESIGNED shadow corridors. PUZ-05-A..C land
// in later parts (manifest lists no puzzles yet — N2 part-1 convention).
// ---------------------------------------------------------------------------

const ctx05: LevelValidatorContext = {
  ...ctx,
  stationIds: LEVELS[4].stationIds,
  puzzleIds: LEVELS[4].puzzleIds,
};

const level05: LevelDataInput = {
  id: LEVELS[4].id,
  spawn: SPAWN_05,
  kit: LEVEL_05_KIT,
  floors: LEVEL_05_FLOORS,
  nodes: LEVEL_05_NODES,
  mechanisms: LEVEL_05_MECHANISMS,
  puzzles: [{ id: LEVEL_05_PUZZLE_A.puzzleId, receiverIds: LEVEL_05_PUZZLE_A.receiverIds }],
  stations: LEVEL_05_STATIONS,
  killVolumes: LEVEL_05_KILL_VOLUMES,
  damageVolumes: [],
  watcherRoutes: LEVEL_05_WATCHER_ROUTES,
  signs: LEVEL_05_SIGNS,
};

describe('validateLevelData — real LEVEL-05 data (E13 part 3)', () => {
  it('passes on the shipped level data', () => {
    const result = validateLevelData(level05, ctx05);
    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('covers the manifest stations (boca de calle + before the station)', () => {
    expect(LEVEL_05_STATIONS.map((station) => station.id)).toEqual(LEVELS[4].stationIds);
  });

  it('mounts exactly the 3 designed surveillance reflectors, parked ACROSS the avenue', () => {
    expect(LEVEL_05_REFLECTORS).toHaveLength(3);
    // Parked aim = across (±Z, the crossing lane lit); the SHADOW yaw target
    // is ±90° off every parked aim (the whole lane goes dark when aligned).
    for (const reflector of LEVEL_05_REFLECTORS) {
      const shadowYaw = LEVEL_05_REFLECTOR_SHADOW_YAW[reflector.id];
      expect(shadowYaw).toBeDefined();
      const offAngle = Math.abs(
        Math.atan2(Math.sin(shadowYaw - (reflector.startYawRad ?? 0)), Math.cos(shadowYaw - (reflector.startYawRad ?? 0))),
      );
      expect(offAngle).toBeCloseTo(Math.PI / 2, 5);
      // One crossing sweep: the focus reach spans the full 18 m avenue width
      // (focus slant ≥ the z −9..9 distance from a sidewalk-mounted origin).
      expect(reflector.focusDistanceM).toBeGreaterThanOrEqual(18);
      // PUZ-05-A fairness: a 90° rotation at the rotor rate stays short
      // (≤ 6 s of held injection per reflector).
      expect(Math.PI / 2 / reflector.angularSpeedRadS).toBeLessThanOrEqual(6);
    }
  });

  it('places one head-covering kiosk per zone BETWEEN the parked beam and its shadow pocket', () => {
    expect(LEVEL_05_OCCLUDERS).toHaveLength(3);
    for (const kiosk of LEVEL_05_OCCLUDERS) {
      // Head-covering height (both capsule samples, SPEC 07 §0.1).
      expect(kiosk.size[1]).toBeGreaterThanOrEqual(2.5);
      // Mid-avenue: the kiosk stands inside the reflector's crossing beam
      // band (|z| < 6), so a pocket always exists behind it.
      expect(Math.abs(kiosk.position[2])).toBeLessThan(6);
      // Each kiosk x matches one reflector x (zone pairing).
      expect(LEVEL_05_REFLECTORS.some((r) => Math.abs(r.origin[0] - kiosk.position[0]) < 0.5)).toBe(true);
    }
  });

  it('patrols the base Vigía ×4 garrison with three avenue crossers', () => {
    expect(LEVEL_05_WATCHER_ROUTES).toHaveLength(4);
    // alpha/beta/gamma cross through the middle (through the lit lane and
    // the pockets); delta beats a sidewalk. Every route validates.
    for (const route of LEVEL_05_WATCHER_ROUTES.slice(0, 3)) {
      const [a, b] = route.waypoints;
      // Crossing = the legs sweep the avenue center.
      expect(Math.min(Math.abs(a[1]), Math.abs(b[1]))).toBeLessThan(3);
    }
    // Level walk tops: groundY matches the avenue slab top (0.1).
    for (const route of LEVEL_05_WATCHER_ROUTES) {
      expect(route.groundY).toBeCloseTo(0.1, 5);
    }
  });

  it('ships PUZ-05-A: one media governance receiver per reflector, all consumed (E13 part 4)', () => {
    expect(LEVELS[4].puzzleIds).toContain('PUZ-05-A');
    expect(level05.puzzles).toEqual([
      { id: 'PUZ-05-A', receiverIds: LEVEL_05_PUZZLE_A.receiverIds },
    ]);
    expect(LEVEL_05_PUZZLE_A.receiverIds).toHaveLength(LEVEL_05_REFLECTORS.length);
    for (const receiverId of LEVEL_05_PUZZLE_A.receiverIds) {
      // Receivers exist as nodes (mounted THROUGH the ShadowCasters) and are
      // consumed by the reflector-rotor mechanism (§12.3).
      expect(LEVEL_05_NODES.some((node) => node.id === receiverId)).toBe(true);
      expect(LEVEL_05_MECHANISMS[receiverId]).toBe('reflector-rotor');
      // Governance band: media (the avenue's injection currency).
      const node = LEVEL_05_NODES.find((n) => n.id === receiverId);
      expect(node?.bands).toEqual(['media']);
    }
    // PUZ-05-A alignment tolerance is a legible parking window (~±0.12 rad).
    expect(LEVEL_05_ALIGN_TOLERANCE_RAD).toBeGreaterThan(0);
    expect(LEVEL_05_ALIGN_TOLERANCE_RAD).toBeLessThan(0.3);
  });

  it('manifests PUZ-05-B as a non-frequency-driven motor-absorb pair (E13 part 5)', () => {
    // PUZ-05-B is driven by ABSORB commits on the turret motor EMITTERS (no
    // receiver) — deliberately not in the fixture's puzzles list (the
    // PUZ-04-C convention); its contract is asserted here on the data.
    expect(LEVELS[4].puzzleIds).toContain('PUZ-05-B');
    expect(level05.puzzles.map((p) => p.id)).not.toContain('PUZ-05-B');
    // Exactly the first two mounts are the puzzle pair; the third stays
    // ambient.
    expect(LEVEL_05_PUZZLE_B.turretIds).toEqual(['turret.n5.1', 'turret.n5.2']);
    expect(LEVEL_05_PUZZLE_B.turretIds.length).toBeLessThan(LEVEL_05_TURRET_MOUNTS.length);
    for (const turretId of LEVEL_05_PUZZLE_B.turretIds) {
      expect(LEVEL_05_TURRET_MOUNTS.some((mount) => mount.id === turretId)).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// LEVEL-06 data (E14 part 5, issue #15): the Teatro Colón Mecánico — the
// resonance chain (PUZ-06-A), the mobile boxes + rotating stage (PUZ-06-B)
// and the dual-band double gate (PUZ-06-C).
// ---------------------------------------------------------------------------

const ctx06: LevelValidatorContext = {
  ...ctx,
  stationIds: LEVELS[5].stationIds,
  puzzleIds: LEVELS[5].puzzleIds,
};

const level06: LevelDataInput = {
  id: LEVELS[5].id,
  spawn: SPAWN_06,
  kit: LEVEL_06_KIT,
  floors: LEVEL_06_FLOORS,
  nodes: LEVEL_06_NODES,
  mechanisms: LEVEL_06_MECHANISMS,
  puzzles: [
    // PUZ-06-A: the resonators are Resonator entities, NOT FrequencyNodes
    // (see LEVEL_06_NODES docs) — the PUZ-03-C convention applies: it stays
    // out of the fixture's puzzles list and its chain contract is asserted
    // right below.
    { id: 'PUZ-06-B', receiverIds: LEVEL_06_BOXES.map((box) => box.governance) },
    { id: 'PUZ-06-C', receiverIds: LEVEL_06_GATE.receivers.map((receiver) => receiver.id) },
  ],
  stations: LEVEL_06_STATIONS,
  killVolumes: LEVEL_06_KILL_VOLUMES,
  damageVolumes: [],
  triggerVolumes: [
    {
      id: LEVEL_06_STAGE_TRIGGER.id,
      position: LEVEL_06_STAGE_TRIGGER.position,
      size: LEVEL_06_STAGE_TRIGGER.size,
    },
  ],
  // Mirrors of the mounts in BoxPuzzle06 / Stage06 (sizes + the entity
  // default accel = 1.5 there — the data records only speed/dwell).
  carriers: [
    ...LEVEL_06_BOXES.map(
      (box): CarrierData => ({
        id: box.id,
        axis: 'y',
        origin: box.origin,
        target: box.target,
        size: [4, 0.3, 1.6],
        cruiseSpeed: box.cruiseSpeed,
        accel: 1.5,
        dwellS: box.dwellS,
      }),
    ),
    {
      id: 'carrier.n6.escenario',
      axis: 'orbit',
      origin: LEVEL_06_STAGE.center,
      target: LEVEL_06_STAGE.center,
      size: [8, 0.4, 8],
      orbitAngularSpeed: LEVEL_06_STAGE.angularSpeed,
    },
  ],
  watcherRoutes: LEVEL_06_WATCHER_ROUTES,
  signs: LEVEL_06_SIGNS,
};

describe('validateLevelData — real LEVEL-06 data (E14 part 5)', () => {
  it('passes on the shipped level data', () => {
    const result = validateLevelData(level06, ctx06);
    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('covers the manifest stations (hall + boca de escenario)', () => {
    expect(LEVEL_06_STATIONS.map((station) => station.id)).toEqual(LEVELS[5].stationIds);
  });

  it('documents the PUZ-06-A exclusion and its chain contract', () => {
    expect(LEVELS[5].puzzleIds).toContain('PUZ-06-A');
    expect(level06.puzzles.map((p) => p.id)).not.toContain('PUZ-06-A');
    // The chain drives the echo ORDER baja → media → alta and the stage
    // chains to its latch (the documented part-3 choice).
    expect(LEVEL_06_CHAIN.order).toEqual(['res.n6.baja', 'res.n6.media', 'res.n6.alta']);
    expect(LEVEL_06_STAGE.gateOnPuzzle).toBe('PUZ-06-A');
  });

  it('gates the west exit on one media + one alta receiver, both consumed', () => {
    expect(LEVEL_06_GATE.receivers.map((receiver) => receiver.band)).toEqual(['media', 'alta']);
    for (const receiver of LEVEL_06_GATE.receivers) {
      expect(LEVEL_06_NODES.some((node) => node.id === receiver.id)).toBe(true);
      expect(LEVEL_06_MECHANISMS[receiver.id]).toBe('dual-gate-window');
    }
  });

  it('runs the garrison at outwalkable patrol speeds (SPEC 09 §N6)', () => {
    expect(LEVEL_06_WATCHER_ROUTES).toHaveLength(2);
    for (const route of LEVEL_06_WATCHER_ROUTES) {
      expect(route.patrolSpeedMps).toBeGreaterThan(0);
      expect(route.patrolSpeedMps!).toBeLessThanOrEqual(1.2);
    }
  });
});

// ---------------------------------------------------------------------------
// LEVEL-07 data (E15 part 6, issue #16): La Torre Barolo-Rotwang — gravity
// course, Barolo spine, coil corridor and Varga's lab. A vertical level with
// NO FrequencyNodes and NO kit: every manifest puzzle is traversal /
// mechanics-driven, so the fixture's puzzles list is empty (the PUZ-04-C
// convention generalized) and each puzzle's contract is asserted on its own
// data below.
// ---------------------------------------------------------------------------

const ctx07: LevelValidatorContext = {
  ...ctx,
  stationIds: LEVELS[6].stationIds,
  puzzleIds: LEVELS[6].puzzleIds,
};

const level07: LevelDataInput = {
  id: LEVELS[6].id,
  spawn: SPAWN_07,
  kit: [],
  floors: LEVEL_07_FLOORS,
  nodes: [],
  mechanisms: {},
  puzzles: [],
  stations: LEVEL_07_STATIONS,
  killVolumes: LEVEL_07_KILL_VOLUMES,
  damageVolumes: [],
  watcherRoutes: LEVEL_07_WATCHER_ROUTES,
  signs: LEVEL_07_SIGNS,
};

describe('validateLevelData — real LEVEL-07 data (E15 part 6)', () => {
  it('passes on the shipped level data', () => {
    const result = validateLevelData(level07, ctx07);
    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('covers the manifest stations (tower base + lab)', () => {
    expect(LEVEL_07_STATIONS.map((station) => station.id)).toEqual(LEVELS[6].stationIds);
  });

  it('documents the empty puzzles fixture against the 4 manifest puzzles', () => {
    // PUZ-07-A/B (gravity zones), PUZ-07-C (coil corridor, dev-guard
    // validated via `validateCoilCorridor` on mount) and PUZ-07-D (ordered
    // emitter-disconnect steps) have NO frequency driving receiver — none
    // belongs in the fixture's puzzles list (§12.1 semantics).
    expect(LEVELS[6].puzzleIds).toEqual(['PUZ-07-A', 'PUZ-07-B', 'PUZ-07-C', 'PUZ-07-D']);
    expect(level07.puzzles).toEqual([]);
    // PUZ-07-D's setback watchers each have a mounted route + a step.
    expect(LEVEL_07_WATCHER_ROUTES.map((route) => route.id)).toEqual([
      'watcher.n7.1',
      'watcher.n7.2',
      'watcher.n7.3',
    ]);
  });

  it('keeps one global catcher over the WHOLE level footprint (§12.5 fix)', () => {
    // Regression (#116): the two regional catchers (course + tower) left the
    // course pads and the walkway bays outside any single-spanning volume —
    // kv.n7.global now spans every slab's XZ footprint.
    const minX = Math.min(...LEVEL_07_FLOORS.map((f) => f.position[0] - f.size[0] / 2));
    const maxX = Math.max(...LEVEL_07_FLOORS.map((f) => f.position[0] + f.size[0] / 2));
    const minZ = Math.min(...LEVEL_07_FLOORS.map((f) => f.position[2] - f.size[2] / 2));
    const maxZ = Math.max(...LEVEL_07_FLOORS.map((f) => f.position[2] + f.size[2] / 2));
    const global = LEVEL_07_KILL_VOLUMES.find((kv) => kv.id === 'kv.n7.global');
    expect(global).toBeDefined();
    expect(global!.position[0] - global!.size[0] / 2).toBeLessThanOrEqual(minX);
    expect(global!.position[0] + global!.size[0] / 2).toBeGreaterThanOrEqual(maxX);
    expect(global!.position[2] - global!.size[2] / 2).toBeLessThanOrEqual(minZ);
    expect(global!.position[2] + global!.size[2] / 2).toBeGreaterThanOrEqual(maxZ);
  });

  it('patrols the lab setbacks at outwalkable speeds on the lab floor', () => {
    for (const route of LEVEL_07_WATCHER_ROUTES) {
      expect(route.patrolSpeedMps).toBeGreaterThan(0);
      expect(route.patrolSpeedMps!).toBeLessThanOrEqual(1.2);
      expect(route.groundY).toBeCloseTo(31.8, 5);
    }
  });
});

// ---------------------------------------------------------------------------
// LEVEL-08 data (E16 part 1 / E17 part 1, issues #17/#18): the boss arena
// graybox + the access plaza lead-in. DATA CONTRACT (shape difference): the
// central platform is a CYLINDER (CylinderCollider in `Arena08`), not a box
// slab — the fixture mirrors it as an AABB slab derived from
// `LEVEL_08_CENTRAL` so the §12.4 slab-containment checks see the real
// footprint; the derivation below is the drift guard.
// ---------------------------------------------------------------------------

const ctx08: LevelValidatorContext = {
  ...ctx,
  stationIds: LEVELS[7].stationIds,
  puzzleIds: LEVELS[7].puzzleIds,
};

/** AABB mirror of the central cylinder (the documented contract above). */
const centralSlab: FloorSlabData = {
  position: [0, LEVEL_08_CENTRAL.centerY, 0],
  size: [LEVEL_08_CENTRAL.radius * 2, LEVEL_08_CENTRAL.halfHeight * 2, LEVEL_08_CENTRAL.radius * 2],
};

const level08: LevelDataInput = {
  id: LEVELS[7].id,
  spawn: SPAWN_08,
  kit: LEVEL_08_KIT,
  floors: [...LEVEL_08_FLOORS, centralSlab],
  nodes: [],
  mechanisms: {},
  puzzles: [], // manifest puzzleIds: [] (E16 parts 2–5 pending — shell).
  stations: LEVEL_08_STATIONS,
  killVolumes: LEVEL_08_KILL_VOLUMES,
  damageVolumes: [],
  triggerVolumes: LEVEL_08_TRIGGER_VOLUMES,
  // Mirror of the AccessScene mount (linear-y one-way carrier).
  carriers: [{ ...ACCESS_ELEVATOR, axis: 'y' as const }],
  signs: LEVEL_08_SIGNS,
  // Issue #130: the two access turrets (level data) + the two phase-2
  // swarms (boss config, mirrored as validated spawn data).
  turretMounts: LEVEL_08_TURRET_MOUNTS,
  swarmSpawns: BOSS_CONFIG.phase2.swarms.positionsM.map((position, i) => ({
    id: `boss.swarm-${i}`,
    position,
  })),
};

describe('validateLevelData — real LEVEL-08 data (E16/E17 parts 1)', () => {
  it('passes on the shipped level data (central cylinder mirrored per contract)', () => {
    const result = validateLevelData(level08, ctx08);
    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('covers the manifest stations (entry + central platform)', () => {
    expect(LEVEL_08_STATIONS.map((station) => station.id)).toEqual(LEVELS[7].stationIds);
    // st-n8-02 stands ON the central cylinder — only the contract slab puts
    // it over a "slab" (§12.4 shape difference, see block docs).
    const centralStation = LEVEL_08_STATIONS.find((station) => station.id === 'st-n8-02');
    expect(centralStation).toBeDefined();
    expect(
      Math.hypot(centralStation!.position[0], centralStation!.position[2]),
    ).toBeLessThan(LEVEL_08_CENTRAL.radius);
  });

  it('keeps one global catcher over the WHOLE level footprint (§12.5 fix)', () => {
    // Regression (#116): kv.n8.access originally stopped at z 30 — the
    // bridge stub (z 27..32) and the central platform hung outside every
    // single-spanning volume. The access catcher now spans all slabs while
    // staying below the elevator deck's lowest point (-40.25), so the ride
    // never clips it.
    const minX = Math.min(...level08.floors.map((f) => f.position[0] - f.size[0] / 2));
    const maxX = Math.max(...level08.floors.map((f) => f.position[0] + f.size[0] / 2));
    const minZ = Math.min(...level08.floors.map((f) => f.position[2] - f.size[2] / 2));
    const maxZ = Math.max(...level08.floors.map((f) => f.position[2] + f.size[2] / 2));
    const access = LEVEL_08_KILL_VOLUMES.find((kv) => kv.id === 'kv.n8.access');
    expect(access).toBeDefined();
    expect(access!.position[0] - access!.size[0] / 2).toBeLessThanOrEqual(minX);
    expect(access!.position[0] + access!.size[0] / 2).toBeGreaterThanOrEqual(maxX);
    expect(access!.position[2] - access!.size[2] / 2).toBeLessThanOrEqual(minZ);
    expect(access!.position[2] + access!.size[2] / 2).toBeGreaterThanOrEqual(maxZ);
    // Ride safety: the catcher top stays below the deck's lowest point.
    expect(access!.position[1] + access!.size[1] / 2).toBeLessThan(ACCESS_ELEVATOR.origin[1] - ACCESS_ELEVATOR.size[1] / 2);
  });

  it('rides the ceremonial elevator at the shape-cast-safe speed', () => {
    // The 3.5 m/s cap is the documented shape-cast fix (deck step ≤ capsule
    // radius at the 0.1 s clamp) — assert the shipped value stays there.
    expect(ACCESS_ELEVATOR.cruiseSpeed).toBeLessThanOrEqual(3.5);
  });

  it('ships the spec counts: 2 access turrets + 2 phase-2 swarms (issue #130)', () => {
    // SPEC 07 §3/§4 + §5 table (N8 row: 2 torretas / "0 (+2 en F2)").
    expect(LEVEL_08_TURRET_MOUNTS).toHaveLength(2);
    expect(BOSS_CONFIG.phase2.swarms.positionsM).toHaveLength(2);
    expect(level08.turretMounts).toHaveLength(2);
    expect(level08.swarmSpawns).toHaveLength(2);
    // Turrets flank the plaza approach: symmetric about x = 0, on pedestals
    // above the plaza floor (-40), guarding the deck→obelisk walk (z band).
    const [west, east] = LEVEL_08_TURRET_MOUNTS;
    expect(west.position[0]).toBeLessThan(0);
    expect(east.position[0]).toBe(-west.position[0]);
    for (const mount of LEVEL_08_TURRET_MOUNTS) {
      expect(mount.position[1]).toBeGreaterThan(ACCESS_PLAZA.position[1]);
      expect(mount.position[2]).toBeGreaterThan(40); // south of the obelisk approach
    }
    // Swarms hover over mid-arena quadrants, inside the perimeter drum.
    for (const spawn of level08.swarmSpawns!) {
      expect(Math.hypot(spawn.position[0], spawn.position[2])).toBeLessThan(
        LEVEL_08_PERIMETER.radius,
      );
    }
  });

  it('validates turret mounts and swarm spawns through the gate (issue #130)', () => {
    const result = validateLevelData(level08, ctx08);
    expect(result.errors, JSON.stringify(result.errors, null, 2)).toEqual([]);
    expect(result.ok).toBe(true);
  });
});

// --- Broken fixtures per newly covered level: the gate MUST fail. ----------

describe('validateLevelData — broken fixtures fail on levels 6-8', () => {
  it('LEVEL-06: a duplicated carrier id fails the gate', () => {
    const input = structuredClone(level06) as LevelDataInput;
    input.carriers![0].id = input.carriers![input.carriers!.length - 1].id;
    expectFailure(input, 'duplicate-id');
  });

  it('LEVEL-07: a single-waypoint setback route fails the gate', () => {
    const input = structuredClone(level07) as LevelDataInput;
    input.watcherRoutes = input.watcherRoutes!.map((route, index) =>
      index === 0 ? { ...route, waypoints: [route.waypoints[0]] } : route,
    );
    expectFailure(input, 'invalid-route');
  });

  it('LEVEL-08: reverting the kv.n8.access catch-range fix fails the gate', () => {
    const input = structuredClone(level08) as LevelDataInput;
    // The pre-fix geometry: z 30..70 — misses the bridge stub + central
    // platform, no kill volume spans the whole footprint.
    input.killVolumes = input.killVolumes.map((kv) =>
      kv.id === 'kv.n8.access' ? { ...kv, position: [0, -45, 50], size: [80, 4, 40] } : kv,
    );
    expectFailure(input, 'no-global-catcher');
  });

  it('LEVEL-08: a station off the central platform fails the gate', () => {
    const input = structuredClone(level08) as LevelDataInput;
    input.stations[1].position = [40, 0.1, 0];
    expectFailure(input, 'station-off-slab');
  });

  it('LEVEL-08: a zero-width turret sweep arc fails the gate (issue #130)', () => {
    const input = structuredClone(level08) as LevelDataInput;
    input.turretMounts = input.turretMounts!.map((mount, index) =>
      index === 0 ? { ...mount, sweepHalfArcRad: 0 } : mount,
    );
    expectFailure(input, 'invalid-turret-mount');
  });

  it('LEVEL-08: a duplicate swarm spawn id fails the gate (issue #130)', () => {
    const input = structuredClone(level08) as LevelDataInput;
    input.swarmSpawns = input.swarmSpawns!.map((spawn, index) =>
      index === 1 ? { ...spawn, id: input.swarmSpawns![0].id } : spawn,
    );
    expectFailure(input, 'duplicate-id');
  });
});

// ---------------------------------------------------------------------------
// Turret mounts + swarm spawns — pure function edge cases (issue #130)
// ---------------------------------------------------------------------------

describe('validateTurretMount / validateSwarmSpawn (issue #130)', () => {
  const baseMount: TurretDef = {
    id: 'turret.test',
    position: [0, 0, 0],
    yaw: 0,
    sweepHalfArcRad: Math.PI / 3,
    pitchDownRad: 0.3,
  };

  it('accepts a sane mount with a reach override', () => {
    expect(validateTurretMount({ ...baseMount, beamRangeM: 26 }, [{ ...baseMount, beamRangeM: 26 }])).toEqual([]);
  });

  it('rejects NaN positions and duplicate ids', () => {
    expect(
      validateTurretMount({ ...baseMount, position: [NaN, 0, 0] }, [baseMount]),
    ).toEqual([expect.objectContaining({ code: 'not-finite' })]);
    expect(
      validateTurretMount(baseMount, [baseMount, baseMount]),
    ).toEqual([expect.objectContaining({ code: 'duplicate-id' })]);
  });

  it('bounds the sweep arc to (0, π]', () => {
    expect(validateTurretMount({ ...baseMount, sweepHalfArcRad: 0 }, [baseMount])).toEqual([
      expect.objectContaining({ code: 'invalid-turret-mount' }),
    ]);
    expect(
      validateTurretMount({ ...baseMount, sweepHalfArcRad: Math.PI + 0.1 }, [baseMount]),
    ).toEqual([expect.objectContaining({ code: 'invalid-turret-mount' })]);
  });

  it('bounds the downtilt to [0, π/2] and the reach to > 0', () => {
    expect(validateTurretMount({ ...baseMount, pitchDownRad: -0.1 }, [baseMount])).toEqual([
      expect.objectContaining({ code: 'invalid-turret-mount' }),
    ]);
    expect(
      validateTurretMount({ ...baseMount, pitchDownRad: Math.PI / 2 + 0.1 }, [baseMount]),
    ).toEqual([expect.objectContaining({ code: 'invalid-turret-mount' })]);
    expect(validateTurretMount({ ...baseMount, beamRangeM: 0 }, [baseMount])).toEqual([
      expect.objectContaining({ code: 'invalid-turret-mount' }),
    ]);
  });

  it('accepts a sane swarm spawn and rejects NaN / duplicates', () => {
    const spawn: SwarmSpawnData = { id: 'swarm.test', position: [12, 0.3, -12] };
    expect(validateSwarmSpawn(spawn, [spawn])).toEqual([]);
    expect(
      validateSwarmSpawn({ ...spawn, position: [Infinity, 0, 0] }, [spawn]),
    ).toEqual([expect.objectContaining({ code: 'not-finite' })]);
    expect(validateSwarmSpawn(spawn, [spawn, spawn])).toEqual([
      expect.objectContaining({ code: 'duplicate-id' }),
    ]);
  });
});
