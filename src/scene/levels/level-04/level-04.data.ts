import type { KitPiecePlacement, LevelSignPlacement } from '../levelFramework';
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
 *   - SALA DE TANQUES (x 30..48): st-n4-02 + the RESERVED PUZ-04-A chamber
 *     site (x 36..44, z −6..2, kept FLAT this part — the sealed WaterChamber
 *     mounts exactly there later, so the puzzle never rebuilds the room).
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
  { asset: 'kit.gear-large', position: [4, 1.8, 2.8] }, // atrium rose window hint
  { asset: 'kit.lamp-monumental', position: [9, 0, 13] },
  { asset: 'kit.lamp-monumental', position: [9, 0, -13] },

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

  // ── Sala de tanques (x 30..48): pressure-hall dressing. The RESERVED
  //    PUZ-04-A chamber site (x 36..44, z −6..2) stays CLEAR of kit pieces —
  //    the sealed WaterChamber mounts exactly there in the next part. Iron
  //    tank stand-ins (pipes + giant valves) dress the south/east flanks. ──
  { asset: 'kit.valve-giant', position: [33, 0, 12] },
  { asset: 'kit.pipe-straight', position: [38, 2.6, 14.4] },
  { asset: 'kit.pipe-straight', position: [42, 2.6, 14.4] },
  { asset: 'kit.pipe-elbow', position: [46, 2.6, 14.4] },
  { asset: 'kit.pipe-straight', position: [47.4, 2.6, 8], rotationY: Math.PI / 2 },
  { asset: 'kit.gear-medium', position: [33, 1.2, -12] },
  { asset: 'kit.column-foundry', position: [44, 0, -12] },
  { asset: 'kit.lamp-monumental', position: [37, 0, -13] },
];

// ---------------------------------------------------------------------------
// Physics floors — ONE slab under the whole palace (tops level at y 0.1, no
// step rises on the critical path, SPEC 06). Interior is dry: no pits, no
// water floors this part (the PUZ-04-A chamber brings its own sealed volume).
// ---------------------------------------------------------------------------

export const LEVEL_04_FLOORS: Array<{ position: Vec3; size: Vec3 }> = [
  { position: [24, -0.4, 0], size: [52, 1, 36] }, // x −2..50, z −18..18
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
  { name: 'station', position: [34, 2], hint: 'st-n4-02 beside the reserved PUZ-04-A chamber site' },
  { name: 'chamber-site', position: [40, -2], hint: 'reserved PUZ-04-A sealed-chamber site (x 36..44, z −6..2) — mounts in the next part' },
];

/**
 * HITO-04 placeholder note (SPEC 09 §N4 / docs/blender/ASSET-IDS.md):
 * `landmark.palacio-aguas` (the palace facade/backdrop) is NOT produced yet.
 * This part ships the kit-composed INTERIOR only — the same documented
 * placeholder convention as N2 part 1 (`landmark.usina`); the landmark lands
 * with the E12 art pass. Nothing to mount here yet.
 */
export const HITO_04_PENDING = true;
