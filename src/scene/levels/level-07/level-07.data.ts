import type { Band, Vec3, WatcherRouteDef } from '@/core/config';
import { LEVEL_07 } from '@/core/config/levels.config';
import {
  EMITTER_DISCONNECT_FLAG_PREFIX,
  type CoilCorridorSegment,
  type EmitterDisconnectStepDef,
} from '@/core/systems';
import type { StoryBeat } from '@/core/systems/story';
import type { LevelFloorSlab, LevelLandmark, LevelSignPlacement } from '../levelFramework';
import type { DecorRun } from '../decorationInstances';
import {
  moduleTopPad,
  stackModules,
  stepTransform,
  type StairModulePlacement,
} from '../../sandbox/baroloStairs';
import {
  PUZ07_A_PITCH_M,
  PUZ07_HOP,
  stretchAPlatforms,
  stretchBLandingX,
  stretchBPads,
  summitTopY,
  type PlatformPlacement,
} from '../../sandbox/puz07JumpMath';

/**
 * LEVEL-07 DATA — "La Torre Barolo-Rotwang" (cota +140 → +240 m, SPEC 09
 * §N7). E15 part 6 (issue #16): the FULL LEVEL composition around the parts
 * 1–5 mechanics — the PUZ-07-A/B gravity course, the helicoidal-stair +
 * crystal-walkway vertigo spine, the PUZ-07-C swarm coil corridor, Varga's
 * lab (PUZ-07-D) and Válvula #7.
 *
 * The layout MOUNTS EXACTLY the transforms derived by the unit-tested pure
 * modules of the sandbox rooms (parts 2/5): `puz07JumpMath` (hop spacing,
 * fairness margins) and `baroloStairs` (helical tread math). The sandbox
 * rooms (`?scene=puz07` / `?scene=lab` / `?scene=barolo`) stay dev-only;
 * this file declares the level-frozen copy of their proven coordinates (the
 * relationship TeatroRoom had with level-06's data) — only the PURE math is
 * imported, so level geometry and its fairness guarantees cannot drift.
 *
 * ===========================================================================
 * TOWER PLAN (world X; the ascent reads left → right):
 *
 *   x −94..−2    GRAVITY COURSE (entry, y 0.5 → 5.4, 0.3× zones):
 *                start pedestal (−86) → PUZ-07-A rising hops → summit latch
 *                → PUZ-07-B ceiling walk ON the inverted walkway underside → ledge
 *                latch → 2 floaty step-down pads → tower base.
 *   x −4..67     BAROLO SPINE (y 0 → 31.8): st-n7-01 base → helical stack 1
 *                (2 modules, +15.9) → crystal walkway run A (3 m hop gaps in
 *                0.3× zones, fog below) → landing B → helical stack 2
 *                (+15.9) → walkway bay → TOP PLATFORM.
 *   x 16..44     TOP PLATFORM (y 31.8): PUZ-07-C coil corridor (x 32..44,
 *                2 emitters + 2 rods + 4 swarms) → lab door latch → VARGA'S
 *                LAB (x 16..32): pulse emitter centerpiece, 3 ordered
 *                relays (each accepted step activates a setback Watcher),
 *                st-n7-02, Válvula #7 (armed by PUZ-07-D).
 * ===========================================================================
 *
 * INTENDED RUN: spawn (course entry) → PUZ-07-A (run the 0.3× hops; falls
 * respawn at the last pad checkpoint — measured ≤ 60 s) → PUZ-07-B (true inversion:
 * step under the slab, rise to its underside and walk the ceiling) → descend to st-n7-01 → climb stack 1 →
 * cross the crystal walkways (watch the hop gaps; keep high slots DISCARDED
 * or swarms hunt you) → stack 2 → PUZ-07-C corridor (rods dissipate swarms —
 * RF-064) → lab door latches PUZ-07-C + Varga's entrada beat → pull the 3
 * relays IN ORDER (each fires a Varga beat + spawns its Watcher setback) →
 * PUZ-07-D latches + Varga collapses → Válvula #7 arms → decision 7 →
 * `level:completed` (end of the demo manifest — N8 pending).
 *
 * ENEMY PACING (SPEC 09 §N7 "Vigía ×2, Enjambre ×4"): the setback Watchers
 * of PUZ-07-D are the level's Vigía presence — one per accepted step (3 >
 * the spec's 2; documented deviation, issue #16 part 4: per-step setbacks
 * need one route each, and they only exist AFTER their step, so ambient
 * pressure stays fair). The 4 Enjambres live in the PUZ-07-C corridor: 2
 * bound to the coil emitters (machinery priority), 2 wandering the corridor
 * mouth — with empty high slots they ignore the player (RF-064).
 */

export { LEVEL_07 };

/** Course entry XZ spawn (start pedestal, facing +X down-course). */
export const SPAWN: Vec3 = [-86, 0.8, 0];
export const SPAWN_YAW = -Math.PI / 2;

/** X offset applied to the tested `puz07JumpMath` course transforms. */
export const COURSE_X = -86;

/** Top Y of the PUZ-07-A summit / PUZ-07-B pads (tested math). */
export const COURSE_SUMMIT_Y = summitTopY();
/** World X of the stretch-B landing ledge (tested math). */
export const COURSE_LEDGE_X = stretchBLandingX() + COURSE_X;

// ---------------------------------------------------------------------------
// PUZ-07-B INVERTED WALKWAY: overhead slab + hanging ribs + light strip —
// same shape as the validated sandbox room. Since #132 the slab is
// WALKABLE on its underside (true inversion): it carries both the visual
// and the fixed collider the ceiling-walk route lands on.
// ---------------------------------------------------------------------------

export const LEVEL_07_WALKWAY = {
  x0: (PUZ07_HOP.aHops - 0.5) * PUZ07_A_PITCH_M + COURSE_X,
  x1: stretchBLandingX() - 1 + COURSE_X,
  /** Bottom face 3.8 m above the pad tops (head clearance + apex margin). */
  bottomY: COURSE_SUMMIT_Y + 3.8,
  thickness: 0.6,
} as const;

/** Slab span (world X) shared by the zone, the collider and the visuals. */
const WALKWAY_LENGTH = LEVEL_07_WALKWAY.x1 - LEVEL_07_WALKWAY.x0;

// ---------------------------------------------------------------------------
// Helical stair stacks (pure part-5 math; the floors below consume them).
// ---------------------------------------------------------------------------

/** Stack 1: 2 modules, base y 0 → treads top +15.8 (landing A at +15.9). */
export const STACK1 = stackModules({ core: [7, 0], baseY: 0, yaw0: Math.PI }, 2);
/** Stack 2: 2 modules, base y +15.9 → treads top +31.7 (landing B2 at +31.8). */
export const STACK2 = stackModules({ core: [52, 0], baseY: 15.9, yaw0: Math.PI }, 2);

const stepTransformOf = (module: StairModulePlacement, i: number) => stepTransform(module, i);

// ---------------------------------------------------------------------------
// FLOORS — course platforms (tested math) + the Barolo spine platforms +
// invisible tread/walkway colliders from the pure stair math. The lab floor
// is part of the top platform slab.
// ---------------------------------------------------------------------------

// The tested math derives course-local positions (start pad at x 0); the
// level mounts them at the course entry (COURSE_X offset — the SAME offset
// the inverted walkway and the checkpoints consume).
const A_PADS: PlatformPlacement[] = stretchAPlatforms().map((pad) => ({
  ...pad,
  position: [pad.position[0] + COURSE_X, pad.position[1], 0] as Vec3,
}));
const B_PADS: PlatformPlacement[] = stretchBPads().map((pad) => ({
  ...pad,
  position: [pad.position[0] + COURSE_X, pad.position[1], 0] as Vec3,
}));

const SLAB_T = PUZ07_HOP.platformSize[1]; // 0.4
const SLAB_FOOT = PUZ07_HOP.platformSize[0]; // 2.4

export const LEVEL_07_FLOORS: LevelFloorSlab[] = [
  // --- Gravity course (PUZ-07-A/B) ---
  { position: [COURSE_X, PUZ07_HOP.startTopM / 2, 0], size: [SLAB_FOOT, PUZ07_HOP.startTopM, SLAB_FOOT] },
  ...A_PADS.map(
    (pad): LevelFloorSlab => ({ position: pad.position, size: PUZ07_HOP.platformSize }),
  ),
  ...B_PADS.map(
    (pad): LevelFloorSlab => ({ position: pad.position, size: PUZ07_HOP.platformSize }),
  ),
  // Stretch-B landing ledge (wider than a hop pad).
  {
    position: [COURSE_LEDGE_X, COURSE_SUMMIT_Y - SLAB_T / 2, 0],
    size: [SLAB_FOOT + 1, SLAB_T, SLAB_FOOT],
  },
  // PUZ-07-B inverted walkway slab (issue #132): INVISIBLE collider — the
  // visuals come from GravityCourse07 — walkable on its UNDERSIDE while the
  // gz.n7.puz07b inversion holds (ceiling walk).
  {
    position: [
      (LEVEL_07_WALKWAY.x0 + LEVEL_07_WALKWAY.x1) / 2,
      LEVEL_07_WALKWAY.bottomY + LEVEL_07_WALKWAY.thickness / 2,
      0,
    ],
    size: [WALKWAY_LENGTH, LEVEL_07_WALKWAY.thickness, 4.8],
    visible: false,
  },
  // Floaty step-down pads: ledge → tower base (0.3× zone; falls land in the
  // course kill volume and respawn at cp.n7.b-ledge — seconds, not minutes).
  { position: [-4.6, 3.8, 0], size: [2.4, 0.4, 2.4] },
  { position: [-2.4, 1.8, 0], size: [2.4, 0.4, 2.4] },

  // --- Barolo spine platforms (part-5 layout, lab platform ENLARGED to
  //     hold the PUZ-07-C corridor + Varga's lab) ---
  { position: [0.75, -0.75, 0], size: [9.5, 1.5, 8] }, // st-n7-01 base
  { position: [11.5, 15.4, 0], size: [3, 1, 3] }, // landing A (stack 1 exit)
  { position: [51.5, 15.4, 0], size: [8, 1, 6] }, // landing B (stack 2 base)
  { position: [56.5, 31.3, 0], size: [3, 1, 3] }, // landing B2 (stack 2 exit)
  { position: [30, 31.3, 0], size: [28, 1, 12] }, // TOP PLATFORM x 16..44 (corridor + lab)

  // --- Invisible colliders (visuals are the Blender modules) ---
  // Walkway slabs: runs A (4 bays) + B (2 bays — the third bay was absorbed
  // by the top platform so the corridor starts at the walkway lip).
  ...(
    [
      [16.5, 15.78, 0],
      [24.5, 15.78, 0],
      [35.5, 15.78, 0],
      [43.5, 15.78, 0],
      [57, 31.68, 0],
      [49, 31.68, 0],
    ] as Vec3[]
  ).map(
    (p): LevelFloorSlab => ({ position: p, size: [8, 0.26, 2.4], visible: false }),
  ),
  // Helical treads: 2 modules per stack × 26 treads, pure stair math.
  ...[...STACK1.modules, ...STACK2.modules].flatMap((module) =>
    Array.from({ length: 26 }, (_, i): LevelFloorSlab => {
      const t = stepTransformOf(module, i);
      return { position: t.position, size: t.size, visible: false };
    }),
  ),
];

// ---------------------------------------------------------------------------
// LAB SHELL — walls on the top platform: lab enclosure (x 16..32) + the
// corridor divider with a doorway (z −1.2..1.2). Half-extent boxes.
// ---------------------------------------------------------------------------

const WALL_TOP = 31.8 + 5 / 2; // walls rise 5 m above the lab floor

export const LEVEL_07_WALLS: Array<{ position: Vec3; size: Vec3 }> = [
  { position: [16, WALL_TOP, 0], size: [0.5, 5, 12] }, // lab west cap
  { position: [30, WALL_TOP, -6], size: [28, 5, 0.5] }, // north (covers corridor)
  { position: [30, WALL_TOP, 6], size: [28, 5, 0.5] }, // south
  // Divider at x 32 with the doorway gap.
  { position: [32, WALL_TOP, -3.6], size: [0.5, 5, 4.8] },
  { position: [32, WALL_TOP, 3.6], size: [0.5, 5, 4.8] },
  { position: [32, WALL_TOP + 2.5, 0], size: [0.5, 1, 2.4] }, // lintel
];

// ---------------------------------------------------------------------------
// GRAVITY ZONES — course columns (tested layout), the floaty descent and
// the two walkway hop-gap zones (part-5 layout).
// ---------------------------------------------------------------------------

export interface Level07GravityZone {
  id: string;
  position: Vec3;
  size: Vec3;
  scale?: number;
  inverted?: boolean;
  priority: number;
}

/**
 * PUZ-07-B zone (issue #132 — true inversion): spans the walkway slab
 * exactly (a 0.5 m west approach margin; the east edge sits exactly at the
 * the landing ledge) and is only as deep as the slab in Z, so a player who
 * steps off the underside leaves the zone and falls DOWN to the pads/kill
 * volume instead of drifting into the sky. Entering on the first B pad
 * pulls the player up onto the underside at 0.3×.
 */
export const LEVEL_07_GRAVITY_ZONES: Level07GravityZone[] = [
  // PUZ-07-A column over the whole climb.
  { id: 'gz.n7.puz07a', position: [-63, 5, 0], size: [52, 14, 12], scale: 0.3, priority: 5 },
  // PUZ-07-B: TRUE inverted gravity since #132 (ceiling walk on the slab
  // underside); `GRAVITY_ZONE_CONFIG.invertedFallbackEnabled` still maps it
  // to the legacy strong-low fallback if ever needed.
  {
    id: 'gz.n7.puz07b',
    position: [(LEVEL_07_WALKWAY.x0 - 0.5 + LEVEL_07_WALKWAY.x1) / 2, 6, 0],
    size: [WALKWAY_LENGTH + 0.5, 16, 4.8],
    inverted: true,
    priority: 6,
  },
  // Floaty descent ledge → base.
  { id: 'gz.n7.descent', position: [-4, 3.5, 0], size: [10, 9, 8], scale: 0.3, priority: 5 },
  // Walkway hop gaps (bridge-a mid run A, bridge-b at the corridor lip).
  { id: 'gz.n7.bridge-a', position: [30, 17, 0], size: [10, 10, 9], scale: 0.3, priority: 5 },
  { id: 'gz.n7.bridge-b', position: [43.5, 33, 0], size: [10, 10, 9], scale: 0.3, priority: 5 },
];

// ---------------------------------------------------------------------------
// PUZ-07-C — COIL CORRIDOR (top platform, x 32..44): 2 alta coil emitters
// (machinery priority — swarms bind to them), 2 armed lightning rods (safe
// corridors, RF-064) and 4 swarms (SPEC: Enjambre ×4). The ROUTE is
// dev-guard validated against `validateCoilCorridor` on mount.
// ---------------------------------------------------------------------------

export const PUZ07_C_TRIGGER_ID = 'zone.n7.lab.entry';
export const PUZ07_C_PUZZLE_ID = 'PUZ-07-C' as const;
export const PUZ07_D_PUZZLE_ID = 'PUZ-07-D' as const;

export const LEVEL_07_COIL_EMITTERS = [
  { id: 'em.n7.corridor.1', position: [40, -3] as [number, number] },
  { id: 'em.n7.corridor.2', position: [35, 3] as [number, number] },
] as const;

// Rod trap placement (issue #16 review fix): every emitter stays inside the
// validator's rod-coverage ring (catch 2 + corridor 2 = 4 m) while the
// emitter→rod gap (3.9 / 3.5 m) leaves the swarm's 1.1 m contact stop
// outside the 2 m dissipation plate from ANY approach direction — a coil
// never sits inside its own trap.
export const LEVEL_07_RODS = [
  { id: 'rod.n7.corridor.1', position: [42.5, 0] as [number, number] },
  { id: 'rod.n7.corridor.2', position: [32.5, 0.5] as [number, number] },
] as const;

export const LEVEL_07_SWARMS = [
  'swarm.n7.corridor.1', // bound to emitter 1
  'swarm.n7.corridor.2', // bound to emitter 2
  'swarm.n7.corridor.3', // wanders the corridor mouth
  'swarm.n7.corridor.4', // wanders the lab door approach
] as const;

export const LEVEL_07_COIL_BANDS: Band[] = ['alta'];

/** Corridor segments for the data validator (dev-guard + unit-test shape). */
export const LEVEL_07_CORRIDOR_SEGMENTS: CoilCorridorSegment[] = [
  {
    id: 'seg.n7.corridor.1',
    emitters: [{ id: LEVEL_07_COIL_EMITTERS[0].id, position: LEVEL_07_COIL_EMITTERS[0].position }],
    rods: [{ id: LEVEL_07_RODS[0].id, position: LEVEL_07_RODS[0].position, catchRadiusM: 2 }],
    checkpointId: 'cp.n7.corridor-mid',
  },
  {
    id: 'seg.n7.corridor.2',
    emitters: [{ id: LEVEL_07_COIL_EMITTERS[1].id, position: LEVEL_07_COIL_EMITTERS[1].position }],
    rods: [{ id: LEVEL_07_RODS[1].id, position: LEVEL_07_RODS[1].position, catchRadiusM: 2 }],
    checkpointId: 'st-n7-02',
  },
];

// ---------------------------------------------------------------------------
// PUZ-07-D — VARGA'S LAB (x 16..32 on the top platform): the pulse emitter
// centerpiece + 3 ordered relays; each accepted step spawns its setback
// Watcher (#10 data-driven spawn API) and fires Varga's beat via the E09b
// story conductor. State restores from the persistent latches (RF-087).
// ---------------------------------------------------------------------------

export const VARGA_ID = 'npc.n7.varga';
export const VARGA_POS: Vec3 = [24, 31.8, 3.5];
export const PULSE_EMITTER_POS: Vec3 = [24, 31.8, 0];

export const LEVEL_07_DISCONNECT_STEPS: EmitterDisconnectStepDef[] = [
  { id: 'em.n7.disconnect-1', position: [18.5, -3.5], watcherId: 'watcher.n7.1' },
  { id: 'em.n7.disconnect-2', position: [24, -4.5], watcherId: 'watcher.n7.2' },
  { id: 'em.n7.disconnect-3', position: [29.5, -3.5], watcherId: 'watcher.n7.3' },
];

/** Setback patrol routes (mounted ONLY while their step is completed). */
export const LEVEL_07_WATCHER_ROUTES: WatcherRouteDef[] = [
  {
    id: 'watcher.n7.1',
    waypoints: [[17.5, -1.5], [21.5, -1.5], [21.5, 2.5], [17.5, 2.5]],
    groundY: 31.8,
    patrolSpeedMps: 1.0,
  },
  {
    id: 'watcher.n7.2',
    waypoints: [[22.5, -2.5], [26.5, -2.5], [26.5, 1.5], [22.5, 1.5]],
    groundY: 31.8,
    patrolSpeedMps: 1.1,
  },
  {
    id: 'watcher.n7.3',
    waypoints: [[27.5, -1.5], [31.5, -1.5], [31.5, 2.5], [27.5, 2.5]],
    groundY: 31.8,
    patrolSpeedMps: 1.2,
  },
];

export function watcherRouteFor(watcherId: string): WatcherRouteDef | undefined {
  return LEVEL_07_WATCHER_ROUTES.find((route) => route.id === watcherId);
}

/** Latch flag names for the three steps (1-based, save-stable). */
export const LEVEL_07_STEP_FLAGS = LEVEL_07_DISCONNECT_STEPS.map(
  (_, index) => `${EMITTER_DISCONNECT_FLAG_PREFIX}${index + 1}`,
);

// ---------------------------------------------------------------------------
// STORY (SPEC 10 §6, E09b conductor): Varga confrontation via
// 'varga-speaker'. PLACEHOLDER catalog text — production lines arrive with
// SPEC 10.
// ---------------------------------------------------------------------------

export const STORY_LEVEL_ID = 'level-07';

export const LEVEL_07_STORY_BEATS: StoryBeat[] = [
  {
    id: 'beat.n7.lab.entrada',
    levelId: STORY_LEVEL_ID,
    channel: 'varga-speaker',
    trigger: { kind: 'zone', volumeId: PUZ07_C_TRIGGER_ID },
    lines: ['story.n7.varga.entrada.1', 'story.n7.varga.entrada.2'],
    unique: true,
  },
  {
    id: 'beat.n7.lab.paso1',
    levelId: STORY_LEVEL_ID,
    channel: 'varga-speaker',
    trigger: { kind: 'event', eventId: `puzzle:${LEVEL_07_STEP_FLAGS[0]}` },
    lines: ['story.n7.varga.paso1.1'],
    unique: true,
  },
  {
    id: 'beat.n7.lab.paso2',
    levelId: STORY_LEVEL_ID,
    channel: 'varga-speaker',
    trigger: { kind: 'event', eventId: `puzzle:${LEVEL_07_STEP_FLAGS[1]}` },
    lines: ['story.n7.varga.paso2.1'],
    unique: true,
  },
  {
    id: 'beat.n7.lab.paso3',
    levelId: STORY_LEVEL_ID,
    channel: 'varga-speaker',
    trigger: { kind: 'event', eventId: `puzzle:${LEVEL_07_STEP_FLAGS[2]}` },
    lines: ['story.n7.varga.paso3.1'],
    unique: true,
  },
  {
    id: 'beat.n7.lab.finale',
    levelId: STORY_LEVEL_ID,
    channel: 'varga-speaker',
    trigger: { kind: 'event', eventId: `puzzle:${PUZ07_D_PUZZLE_ID}` },
    lines: ['story.n7.varga.finale.1', 'story.n7.varga.finale.2'],
    unique: true,
  },
];

// ---------------------------------------------------------------------------
// CHECKPOINTS — ordered along the run (spawn baseline comes from LevelSpawn).
// The `latch` hooks close PUZ-07-A/B (the sandbox-room behavior moved into
// the level). Cota signage reuses the part-5 catalog keys.
// ---------------------------------------------------------------------------

export const LEVEL_07_PUZ07_A = 'PUZ-07-A' as const;
export const LEVEL_07_PUZ07_B = 'PUZ-07-B' as const;

export interface Level07Checkpoint {
  triggerId: string;
  stationId: string;
  position: Vec3;
  /** Additional action on entry (puzzle latch). */
  latch?: typeof LEVEL_07_PUZ07_A | typeof LEVEL_07_PUZ07_B;
  signKey?: string;
  signPosition?: Vec3;
  signRotY?: number;
}

export const LEVEL_07_CHECKPOINTS: Level07Checkpoint[] = [
  // Gravity course (falls cost one hop leg — measured ≤ 60 s, parts 2/5).
  {
    triggerId: 'tv.n7.a-summit',
    stationId: 'cp.n7.a-summit',
    position: [A_PADS[A_PADS.length - 1].position[0], A_PADS[A_PADS.length - 1].topY, 0],
    latch: LEVEL_07_PUZ07_A,
  },
  // PUZ-07-B mid (issue #132): mounted on the walkway UNDERSIDE — the
  // ceiling-walk route passes through its trigger; a respawn here drops the
  // player back onto the pads below (gravity resets to normal on respawn).
  {
    triggerId: 'tv.n7.b-mid',
    stationId: 'cp.n7.b-mid',
    position: [B_PADS[2].position[0], LEVEL_07_WALKWAY.bottomY - 1.5, 0],
  },
  {
    triggerId: 'tv.n7.b-ledge',
    stationId: 'cp.n7.b-ledge',
    position: [COURSE_LEDGE_X, COURSE_SUMMIT_Y, 0],
    latch: LEVEL_07_PUZ07_B,
  },
  // Barolo spine (part-5 measured fall-cost layout).
  {
    triggerId: 'tv.n7.st-01',
    stationId: 'st-n7-01',
    position: [0.75, 0, 0],
    signKey: 'level-07.sign.cota.base',
    signPosition: [-2.5, 1.7, -3.4],
    signRotY: 0,
  },
  {
    triggerId: 'tv.n7.s1',
    stationId: 'cp.n7.s1',
    position: moduleTopPad(STACK1.modules[0]).position,
    signKey: 'level-07.sign.cota.low',
    signPosition: [5.2, 9.3, -4.6],
    signRotY: -Math.PI / 2,
  },
  { triggerId: 'tv.n7.landing-a', stationId: 'cp.n7.landing-a', position: [11.5, 15.9, 0] },
  {
    triggerId: 'tv.n7.bridge-mid',
    stationId: 'cp.n7.bridge-mid',
    position: [24.5, 15.9, 0],
    signKey: 'level-07.sign.cota.mid',
    signPosition: [26.2, 17.3, -1.6],
    signRotY: -Math.PI / 2,
  },
  {
    triggerId: 'tv.n7.landing-b',
    stationId: 'cp.n7.landing-b',
    position: [51.5, 15.9, 0],
    signKey: 'level-07.sign.cota.high',
    signPosition: [53.2, 17.3, -2.6],
    signRotY: -Math.PI / 2,
  },
  {
    triggerId: 'tv.n7.s3',
    stationId: 'cp.n7.s3',
    position: moduleTopPad(STACK2.modules[0]).position,
    signKey: 'level-07.sign.cota.upper',
    signPosition: [54.5, 25.2, -4.6],
    signRotY: -Math.PI / 2,
  },
  { triggerId: 'tv.n7.upper-b', stationId: 'cp.n7.upper-b', position: [49, 31.8, 0] },
  // Corridor mid (swarm-pressure splitter).
  { triggerId: 'tv.n7.corridor-mid', stationId: 'cp.n7.corridor-mid', position: [40, 31.8, 0] },
  // Lab (st-n7-02).
  {
    triggerId: 'tv.n7.st-02',
    stationId: 'st-n7-02',
    position: [28, 31.8, 2],
    signKey: 'level-07.sign.cota.lab',
    signPosition: [29.5, 33.7, 4.5],
    signRotY: Math.PI,
  },
];

// ---------------------------------------------------------------------------
// KILL VOLUMES — one under the gravity course, one under the whole spine
// (the part-5 measured layout; every fall → nearest checkpoint ≤ 60 s), plus
// the §12.5 GLOBAL catcher spanning every slab's XZ footprint (RF-139 gate,
// issue #116: the two regional volumes left no single catcher over the whole
// level — the course pads and the walkway bays hung outside both).
// ---------------------------------------------------------------------------

export const LEVEL_07_KILL_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  { id: 'kv.n7.course', position: [-48, -1.2, 0], size: [92, 2, 16] }, // x −94..−2
  { id: 'kv.n7.tower', position: [27, -1.5, 0], size: [80, 2, 24] }, // x −13..67
  // Global catcher (§12.5): x −88..62, z −8..8 — covers the course start
  // pedestal (−87.2) through the last walkway bay (61). Sits at y −8..−4,
  // below every floor slab, so the regional volumes catch first.
  { id: 'kv.n7.global', position: [-13, -6, 0], size: [150, 4, 16] },
];

// ---------------------------------------------------------------------------
// VÉRTIGO ART — dense fog floor sheets under the spine + core beacon strips
// + dressing coils + the crystal walkway modules (run B trimmed to the two
// bays that reach the top platform).
// ---------------------------------------------------------------------------

export const LEVEL_07_FOG = { color: '#0e1526', density: 0.02 } as const;

export const LEVEL_07_FLOOR_FOG: ReadonlyArray<{ y: number; size: [number, number]; opacity: number }> = [
  { y: -3.5, size: [150, 50], opacity: 0.12 },
  { y: -9, size: [150, 50], opacity: 0.18 },
  { y: -16, size: [150, 50], opacity: 0.26 },
];

export const LEVEL_07_WALKWAYS: ReadonlyArray<{ position: Vec3; rotY: number }> = [
  { position: [16.5, 15.65, 0], rotY: 0 },
  { position: [24.5, 15.65, 0], rotY: 0 },
  { position: [35.5, 15.65, 0], rotY: 0 },
  { position: [43.5, 15.65, 0], rotY: 0 },
  { position: [57, 31.55, 0], rotY: 0 },
  { position: [49, 31.55, 0], rotY: 0 },
];

export const LEVEL_07_BEACONS: ReadonlyArray<{ position: Vec3; height: number }> = [
  { position: [7, 4, 1.15], height: 8 },
  { position: [52, 19.9, 1.15], height: 8 },
];

export const LEVEL_07_COILS: ReadonlyArray<{ position: Vec3; rotY: number }> = [
  { position: [30, 0, -6], rotY: 0.4 },
  { position: [43.5, 0, 6], rotY: 1.2 },
  { position: [7, 0, 7], rotY: 2.1 },
];

// ---------------------------------------------------------------------------
// Calibration Stations (SPEC 05 §2): st-n7-01 tower base · st-n7-02 lab.
// ---------------------------------------------------------------------------

export const LEVEL_07_STATIONS: Array<{ id: string; levelId: string; position: Vec3 }> = [
  { id: 'st-n7-01', levelId: LEVEL_07.id, position: [0.75, 0, 0] },
  { id: 'st-n7-02', levelId: LEVEL_07.id, position: [28, 31.8, 2] },
];

// ---------------------------------------------------------------------------
// Decoration (RF-123): light shafts over the puzzle areas (course start,
// walkway run A, corridor mouth, lab) — the machinery reads even before
// Vision.
// ---------------------------------------------------------------------------

export const LEVEL_07_DECORATION: DecorRun[] = [
  { preset: 'light-shaft', origin: [-63, 7, 0], count: 1 },
  { preset: 'light-shaft', origin: [24.5, 18, 0], count: 1 },
  { preset: 'light-shaft', origin: [40, 34, 0], count: 1 },
  { preset: 'light-shaft', origin: [24, 34, 0], count: 1 },
];

// ---------------------------------------------------------------------------
// Diegetic signs (RF-109 catalog keys): mechanic hints. The cota plates ride
// with their checkpoints (see LEVEL_07_CHECKPOINTS signKey fields).
// ---------------------------------------------------------------------------

export const LEVEL_07_SIGNS: LevelSignPlacement[] = [
  { text: 'level-07.sign.gravedad', position: [-83, 1.7, -1.6], rotationY: 0 },
  { text: 'level-07.sign.enjambres', position: [43, 33.5, -4.5], rotationY: 0 },
  { text: 'level-07.sign.varga', position: [17.4, 33.5, 2.5], rotationY: Math.PI / 2 },
];

// ---------------------------------------------------------------------------
// Válvula #7 (SPEC 09 §N7 "Salida: Válvula #7"): armed by the PUZ-07-D
// latch (the lab disconnection IS the level's exit puzzle); the HUD overlay
// records decision 7 of 8 (slot 6, 0-based). Confirming emits
// `balance:decision-confirmed` (index 7), which LevelExit07 translates into
// `level:completed` — end of the demo manifest (N8 pending).
// ---------------------------------------------------------------------------

export const LEVEL_07_BALANCE_VALVE = {
  id: 'balance-valve.n7',
  levelId: LEVEL_07.id,
  /** 0-based slot: decision 7 of 8 (`balanceStore.decisions[6]`). */
  decisionIndex: 6,
  /** Console at the lab's west end, facing the arriving player (east). */
  position: [17.5, 31.8, 0] as Vec3,
  rotationY: Math.PI / 2,
  /** The 3-step disconnection latch arms the valve across sessions. */
  armOnPuzzle: 'PUZ-07-D',
} as const;

// ---------------------------------------------------------------------------
// Dev landmarks — `__tpLandmark` ordered walk IS the documented run.
// ---------------------------------------------------------------------------

export const LEVEL_07_LANDMARKS: readonly LevelLandmark[] = [
  { name: 'spawn', position: [-86, 0], hint: 'entrada del curso de gravedad — pedestal base' },
  { name: 'puz07a', position: [-63, 0], hint: 'PUZ-07-A saltos largos 0.3× (la escuela de acrobacias)' },
  { name: 'puz07b', position: [-26.5, 0], hint: 'PUZ-07-B tramo bajo la pasarela invertida' },
  { name: 'base', position: [0.75, -2], hint: 'st-n7-01 + placa de cota base' },
  { name: 'stair1', position: [7, -3], hint: 'escalera helicoidal 1 — caídas respawnean en st-n7-01' },
  { name: 'bridge-a', position: [24.5, 0], hint: 'pasarelas de cristal + huecos de salto 0.3×' },
  { name: 'landing-b', position: [51.5, 0], hint: 'base de la escalera 2' },
  { name: 'stair2', position: [52, -3], hint: 'escalera helicoidal 2 — caídas aterrizan en landing B' },
  { name: 'upper', position: [49, 0], hint: 'pasarela B + hueco de salto hacia la plataforma' },
  { name: 'corridor', position: [40, 0], hint: 'PUZ-07-C corredor de bobinas — enjambres + pararrayos' },
  { name: 'lab', position: [24, 2], hint: 'laboratorio de Varga — relés + Válvula #7' },
];
