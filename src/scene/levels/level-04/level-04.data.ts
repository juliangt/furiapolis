import type { FrequencyNodeProps } from '@/entities';
import type { StoryBeat } from '@/core/systems/story';
import type { DetectionOccluderDef, LightFocusParams, RailHoundDef, TurretDef, WatcherRouteDef } from '@/core/config';
import type { KitPiecePlacement, LevelSignPlacement } from '../levelFramework';
import { solidDiscCollider } from '../kitColliders';
import type { DecorRun } from '../decorationInstances';
import { LEVELS, SPAWN_CONFIG, type Vec3 } from '@/core/config';

/**
 * LEVEL-04 DATA — "El Palacio de las Aguas y los Tanques" (cota +25 m, SPEC
 * 09 N4). E12 part 2 (issue #13): INTERIOR MAZE LAYOUT only — no puzzles yet
 * (PUZ-04-A..C land in later parts and mount their own components; the
 * manifest lists no puzzles while the level is a traversal shell, same
 * convention as the N2 part-1 shell). Pure transforms — `Level04.tsx` maps
 * the arrays onto the framework pieces.
 *
 * The palace reads as a WEST→EAST enfilade of three cast-iron rooms
 * (footprint x 0..48, z −16..16, walk tops y 0.1 — one-level graybox, no
 * step rises on the critical path, SPEC 06):
 *
 *   - ATRIO (x 0..12): spawn + st-n4-01. Entry hall with monumental columns
 *     and the cota plate.
 *   - GALERÍAS / SALA DE COLUMNAS (x 12..30): the ornamental-column maze —
 *     two staggered column rows the route snakes through (future PUZ-04-C
 *     stealth arena: sight-line blockers already in place).
 *   - SALA DE TANQUES (x 30..48): st-n4-02 + the PUZ-04-A sealed level
 *     chamber (E12 part 4): tank pit x 36..44 / z −6..2 sunk to −2.9, pump
 *     receiver inside, float-up shelf/mezzanine + the submerged lower
 *     passage (see the PUZ-04-A block at the end of this file).
 *
 * Room division: solid wall runs (KIT-01, 4 m modules) with ONE ≥ 4 m
 * doorway each (≥ 1.2 m minimum width, SPEC 13 §10) — north door atrio →
 * galerías, south door galerías → sala de tanques (a legible S-path).
 *
 * WATER RULE (SPEC 09 §N4): water never damages — this level mounts NO
 * water kill volumes; the only kill volume is the global fall catcher
 * (RF-139 §12.5). Deep tanks stay unreachable BY GEOMETRY when the puzzle
 * chambers mount (gratings/railings with collision — level-data job).
 *
 * HITO-04 backdrop (`landmark.palacio-aguas`): NOT produced yet (docs/
 * blender/ASSET-IDS.md pending) — documented placeholder, same convention
 * as N2 part 1: the interior is kit-composed; the landmark shell lands with
 * the art pass.
 */

/** Single source of truth: the level manifest from core config. */
export const LEVEL_04 = LEVELS[3];

/** Spawn vector (capsule-derived Y + plate top offset, same as N1..N3). */
export const SPAWN: Vec3 = [
  LEVEL_04.spawn.position[0],
  SPAWN_CONFIG.capsuleHeight / 2 + 0.1,
  LEVEL_04.spawn.position[1],
];

// ---------------------------------------------------------------------------
// Walls — KIT-01 straight runs (4 m modules, 0.5 thick, full height from
// base y). Helpers mirror level-02's convention. The PERIMETER is closed;
// the two interior dividing walls carry the doorways.
// ---------------------------------------------------------------------------

/** Wall run along X at base height y (4×4×0.5 modules, 4 m pitch). */
function wallRunX(xs: readonly number[], z: number, y = 0): KitPiecePlacement[] {
  return xs.map((x) => ({ asset: 'kit.wall-brick-straight', position: [x, y, z] }));
}
/** Wall run along Z (rotated modules). */
function wallRunZ(zs: readonly number[], x: number, y = 0): KitPiecePlacement[] {
  return zs.map((z) => ({
    asset: 'kit.wall-brick-straight',
    position: [x, y, z],
    rotationY: Math.PI / 2,
  }));
}

export const LEVEL_04_KIT: KitPiecePlacement[] = [
  // ── Perimeter (x 0..48, z −16..16) — closed cast-iron shell. ──
  // South wall z = 16.25 (module centers x 2..46).
  ...wallRunX([2, 6, 10, 14, 18, 22, 26, 30, 34, 38, 42, 46], 16.25),
  // North wall z = −16.25.
  ...wallRunX([2, 6, 10, 14, 18, 22, 26, 30, 34, 38, 42, 46], -16.25),
  // West wall x = −0.25 (atrium back) and east wall x = 48.25 (tank-hall
  // far end; z modules −14..14).
  ...wallRunZ([-14, -10, -6, -2, 2, 6, 10, 14], -0.25),
  ...wallRunZ([-14, -10, -6, -2, 2, 6, 10, 14], 48.25),

  // ── Divider 1: atrio | galerías at x = 12.25. NORTH doorway z −10..−6
  //    (modules z −16..−12 and z −4..12; the 4 m gap z −10..−6 is the door). ──
  ...wallRunZ([-14, 0, 4, 8, 12], 12.25),
  // Door lintel hint (dressing, no collider needed above the opening).
  { asset: 'kit.beam-riveted', position: [12.25, 4.2, -8], rotationY: Math.PI / 2 },

  // ── Divider 2: galerías | sala de tanques at x = 30.25. SOUTH doorway
  //    z 6..10 (modules z −14..4 and z 12; gap z 6..10). ──
  ...wallRunZ([-14, -10, -6, -2, 2, 12], 30.25),
  { asset: 'kit.beam-riveted', position: [30.25, 4.2, 8], rotationY: Math.PI / 2 },

  // ── Atrio (x 0..12): monumental entry columns flanking the axis. ──
  { asset: 'kit.column-foundry', position: [4, 0, 2] },
  { asset: 'kit.column-foundry', position: [4, 0, 14] },
  { asset: 'kit.column-foundry', position: [4, 0, -10] },
  { asset: 'kit.gear-large', position: [4, 1.8, 2.8], collider: solidDiscCollider(2.5, 0.625, 0.255) }, // atrium rose window hint
  { asset: 'kit.lamp-monumental', position: [9, 0, 13] },
  { asset: 'kit.lamp-monumental', position: [9, 0, -13] },
  // Narrative channel prop (issue #125, SPEC 10 §2): Vance's monochrome
  // screen on the divider-1 north face (atrium side, beside the north
  // doorway) — the N4 beat's diegetic channel (origin = center of the back
  // face, facing local +Y; rotated by π it reads −X, west, into the atrium).
  { asset: 'prop.vance-screen', position: [11.9, 2.5, 0], rotationY: Math.PI },

  // ── Galerías / sala de columnas (x 12..30): the ornamental maze — two
  //    staggered foundry-column rows. Gaps ≥ 3 m everywhere (≥ 1.2 m min
  //    corridor, SPEC 13 §10); the route snakes S→N→S through them. These
  //    double as the PUZ-04-C sight-line blockers later. ──
  ...[16, 20, 24, 28].flatMap((x): KitPiecePlacement[] => [
    { asset: 'kit.column-foundry', position: [x, 0, -6] },
    { asset: 'kit.column-foundry', position: [x, 0, 6] },
  ]),
  // Overhead vault beams across the galleries.
  { asset: 'kit.beam-riveted', position: [16, 4.2, 0] },
  { asset: 'kit.beam-riveted', position: [24, 4.2, 0] },
  { asset: 'kit.lamp-monumental', position: [21, 0, 12] },
  { asset: 'kit.lamp-monumental', position: [21, 0, -12] },

  // ── Sala de tanques (x 30..48): pressure-hall dressing. The PUZ-04-A
  //    chamber footprint (x 36..44, z −6..2 + the lower passage) stays CLEAR
  //    of kit pieces — the sealed WaterChamber + shell mount exactly there.
  //    Iron tanks (PROP-N4-01 props, north/east flanks) + pipes/giant valves
//    dress the hall.
  //    The south lane (z 9..15) hosts the PUZ-04-B valve crossing, so its
  //    dressing pieces stay NORTH/against the walls of that lane. ──
  { asset: 'kit.valve-giant', position: [45, 0, 5] },
  // PROP-N4-01 iron tanks (E12 props task): the lab-maze dressing the tank
  // hall is named for — one pair against the west divider / north wall and a
  // stacked pair sunk into the NE corner (stackable per the prompt). Solid
  // registry proxies; clear of the chamber footprint, the lane and the hound.
  { asset: 'prop.n4.iron-tank', position: [32.5, 0.1, -14] },
  { asset: 'prop.n4.iron-tank', position: [46.2, 0.1, -14.2] },
  { asset: 'prop.n4.iron-tank', position: [46.2, 6.2, -14.2] },
  { asset: 'kit.pipe-straight', position: [38, 2.6, 14.4] },
  { asset: 'kit.pipe-straight', position: [42, 2.6, 14.4] },
  { asset: 'kit.pipe-elbow', position: [46, 2.6, 14.4] },
  { asset: 'kit.pipe-straight', position: [47.4, 2.6, 8], rotationY: Math.PI / 2 },
  { asset: 'kit.gear-medium', position: [33, 1.2, -12], collider: solidDiscCollider(1, 0.23) },
  { asset: 'kit.column-foundry', position: [44, 0, -12] },
  { asset: 'kit.lamp-monumental', position: [37, 0, -13] },

  // ── HITO-04 backdrop (issue #131, RF-086): the REAL `landmark.palacio-
  //    aguas` facade rises east beyond the tank-hall wall — ceramic palace
  //    front (glTF -Z) turned WEST toward the level (rotationY π/2); the
  //    four Ø1.5 m functional conduits stay on its far (east) face, per the
  //    "cerámica al frente, tuberías expuestas atrás" reading. Registry
  //    collider 'none' — pure backdrop; the hall perimeter owns physics
  //    (NONE_ALLOWLIST + verifier exemption).
  { asset: 'landmark.palacio-aguas', position: [90, 0.1, -8], rotationY: Math.PI / 2 },
];

// ---------------------------------------------------------------------------
// Physics floors — the hall slab is SPLIT around the PUZ-04-A tank pit
// (x 35.75..44.25, z −6.25..2.25 sunk to top −2.9): the tank floor, the
// lower passage (alcove) floor + its ceiling, the mezzanine, the float-up
// shelf and the mezzanine stair flight are all plain visible slabs here.
// All hall walk tops stay at y 0.1 (SPEC 06); stair rises are 0.28 m
// (< the 0.35 m autostep, SPEC 13 §10).
// ---------------------------------------------------------------------------

export interface LevelFloorSlab {
  position: Vec3;
  size: Vec3;
  visible?: boolean;
}

/** Mezzanine stair flight (2.62 → 0.1 in nine 0.28 m steps, 0.6 m treads). */
function mezzanineStairs(): LevelFloorSlab[] {
  return Array.from({ length: 9 }, (_, i): LevelFloorSlab => {
    const top = 2.62 - 0.28 * (i + 1);
    return {
      position: [40, -0.4 + (top + 0.4) / 2, -10.3 - 0.6 * i],
      size: [2, top + 0.4, 0.6],
    };
  });
}

export const LEVEL_04_FLOORS: LevelFloorSlab[] = [
  // Hall slab west of the tank pit (x −2..35.75).
  { position: [16.875, -0.4, 0], size: [37.75, 1, 36] },
  // Hall slab east of the pit (x 44.25..50), split around the alcove band.
  { position: [47.125, -0.4, -12.125], size: [5.75, 1, 11.75] }, // z −18..−6.25
  { position: [47.125, -0.4, -5.125], size: [5.75, 1, 2.25] }, // z −6.25..−4
  { position: [47.125, -0.4, 1.125], size: [5.75, 1, 2.25] }, // z 0..2.25
  { position: [47.125, -0.4, 10.125], size: [5.75, 1, 15.75] }, // z 2.25..18
  // Tank floor (pit bottom, top −2.9 — the drained water rests on it).
  { position: [40, -3.4, -2], size: [8.5, 1, 8.5] },
  // Lower passage (alcove) x 44.25..47.75, z −4..0: floor at −2.9.
  { position: [46, -3.4, -2], size: [3.5, 1, 4] },
  // Alcove ceiling (walk top 0.1 — spans the whole alcove band z −4..0 so
  // the east hall walk stays continuous over the underground passage).
  { position: [47.125, -0.4, -2], size: [5.75, 1, 4] },
  // Float-up shelf INSIDE the tank (north wall, top 2.62 — 0.12 freeboard
  // above the FULL level, flush with the raised deck top).
  { position: [40, 2.12, -5.375], size: [4, 1, 1.25] },
  // Mezzanine walkway outside the tank (top 2.62, through the north door).
  { position: [40, 2.12, -8], size: [4, 1, 4] },
  // Stair flight down to the hall floor.
  ...mezzanineStairs(),
];

// ---------------------------------------------------------------------------
// KillVolumes — GLOBAL fall catcher only (RF-139 §12.5). SPEC 09 §N4: water
// NEVER damages, so N4 mounts NO water kill volumes; deep tanks are excluded
// by geometry (gratings/railings) when the puzzle chambers mount.
// ---------------------------------------------------------------------------

export const LEVEL_04_KILL_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  { id: 'kv.n4.global', position: [24, -12, 0], size: [60, 4, 44] },
];

// ---------------------------------------------------------------------------
// Decoration (RF-123): sodium lamp posts per room, rivet rows on the doorway
// jambs, additive light shafts over the two doorways and the reserved
// chamber site. Same instanced presets as N1..N3 (≤ 8 draw calls).
// ---------------------------------------------------------------------------

export const LEVEL_04_DECORATION: DecorRun[] = [
  // Lamp posts (atrium axis + gallery lanes + tank hall).
  ...[
    [4, 8],
    [16, -12],
    [26, 12],
    [36, 8],
    [44, -10],
  ].flatMap(([x, z]): DecorRun[] => [
    { preset: 'lamp-post', origin: [x, 0.1, z], count: 1 },
    { preset: 'lamp-head', origin: [x, 1.7, z], count: 1 },
  ]),
  // Rivet rows on the two doorway jambs.
  ...[-4.1, 10.1].flatMap((z): DecorRun[] => [
    { preset: 'rivet', origin: [12.25, 1.2, z], direction: [1, 0, 0], count: 3, spacing: 1, pitch: 0 },
  ]),
  ...[6.1, 11.9].flatMap((z): DecorRun[] => [
    { preset: 'rivet', origin: [30.25, 1.2, z], direction: [1, 0, 0], count: 3, spacing: 1, pitch: 0 },
  ]),
  // Additive light shafts over the set pieces.
  { preset: 'light-shaft', origin: [12.25, 2.2, -8], count: 1 },
  { preset: 'light-shaft', origin: [30.25, 2.2, 8], count: 1 },
  { preset: 'light-shaft', origin: [40, 2.2, -2], count: 1 },
];

// ---------------------------------------------------------------------------
// Calibration Stations (SPEC 05 §2): st-n4-01 atrio (spawn), st-n4-02 sala
// de tanques (beside the reserved PUZ-04-A chamber site).
// ---------------------------------------------------------------------------

export const LEVEL_04_STATIONS: Array<{ id: string; levelId: string; position: Vec3 }> = [
  { id: 'st-n4-01', levelId: LEVEL_04.id, position: [6, 0.1, 10] },
  { id: 'st-n4-02', levelId: LEVEL_04.id, position: [34, 0.1, 2] },
];

// ---------------------------------------------------------------------------
// Diegetic signs (RF-109): catalog keys resolved via `t` at render time.
// ---------------------------------------------------------------------------

export const LEVEL_04_SIGNS: LevelSignPlacement[] = [
  // Depth/route plate at spawn (faces west, toward the spawn point).
  { text: 'level-04.sign.cota', position: [2.2, 1.8, 8], rotationY: -Math.PI / 2 },
  // Atrium plate by the north door (read while approaching the S-path).
  { text: 'level-04.sign.atrio', position: [10, 1.8, -8], rotationY: Math.PI / 2 },
  // Tank-hall plate by the south door (faces the arriving player).
  { text: 'level-04.sign.tanques', position: [32.4, 1.8, 8], rotationY: Math.PI / 2 },
  // PUZ-04-A instruction plate beside the tank entry window (faces the hall).
  { text: 'level-04.sign.puzle', position: [35.4, 1.8, 3.4], rotationY: Math.PI / 2 },
  // Lower-passage plate INSIDE the tank (on the south wall, at the drained
  // floor — read once inside, facing the chamber).
  { text: 'level-04.sign.paso', position: [40, -1.5, 1.9], rotationY: Math.PI },
  // PUZ-04-B crossing plate at the lane entrance (faces west, the approach).
  { text: 'level-04.sign.cruce', position: [36, 1.8, 15.6], rotationY: Math.PI },
  // PUZ-04-C gallery plate inside the north doorway (faces east, into the maze).
  { text: 'level-04.sign.galerias', position: [13.4, 1.8, -8], rotationY: Math.PI / 2 },
  // Sabueso service-rail plate at the lane crossing (faces north, approach).
  { text: 'level-04.sign.riel', position: [35, 1.8, 11.4], rotationY: Math.PI },
  // Exit plate beside the Válvula #4 console (faces west, the approach).
  { text: 'level-04.sign.salida', position: [46.2, 1.8, 9], rotationY: -Math.PI / 2 },
];

// ---------------------------------------------------------------------------
// Navigation landmarks — dev bridge `__tpLandmark(name)` teleports through
// these; the ordered list IS the documented spawn → tank-hall walk.
// ---------------------------------------------------------------------------

export interface LevelLandmark {
  name: string;
  position: [number, number];
  hint: string;
}

export const LEVEL_04_LANDMARKS: readonly LevelLandmark[] = [
  { name: 'spawn', position: [4, 8], hint: 'atrio — st-n4-01 nearby + cota sign' },
  { name: 'north-door', position: [12, -8], hint: 'atrio → galerías doorway (north side)' },
  { name: 'galleries', position: [21, 0], hint: 'sala de columnas maze — future PUZ-04-C arena' },
  { name: 'south-door', position: [30, 8], hint: 'galerías → sala de tanques doorway (south side)' },
  { name: 'station', position: [34, 2], hint: 'st-n4-02 beside the PUZ-04-A tank' },
  { name: 'chamber-entry', position: [40, 3], hint: 'PUZ-04-A entry window (x 39..41) — drop into the sealed chamber (emitter em.n4.bomba nearby at 33,4)' },
  { name: 'tank-floor', position: [40, -2], hint: 'chamber floor (drained) — rx.n4.bomba at the NW corner pedestal; inject media to fill, inverted to drain' },
  { name: 'mezzanine', position: [40, -8], hint: 'float-up exit: shelf → north door → tv.n4.subida (latch PUZ-04-A.subida); stairs down at z −10..−15.4' },
  { name: 'lower-passage', position: [46, -2], hint: 'drain fully, then walk the east mouth (tv.n4.paso solves PUZ-04-A)' },
  { name: 'crossing', position: [32, 12], hint: 'PUZ-04-B valve-crossing lane (south): engage plate + stations 1→3 + the hound rail behind' },
  { name: 'exit-valve', position: [46, 6], hint: 'Válvula #4 console at the east wall (arms on PUZ-04-B; decision 4 of 8)' },
];

/**
 * HITO-04 note (SPEC 09 §N4 / issue #131): `landmark.palacio-aguas` is
 * PRODUCED and mounted east beyond the tank-hall wall (end of
 * LEVEL_04_KIT) — the kit-composed interior plus the real palace shell.
 * The former `HITO_04_PENDING` placeholder flag is gone: nothing is
 * pending anymore.
 */
export const HITO_04_PENDING = false;

// ---------------------------------------------------------------------------
// PUZ-04-A (E12 part 4, SPEC 09 §N4): the SEALED LEVEL CHAMBER — float a
// platform up, drain to reveal the lower passage. One chamber + one pump
// receiver (`rx.n4.bomba`): phase +1 (plain media injection) FILLS, phase −1
// (inverted, RF-013) DRAINS, no effect holds. Water NEVER damages (no kill
// volumes here); the chamber is entered on purpose through the south entry
// window (a 3 m drop onto the drained floor — safe: falls are not damage)
// and the float is the way out, so the pump lives INSIDE the tank corner
// (reachable at the drained floor level, both directions operable).
//
// Two solutions IN SEQUENCE (both latched in the save registry, RF-087):
//   1. `PUZ-04-A.subida` — fill + ride the floating deck up, step on the
//      2.62 m shelf (flush with the deck top at the FULL level) and cross
//      the north doorway onto the mezzanine (trigger `tv.n4.subida`).
//      Stairs down keep it soft-lock-free.
//   2. `PUZ-04-A` — drop back in, drain fully: the submerged mouth of the
//      LOWER PASSAGE (east wall, y −2.9..−1.0) dries out; walk the alcove
//      (trigger `tv.n4.paso`). The passage trigger only solves AFTER the
//      climb latch — the intended order is legible both ways, and the
//      diegetic WATER MARKS (stain lines at the FULL level and at the
//      passage-mouth crown) read the two target levels on the walls.
//
// Legibility/fairness: interim hold of 16 s per injection (4.5 s fill/drain
// at 1.2 m/s, ample margin) clears the effect so either direction can be
// re-injected; a mid-ride clear just lowers the deck back (re-inject, no
// loss). Deep water blocks nothing by rule — geometry + the water marks
// make the drained state the obvious passage state (SPEC 09 §N4 water rule).
// ---------------------------------------------------------------------------

export interface ChamberWallBox {
  /** Box center (world). */
  position: Vec3;
  /** Full box extents (m). */
  size: Vec3;
}

/**
 * Sealed-chamber SHELL (fixed collision boxes with the three openings):
 * tank interior x 36..44 / z −6..2, walls −3..3.2, thickness 0.5.
 *  - SOUTH entry window x 39..41, y 0.1..2.1 (the 3 m drop-in).
 *  - NORTH mezzanine doorway x 38..42, open above y 2.62.
 *  - EAST lower-passage mouth z −4..0, y −2.9..−1.0 (submerged until drained).
 */
export const LEVEL_04_CHAMBER_WALLS: ChamberWallBox[] = [
  // West wall (solid).
  { position: [35.75, 0.1, -2], size: [0.5, 6.2, 8.5] },
  // East wall, upper band (above the passage mouth).
  { position: [44.25, 1.1, -2], size: [0.5, 4.2, 8.5] },
  // East wall, lower bands flanking the passage mouth (z −4..0 open).
  { position: [44.25, -1.95, -5.125], size: [0.5, 1.9, 2.25] },
  { position: [44.25, -1.95, 1.125], size: [0.5, 1.9, 2.25] },
  // North wall, full-height flanks + low center (doorway above 2.62).
  { position: [36.875, 0.1, -6.25], size: [2.25, 6.2, 0.5] },
  { position: [43.125, 0.1, -6.25], size: [2.25, 6.2, 0.5] },
  { position: [40, -0.19, -6.25], size: [4, 5.62, 0.5] },
  // South wall, full-height flanks + entry window (x 39..41, y 0.1..2.1).
  { position: [37.375, 0.1, 2.25], size: [3.25, 6.2, 0.5] },
  { position: [42.625, 0.1, 2.25], size: [3.25, 6.2, 0.5] },
  { position: [40, -1.45, 2.25], size: [2, 3.1, 0.5] },
  { position: [40, 2.65, 2.25], size: [2, 1.1, 0.5] },
  // Lower passage (alcove) seals: north, south and east ends (the ceiling
  // is a floor slab; the mouth opens into the tank).
  { position: [46, -1.4, -4.25], size: [3.5, 3, 0.5] },
  { position: [46, -1.4, 0.25], size: [3.5, 3, 0.5] },
  { position: [48, -1.4, -2], size: [0.5, 3, 4] },
];

/** Water-mark stain lines: diegetic level hints on the chamber walls. */
export const LEVEL_04_WATER_MARKS = {
  /** Stain line Y levels: FULL surface + the passage-mouth crown. */
  levels: [2.5, -1.0],
  /** Tank interior XZ bounds the lines run along (inset on the walls). */
  minX: 36,
  maxX: 44,
  minZ: -6,
  maxZ: 2,
  wallInset: 0.06,
} as const;

export const LEVEL_04_PUZZLE_A = {
  /** Save-registry puzzle id (final solve — RF-087 persistence). */
  puzzleId: 'PUZ-04-A' as const,
  /** Step-1 latch: the float-up climb (mezzanine trigger). */
  climbFlagId: 'PUZ-04-A.subida',
  /** Pump governance pair (media; invert phase to drain — RF-013). */
  receiverId: 'rx.n4.bomba',
  emitterId: 'em.n4.bomba',
  emitterHz: 45,
  /** Seconds an injected pump effect stays active before the retry clears it. */
  effectHoldS: 16,
  /** Sealed chamber (WaterChamber props). */
  chamber: {
    id: 'chamber.n4.puzle',
    center: [40, 0, -2] as Vec3,
    size: [8, 8] as [number, number],
    minLevel: -2.9,
    maxLevel: 2.5,
  },
  /** Floating deck (raised by the fill; top flush with the shelf at FULL). */
  float: {
    id: 'float.n4.puzle',
    position: [40, -2] as [number, number],
    size: [3, 0.4, 3] as Vec3,
  },
  /** Step-1 trigger: the mezzanine walkway (latches `climbFlagId`). */
  climbTrigger: { id: 'tv.n4.subida', position: [40, 3.3, -8] as Vec3, size: [4, 1.4, 4] as Vec3 },
  /** Step-2 trigger: inside the lower passage (latches `puzzleId`). */
  passageTrigger: { id: 'tv.n4.paso', position: [46, -1.6, -2] as Vec3, size: [3, 2, 4] as Vec3 },
} as const;

// ---------------------------------------------------------------------------
// INTERIOR RAIL HOUND (E12 part 7, SPEC 09 §N4 "Sabueso ×1, riel interior,
// consolida 0 Hz"): one Sabueso patrols a service rail along the tank hall's
// SOUTH wall (z 15.3, x 32..47 — clear of the valve stations at z 12 and of
// the PUZ-04-A chamber). NO SWITCH (the optional `divertedWaypoints`/`
// switchReceiverId` stay unset — the dead track was N3's lesson; this hound
// CONSOLIDATES the 0 Hz treatment): `em.n4.nulo` (0 Hz, RF-017) injected
// into `rx.n4.freno` arms the braking section x 33.5..37 — right at the
// crossing toward station 1 — and the hound tripping it brakes, stalls 12 s
// and resumes at the cautious 2 m/s (SPEC 07 §2), opening a safe window to
// work the west stations. Contact = 30 discharge (1 s cooldown, E05); the
// frontal 30 m line + siren one-shot give fair warning. The ONLY way past
// the hound's lane is timing or the brake — no death paths.
// ---------------------------------------------------------------------------

export const LEVEL_04_HOUND: RailHoundDef = {
  id: 'hound.n4.1',
  railY: 0.12,
  waypoints: [
    [32, 15.3],
    [47, 15.3],
  ],
  brakeReceiverId: 'rx.n4.freno',
  brakeSection: { axis: 'x', from: 33.5, to: 37 },
};

/** Graybox service rail (same two-rail visual convention as N3). */
export interface N4RailSegment {
  position: Vec3;
  length: number;
  axis: 'x' | 'z';
}

export const LEVEL_04_RAILS: N4RailSegment[] = [
  { position: [39.75, 0.06, 15.3], length: 15.5, axis: 'x' },
];

// ---------------------------------------------------------------------------
// GARRISON MOUNTS (E12 part 8, SPEC 07 §5/§6): the N4 base counts are 2
// Watchers + 0 Turrets + 1 Hound (table §5); La Balanza's decision 3 (the
// Válvula #3, levelIndex 4 (1-based) → decision slot 2) rounds them: watcher-patrols ×0.75
// (floor, min 1) with cristal / ×1.25 (ceil, clamped to the 2 defined
// routes) with hierro; turrets +1 with hierro (clamped to the 1 mount
// below), 0 with cristal. The HOUND is not balance-gated (its route is the
// consolidation set piece). E13 (issue #14): the mount now holds a LIVE
// `TurretDef` — Garrison04 renders the pedestal + the real
// `SearchlightTurret` (FSM sweep / beam drain / absorbable motor) instead
// of the inert E12 placeholder.
// ---------------------------------------------------------------------------

export const LEVEL_04_TURRET_MOUNTS: TurretDef[] = [
  // Overlooking the tank hall's south lane (the valve crossing) from the
  // northeast corner: covers the stations and the hound rail approach.
  // Sits on the 1 m pedestal Garrison04 renders (asset base at y 1.0);
  // yaw π·0.75 faces the crossing SW of the mount; ±60° sweep with a 0.3
  // rad downtilt reaches the lane within a 30 m beam.
  {
    id: 'turret.n4.1',
    position: [46, 1.0, -10],
    yaw: Math.PI * 0.75,
    sweepHalfArcRad: Math.PI / 3,
    pitchDownRad: 0.3,
    beamRangeM: 30,
  },
];

// ---------------------------------------------------------------------------
// LEVEL EXIT (E12 part 9, SPEC 09 §N4 "Salida: Válvula #4"): the Balance
// Valve console at the tank hall's EAST end — the exit decision 4 of 8
// (`balanceStore.decisions[3]`). Arms across sessions on the tank-hall
// finale latch (PUZ-04-B — the crossing the console faces; PUZ-04-C and
// -A are geometrically earlier: galleries / chamber). Same shared component
// and 2-step overlay as the N1..N3 valves.
// ---------------------------------------------------------------------------

export const LEVEL_04_BALANCE_VALVE = {
  id: 'balance-valve.n4',
  levelId: LEVEL_04.id,
  /** 0-based slot: decision 4 of 8 (`balanceStore.decisions[3]`). */
  decisionIndex: 3,
  /** Console against the east wall, front facing the arriving player (west). */
  position: [47, 0.1, 6] as Vec3,
  rotationY: -Math.PI / 2,
  /** The tank-hall finale latch arms the valve across sessions. */
  armOnPuzzle: 'PUZ-04-B',
} as const;

// ---------------------------------------------------------------------------
// PUZ-04-B (E12 part 5, SPEC 09 §N4): the VALVE CROSSING — redirect the flow
// at a 3-valve junction WITHOUT flooding the lower level. South lane of the
// tank hall (x 32..47, z 9..15, walk top 0.1): three valve stations under
// the pressure pipe run, numbered 1→3 WEST→EAST (plates + pipe-flow marks).
//
// The run ENGAGES on a floor plate (`tv.n4.cruce`) — nothing times before
// the player commits (PUZ-02-C convention). While engaged each station's
// receiver accepts an injection; operating them IN ORDER solves:
//   - CORRECT station → step chord, the NEXT window starts fresh.
//   - WRONG station or LATE (window expiry) → KIND failure: alarm lamp +
//     alarm chord + PARTIAL reset (the first `keepStepsOnFailure` completed
//     steps survive) — NEVER death (no damage path exists; the water rule
//     holds: the player should smile, not rage). Generous 30 s per step.
// - RF-087: the solve latches in the save registry; sequence progress NEVER
//   persists (remount/death always resets to idle, PUZ-02-C convention).
// ---------------------------------------------------------------------------

export const LEVEL_04_PUZZLE_B = {
  /** Save-registry puzzle id (RF-087 persistence). */
  puzzleId: 'PUZ-04-B' as const,
  /** Band every station accepts (the junction machinery is media-banded). */
  band: 'media' as const,
  hz: 45,
  /**
   * Stations IN OPERATION ORDER (west → east under the pipe run). `id` is
   * the FrequencyNode receiver the player injects at that station.
   */
  stations: [
    { id: 'rx.n4.valvula.1', position: [36, 1.2, 12] as Vec3 },
    { id: 'rx.n4.valvula.2', position: [41, 1.2, 12] as Vec3 },
    { id: 'rx.n4.valvula.3', position: [46, 1.2, 12] as Vec3 },
  ],
  /** Seconds granted per step (generous — failure is legible, never a gotcha). */
  stepWindowS: 30,
  /** Completed steps that SURVIVE a wrong/late operation (partial reset). */
  keepStepsOnFailure: 1,
  /** Engagement floor plate at the west end of the crossing lane. */
  engageTrigger: { id: 'tv.n4.cruce', position: [32.5, 0.9, 12] as Vec3, size: [3, 1.4, 6] as Vec3 },
  /** Junction master ALARM lamp (blinks on failure; band color when solved). */
  alarmLampPosition: [41, 4.6, 12] as Vec3,
} as const;

// ---------------------------------------------------------------------------
// PUZ-04-C (E12 part 6, SPEC 09 §N4): the COLUMN-HALL CROSSING — sneak past
// TWO slow INTRO Watchers across the gallery maze (x 12..30) using the steam
// columns and the door gates, both of which CUT the watchers' sight lines.
//
// - INTRO TUNING IN LEVEL DATA (SPEC 07 §1): both routes ship
//   `patrolSpeedMps: 0.6` (HALF the global 1.2 default — "justos": the
//   player can outwalk the cone sweep). Loops straddle the central corridor
//   north/south; vertical legs only at x 14/26 (clear of the column rows).
// - STEAM COLUMNS (frequency-controlled dynamic occluders, SPEC 07 §0.1
//   condition 2): two columns in the central corridor; injecting MEDIA at
//   the column's receiver (`rx.n4.vapor.1/2`) releases steam for 10 s — the
//   plume REGISTERS as a dynamic DetectionOccluder while active (sensor
//   collider: the player walks THROUGH the steam, the rays do not). Default
//   OFF = sight lines open; the steam is cover the player creates.
// - DOOR GATES ("compuertas"): static half-gates in both gallery doorways
//   (atrio north door, tank hall south door) that permanently cut the
//   diagonal sight lines into the maze — legible "rooms don't see each
//   other" boundaries. Static geometry occludes by default (no registry).
// - "RELOJ" SAFE ZONES (SPEC 09 §N4: zonas seguras visibles): two floor
//   clock markers in the corridor — a ring + a pointer that TRACKS the
//   linked watcher's yaw live (the cone's facing), so the player reads WHEN
//   the lane is safe without opening Visión.
// - SOLVE: traversal puzzle (PUZ-03-C convention — no receiver): the east
//   exit trigger `tv.n4.cruza` latches `PUZ-04-C` (RF-087, idempotent).
// ---------------------------------------------------------------------------

export const LEVEL_04_WATCHER_ROUTES: WatcherRouteDef[] = [
  {
    id: 'watcher.n4.norte',
    waypoints: [
      [14, -9.5],
      [26, -9.5],
      [26, -2.5],
      [14, -2.5],
    ],
    groundY: 0.1,
    patrolSpeedMps: 0.6,
  },
  {
    id: 'watcher.n4.sur',
    waypoints: [
      [14, 9.5],
      [26, 9.5],
      [26, 2.5],
      [14, 2.5],
    ],
    groundY: 0.1,
    patrolSpeedMps: 0.6,
  },
];

/** Static half-gates: cut diagonal sight lines at both gallery doorways. */
export const LEVEL_04_OCCLUDERS: DetectionOccluderDef[] = [
  // Atrio north door (x 12.25, opening z −10..−6): gate slab covers the
  // south half (z −8..−6); the player passes through z −10..−8.
  { id: 'gate.n4.atrio', position: [12.25, 1.25, -7], size: [0.4, 2.5, 2] },
  // Tank-hall south door (x 30.25, opening z 6..10): gate slab covers the
  // north half (z 6..8); the player passes through z 8..10.
  { id: 'gate.n4.tanques', position: [30.25, 1.25, 7], size: [0.4, 2.5, 2] },
];

export const LEVEL_04_PUZZLE_C = {
  /** Save-registry puzzle id (RF-087 persistence, traversal solve). */
  puzzleId: 'PUZ-04-C' as const,
  /** Band the steam receivers accept. */
  band: 'media' as const,
  hz: 45,
  /** Seconds one injected sample keeps the steam plume up (cover window). */
  steamHoldS: 10,
  /**
   * Steam columns in the central corridor: position is the column base,
   * size the steam volume (sensor collider + registered occluder while ON).
   */
  steam: [
    {
      id: 'steam.n4.oeste',
      receiverId: 'rx.n4.vapor.1',
      position: [20, 0, 0] as Vec3,
      size: [1.6, 4, 1.6] as Vec3,
    },
    {
      id: 'steam.n4.este',
      receiverId: 'rx.n4.vapor.2',
      position: [26, 0, 0] as Vec3,
      size: [1.6, 4, 1.6] as Vec3,
    },
  ],
  /** East-exit traversal solve trigger (PUZ-03-C convention: no receiver). */
  solveTrigger: { id: 'tv.n4.cruza', position: [29.2, 0.9, 0] as Vec3, size: [1.6, 1.4, 4] as Vec3 },
  /**
   * "Reloj" floor markers (safe-zone legibility): each tracks its watcher's
   * live yaw — the pointer IS the cone facing, the ring the safe window.
   */
  relojMarkers: [
    { id: 'reloj.n4.norte', watcherId: 'watcher.n4.norte', position: [16, 0.12] as [number, number] },
    { id: 'reloj.n4.sur', watcherId: 'watcher.n4.sur', position: [24, 0.12] as [number, number] },
  ],
} as const;

/**
 * Gallery light foci (detection condition 3, SPEC 07 §0.1): the hall is
 * POOLED — the sodium lamps light the whole maze, so stealth here is about
 * cones + LOS (the intro level), not shadow corridors (those arrive in N5).
 */
export const LEVEL_04_FOCI: LightFocusParams[] = [
  {
    origin: [21, 6, 0],
    direction: [0, -1, 0.05],
    angle: (140 * Math.PI) / 180,
    distance: 18,
    active: true,
  },
];

// ---------------------------------------------------------------------------
// PUZ-04-A/B/C frequency nodes: emitter on the hall floor beside the tank entry;
// receiver INSIDE the tank (on a pedestal stub at the drained floor level)
// so both pump directions stay operable from within the chamber; the three
// PUZ-04-B valve-station receivers along the crossing lane; the two PUZ-04-C
// steam receivers by their columns in the galleries.
// ---------------------------------------------------------------------------

export const LEVEL_04_NODES: FrequencyNodeProps[] = [
  {
    id: LEVEL_04_PUZZLE_A.emitterId,
    kind: 'emitter',
    bands: ['media'],
    hz: LEVEL_04_PUZZLE_A.emitterHz,
    position: [33, 1.2, 4],
    housing: 'turbine',
  },
  {
    id: LEVEL_04_PUZZLE_A.receiverId,
    kind: 'receiver',
    bands: ['media'],
    effects: { media: { direction: 1 } },
    position: [37.5, -1.7, 0.5],
    housing: 'coil',
  },
  ...LEVEL_04_PUZZLE_B.stations.map((station) => ({
    id: station.id,
    kind: 'receiver' as const,
    bands: [LEVEL_04_PUZZLE_B.band],
    hz: LEVEL_04_PUZZLE_B.hz,
    effects: { [LEVEL_04_PUZZLE_B.band]: { direction: 1 as const } },
    position: [station.position[0], station.position[1] - 0.7, station.position[2]] as Vec3,
    housing: 'coil' as const,
    housingRotationY: Math.PI / 2,
  })),
  ...LEVEL_04_PUZZLE_C.steam.map((column) => ({
    id: column.receiverId,
    kind: 'receiver' as const,
    bands: [LEVEL_04_PUZZLE_C.band],
    hz: LEVEL_04_PUZZLE_C.hz,
    effects: { [LEVEL_04_PUZZLE_C.band]: { direction: 1 as const } },
    position: [column.position[0], 1.2, column.position[2] + 1.6] as Vec3,
    housing: 'coil' as const,
  })),
  // Sabueso treatment pair: nullifier emitter (0 Hz, RF-017 — no bands,
  // reads white) + the brake receiver (accepts ONLY the special 0 Hz).
  {
    id: 'em.n4.nulo',
    kind: 'emitter' as const,
    bands: [] as never[],
    hz: 0,
    position: [33, 1.2, 8] as Vec3,
    housing: 'turbine' as const,
  },
  {
    id: 'rx.n4.freno',
    kind: 'receiver' as const,
    bands: [] as never[],
    acceptsZeroHz: true,
    effects: {},
    position: [35, 1.2, 13] as Vec3,
    housing: 'coil' as const,
  },
];

/** Receiver → mechanism map (validator §12.3). */
export const LEVEL_04_MECHANISMS: Record<string, string> = {
  'rx.n4.bomba': 'water-chamber',
  [LEVEL_04_PUZZLE_B.stations[0].id]: 'valve-crossing',
  [LEVEL_04_PUZZLE_B.stations[1].id]: 'valve-crossing',
  [LEVEL_04_PUZZLE_B.stations[2].id]: 'valve-crossing',
  [LEVEL_04_PUZZLE_C.steam[0].receiverId]: 'steam-column',
  [LEVEL_04_PUZZLE_C.steam[1].receiverId]: 'steam-column',
  [LEVEL_04_HOUND.brakeReceiverId]: 'brake-section',
};

/** PUZ-04-A/B/C zone triggers (validator §12.1 inventory). */
export const LEVEL_04_TRIGGER_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  LEVEL_04_PUZZLE_A.climbTrigger,
  LEVEL_04_PUZZLE_A.passageTrigger,
  LEVEL_04_PUZZLE_B.engageTrigger,
  LEVEL_04_PUZZLE_C.solveTrigger,
  // Narrative zone (issue #125): Vance's express-elevator offer fires in the
  // atrium, on the approach to the north doorway (x 8..12, z −11..−5) — right
  // in front of the divider-mounted screen. The spawn (x 4, z 8) stays
  // outside the box.
  { id: 'zone.n4.vance', position: [10, 1.2, -8], size: [4, 3, 6] },
];

// ---------------------------------------------------------------------------
// Narrative (issue #125, SPEC 10 §3 row N4): the mandatory N4 beat — Vance
// offers express elevators if Juan prioritises the towers (seeds La Balanza,
// GDD §4.3; channel `vance-screen`, whose prop the kit mounts on the divider
// wall). UNIQUE + latched like every beat; lines are catalog keys only
// (RF-109) — the Spanish content lives in `core/i18n/es-AR.ts`
// (`story.n4.vance.*`).
// ---------------------------------------------------------------------------

/** N4 story beats (SPEC 10 §3 — Vance refuerza la decisión de la Balanza). */
export const LEVEL_04_STORY_BEATS: StoryBeat[] = [
  {
    id: 'beat.n4.vance-ascensores',
    levelId: LEVEL_04.id,
    channel: 'vance-screen',
    trigger: { kind: 'zone', volumeId: 'zone.n4.vance' },
    lines: ['story.n4.vance.ascensores.1', 'story.n4.vance.ascensores.2'],
    unique: true,
  },
];
