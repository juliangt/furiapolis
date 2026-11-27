import type { DamageVolumeKind, FrequencyNodeProps } from '@/entities';
import type { HazardCycleConfig } from '@/core/systems/hazardCycle';
import type { StoryBeat } from '@/core/systems/story';
import type { KitPiecePlacement, LevelSignPlacement } from '../levelFramework';
import { solidDiscCollider } from '../kitColliders';
import type { DecorRun } from '../decorationInstances';
import { LEVELS, SPAWN_CONFIG, type Vec3 } from '@/core/config';

/**
 * LEVEL-02 DATA — "La Usina del Riachuelo" (cota −30 m, SPEC 09 N2).
 *
 * E10 PART 1 — vertical boiler-hall LAYOUT only (no puzzles yet: PUZ-02-A..C
 * land in parts 2-4 and mount their own components; the manifest still lists
 * no puzzles). Pure transforms — `Level02.tsx` maps the arrays onto the
 * framework pieces. First level with ELEVATION: every height change uses
 * KIT-18 walkway-stairs flights (6 steps of 0.25 m < the 0.35 m autostep) or
 * slabs — never a ramp (SPEC 06/13 §10).
 *
 * The hall is an industrial cathedral on the ground ring (x 200..236,
 * z −12..12, top y 0.1) with a central "canal de agua oscura" PIT
 * (x 210..226, z −6..6, floor at y −7 over a kill volume — falls into it
 * respawn at the checkpoint; falls OUTSIDE the pit just land back on the
 * ground ring: replay time, never Stability, per the plan's risk note).
 *
 * The intended route is a COUNTERCLOCKWISE SPIRAL (viewed from above,
 * north = −z) climbing around the pit toward a platform at its CENTER:
 *
 *   ① Spawn + st-n2-01     ground ring, west band (x 200..210)
 *   ② South lane           ground strip z 9..12 east under nothing (the
 *                           elevated ring starts one lane IN, z 6..9)
 *   ③ Flight S1            stairs ground → A (0.1 → 1.6) at x 226..228
 *   ④ Segment A            south elevated ring, top 1.6 (x 210..236, z 6..9)
 *   ⑤ Flight S2            stairs A → B (1.6 → 3.1), rising west at x 208..210
 *   ⑥ Segment B            SW corner, top 3.1 (x 200..208, z 6..9)
 *   ⑦ Flight S3            stairs B → C (3.1 → 4.6), rising north at z 4..6
 *   ⑧ Segment C            west elevated ring, top 4.6 (x 200..203, z −6..4)
 *   ⑨ Flight S4            stairs C → D (4.6 → 6.1), rising north at z −6..−4
 *   ⑩ Segment D            north elevated ring, top 6.1 (x 200..226, z −9..−6)
 *   ⑪ Bridge               over the pit → ⑫ SUMMIT platform at the CENTER
 *                           (x 215..221, z −3..3, top 6.1) with st-n2-02 and
 *                           the future PUZ-02-A arena / Válvula #2 site.
 *
 * Headroom rule (SPEC 13 §10 ≥ 2 m): every elevated segment hovers ≥ 2 m
 * over the walkable ground beneath it EXCEPT segment A (bottom 1.4 m) — the
 * ground lane under A (z 6..9) is therefore blocked by its collider and the
 * ground route uses the outer lane z 9..12 (3 m wide ≥ 1.2 m minimum).
 * Railings (KIT-08, solid, jumpable) dress the OUTER edges of segments whose
 * underside clears 2.5 m+ (B/C/D + bridge sides) — a fall over an unrailed
 * edge lands on the ground ring or (pit edges, deliberately open) respawns
 * at the checkpoint.
 *
 * HITO-03 backdrop (issue #131, RF-086): `landmark.usina` is produced and
 * mounted north beyond the hall walls (end of LEVEL_02_KIT) — "el interior
 * se compone con kit; el hito es la cáscara exterior". Since E10 part 7 the
 * monumental-caldera silhouettes along the north wall are the REAL
 * PROP-N2-01 boilers + the PROP-N2-02 turbine wheel (hero props, see the
 * end of LEVEL_02_KIT). The same kit list also mounts the HITO-06
 * Confitería del Molino Aéreo at the fixed interlude camera composition
 * point (world origin area — invisible during N2 gameplay).
 *
 * Gameplay rules (puzzles, valve, interlude) live in the E10 part blocks
 * below (parts 2-5).
 */

/** Single source of truth: the level manifest from core config. */
export const LEVEL_02 = LEVELS[1];

/** Spawn vector (capsule-derived Y + plate top offset, same as N1). */
export const SPAWN: Vec3 = [
  LEVEL_02.spawn.position[0],
  SPAWN_CONFIG.capsuleHeight / 2 + 0.1,
  LEVEL_02.spawn.position[1],
];

// ---------------------------------------------------------------------------
// Kit layout (registered kit.* ids only — rule 3). Builders mirror level-01.
// ---------------------------------------------------------------------------

/** Straight brick wall run along X at height y (module: 4×0.5×4, base origin). */
function wallRunX(xs: readonly number[], z: number, y = 0): KitPiecePlacement[] {
  return xs.map((x) => ({ asset: 'kit.wall-brick-straight', position: [x, y, z] }));
}
/** Wall run along Z (rotated straight modules). */
function wallRunZ(zs: readonly number[], x: number, y = 0): KitPiecePlacement[] {
  return zs.map((z) => ({
    asset: 'kit.wall-brick-straight',
    position: [x, y, z],
    rotationY: Math.PI / 2,
  }));
}
/** 2×2 m plate-floor row along X (visual; collision comes from the slabs). */
function plateRunX(x0: number, count: number, z: number, y: number): KitPiecePlacement[] {
  return Array.from({ length: count }, (_, i): KitPiecePlacement => ({
    asset: 'kit.plate-floor',
    position: [x0 + i * 2, y, z],
  }));
}
/** 2×2 m plate-floor column along Z (visual; collision comes from the slabs). */
function plateRunZ(z0: number, count: number, x: number, y: number): KitPiecePlacement[] {
  return Array.from({ length: count }, (_, i): KitPiecePlacement => ({
    asset: 'kit.plate-floor',
    position: [x, y, z0 + i * 2],
  }));
}
/** Railing run along X at base height y (2 m solid modules). */
function railingRunX(xs: readonly number[], z: number, y: number): KitPiecePlacement[] {
  return xs.map((x) => ({ asset: 'kit.railing-straight', position: [x, y, z] }));
}
/** Railing run along Z at base height y (rotated 2 m solid modules). */
function railingRunZ(zs: readonly number[], x: number, y: number): KitPiecePlacement[] {
  return zs.map((z) => ({
    asset: 'kit.railing-straight',
    position: [x, y, z],
    rotationY: Math.PI / 2,
  }));
}

export const LEVEL_02_KIT: KitPiecePlacement[] = [
  // ── Hall perimeter: two brick tiers (8 m cathedral walls) + end caps. ──
  ...wallRunX([202, 206, 210, 214, 218, 222, 226, 230, 234], -12.25),
  ...wallRunX([202, 206, 210, 214, 218, 222, 226, 230, 234], -12.25, 4),
  ...wallRunX([202, 206, 210, 214, 218, 222, 226, 230, 234], 12.25),
  ...wallRunX([202, 206, 210, 214, 218, 222, 226, 230, 234], 12.25, 4),
  ...wallRunZ([-10, -6, -2, 2, 6, 10], 199.75),
  ...wallRunZ([-10, -6, -2, 2, 6, 10], 199.75, 4),
  ...wallRunZ([-10, -6, -2, 2, 6, 10], 236.25),
  ...wallRunZ([-10, -6, -2, 2, 6, 10], 236.25, 4),

  // ── The spiral: 4 KIT-18 flights (origin = base of the LOWER end; each
  //    flight rises 1.5 m over 2 m of +X local advance). ──
  { asset: 'kit.walkway-stairs', position: [227, 0.1, 7.5] }, // S1 ground → A
  { asset: 'kit.walkway-stairs', position: [209, 1.6, 7.5], rotationY: Math.PI }, // S2 A → B
  { asset: 'kit.walkway-stairs', position: [202, 3.1, 5], rotationY: Math.PI / 2 }, // S3 B → C
  { asset: 'kit.walkway-stairs', position: [201.5, 4.6, -5], rotationY: Math.PI / 2 }, // S4 C → D

  // ── Elevated walkway plate dressing (visual; slab colliders below). ──
  ...plateRunX(211, 13, 7.5, 1.5), // segment A top 1.6
  ...plateRunX(201, 4, 7.5, 3.0), // segment B top 3.1
  ...plateRunZ(-5, 5, 201.5, 4.5), // segment C top 4.6 (runs along Z)
  ...plateRunX(201, 13, -7.5, 6.0), // segment D top 6.1
  ...plateRunX(216, 3, -4.5, 6.0), // bridge top 6.1
  ...plateRunX(216, 3, -1, 6.0), // summit platform top 6.1
  ...plateRunX(216, 3, 1.5, 6.0), // summit platform south half

  // ── Railings (outer edges only; underside ≥ 2.5 m so ground lanes with
  //    ≥ 2 m headroom stay walkable beneath the floating modules). ──
  ...railingRunX([201, 203, 205, 207], 9.1, 3.1), // B outer (south)
  ...railingRunZ([7, 9], 199.9, 3.1), // B outer (west)
  ...railingRunZ([-5, -3, -1, 1, 3], 199.9, 4.6), // C outer (west)
  ...railingRunX([201, 203, 205, 207, 209, 211, 213, 215, 217, 219, 221, 223, 225], -9.1, 6.1), // D outer (north)
  ...railingRunZ([-7, -8.9], 199.9, 6.1), // D outer (west)
  ...railingRunZ([-4.5, -5.5], 214.9, 6.1), // bridge west side
  ...railingRunZ([-4.5, -5.5], 221.1, 6.1), // bridge east side

  // ── Industrial dressing (foundry columns, gears, valves, pipes, lamps). ──
  { asset: 'kit.column-foundry', position: [202, 0, -10] },
  { asset: 'kit.column-foundry', position: [202, 0, 10] },
  { asset: 'kit.column-foundry', position: [234, 0, -10] },
  { asset: 'kit.column-foundry', position: [234, 0, 10] },
  { asset: 'kit.column-foundry', position: [218, 0, 10] },
  { asset: 'kit.column-foundry', position: [218, 0, -10] },
  // Static dressing gears inside the player band (issue #84): disc proxies.
  { asset: 'kit.gear-large', position: [206, 1.5, -10.5], collider: solidDiscCollider(2.5, 0.625, 0.255) },
  { asset: 'kit.gear-medium', position: [207.5, 1, -10.5], collider: solidDiscCollider(1, 0.23) },
  { asset: 'kit.gear-medium', position: [232, 1, 10.5], collider: solidDiscCollider(1, 0.23) },
  { asset: 'kit.valve-giant', position: [233, 0, -10] },
  { asset: 'kit.valve-giant', position: [204, 0, 10.5] },
  // Overhead pipe runs (≥ 2.2 m: registry 'none' preset allowed, SPEC 13 §2.1).
  { asset: 'kit.pipe-straight', position: [212, 7.5, 10.9] },
  { asset: 'kit.pipe-straight', position: [216, 7.5, 10.9] },
  { asset: 'kit.pipe-elbow', position: [220, 7.5, 10.9] },
  { asset: 'kit.pipe-straight', position: [204, 7.5, -10.9], rotationY: Math.PI / 2 },
  { asset: 'kit.pipe-elbow', position: [204, 7.5, -6.9] },
  // Monumental lamps on the ground ring (spawn corner + far corners).
  { asset: 'kit.lamp-monumental', position: [203, 0, 6] },
  { asset: 'kit.lamp-monumental', position: [209, 0, -10] },
  { asset: 'kit.lamp-monumental', position: [232, 0, 10] },
  { asset: 'kit.lamp-monumental', position: [233, 0, -7] },

  // ── E10 part 7 — hero props (PROP-N2-01/02): monumental boiler battery
  //    (Ø6 × 9 m each) sunk into the north wall and the 20 m turbine wheel
  //    rising behind the NE corner. Backdrop dressing REPLACING the HITO-03
  //    silhouette card (same walk-through-sliver convention — boilers are
  //    sunk z −12.5, registry proxy 'none'; the turbine's support pillars
  //    carry a solid proxy, its wheel disc stays collider-free). The
  //    functional PUZ-02-B boilers stay the procedural gauges (part 3).
  // Monumental calderas protrude ~3.4 m into the hall past the north wall
  // (z -12.25) — well inside the player band (issue #84): fitted cylinder
  // proxies over the drum (glb bbox r ~3.3, y -4.5..4.5 sunk into the wall).
  { asset: 'prop.n2.boiler', position: [203.5, 0.1, -12.5], collider: solidDiscCollider(3.2, 4.4, 4.5) },
  { asset: 'prop.n2.boiler', position: [209, 0.1, -12.5], collider: solidDiscCollider(3.2, 4.4, 4.5) },
  { asset: 'prop.n2.boiler', position: [214.5, 0.1, -12.5], collider: solidDiscCollider(3.2, 4.4, 4.5) },
  { asset: 'prop.n2.turbine', position: [227.5, 10.6, -12.5] },

  // ── HITO-03 backdrop (issue #131, RF-086): the REAL `landmark.usina`
  //    shell now rises north beyond the hall's 8 m walls (chimneys to
  //    60 m — the cathedral silhouette reads over the brickwork). Front
  //    facade (glTF -Z after export) turned SOUTH toward the hall
  //    (rotationY π). Registry collider 'none' — pure backdrop; the hall
  //    walls own the physics (NONE_ALLOWLIST + verifier exemption).
  { asset: 'landmark.usina', position: [218, 0.1, -95], rotationY: Math.PI },

  // ── HITO-06 interlude backdrop (issue #131): the Confitería del Molino
  //    Aéreo mounted at the fixed `confiteria` camera composition point
  //    (camera.config pose frames it — see camera.config.ts). 200 m west
  //    of the hall, so it never shows during N2 gameplay; the interlude
  //    drift (RF-088) flies over it. Front (glTF -Z) turned south-east
  //    toward the drift camera (rotationY π). No collider (backdrop).
  { asset: 'landmark.molino-aereo', position: [0, 0, -22], rotationY: Math.PI },
];

// ---------------------------------------------------------------------------
// Physics floors — fixed CuboidColliders under every walkable area (kit
// plate-floor pieces are VISUAL only). Ground ring top y 0.1; the elevated
// spiral slabs are 0.2 m thick (walkway plates sit on top); the pit floor
// sits at y −7 under the canal kill volume.
// ---------------------------------------------------------------------------

export interface LevelFloorSlab {
  position: Vec3;
  size: Vec3;
  visible?: boolean;
}

export const LEVEL_02_FLOORS: LevelFloorSlab[] = [
  // Ground ring (split around the central pit x 210..226, z −6..6).
  { position: [205, -0.4, 0], size: [10, 1, 24] }, // west band
  { position: [231, -0.4, 0], size: [10, 1, 24] }, // east band
  { position: [218, -0.4, 9], size: [16, 1, 6] }, // south band
  { position: [218, -0.4, -9], size: [16, 1, 6] }, // north band
  // Elevated spiral slabs (0.2 m thick; tops = center y + 0.1).
  { position: [223, 1.5, 7.5], size: [26, 0.2, 3] }, // A south ring, top 1.6
  { position: [204, 3.0, 7.5], size: [8, 0.2, 3] }, // B SW corner, top 3.1
  { position: [201.5, 4.5, -1], size: [3, 0.2, 10] }, // C west ring, top 4.6
  { position: [213, 6.0, -7.5], size: [26, 0.2, 3] }, // D north ring, top 6.1
  { position: [218, 6.0, -4.5], size: [6, 0.2, 3] }, // bridge over the pit
  { position: [218, 6.0, 0], size: [6, 0.2, 6] }, // SUMMIT center platform
  // Central pit (canales de agua oscura): shell walls + floor 7 m down.
  { position: [210, -3.45, 0], size: [0.5, 7, 12] },
  { position: [226, -3.45, 0], size: [0.5, 7, 12] },
  { position: [218, -3.45, -6], size: [16, 7, 0.5] },
  { position: [218, -3.45, 6], size: [16, 7, 0.5] },
  { position: [218, -7.1, 0], size: [16, 0.2, 12] },
];

// ---------------------------------------------------------------------------
// Decoration (RF-123): rivet rows on the hall walls, ceiling stringers,
// sodium lamp posts + emissive heads, additive light shafts over the pit and
// the summit. Same 4 instanced presets as N1 (≤ 8 draw calls, budget < 50).
// ---------------------------------------------------------------------------

export const LEVEL_02_DECORATION: DecorRun[] = [
  // Rivet rows, hall walls (z ±12.25), two heights.
  ...[-12.19, 12.19].flatMap((z): DecorRun[] => [
    { preset: 'rivet', origin: [201, 2.2, z], direction: [1, 0, 0], count: 17, spacing: 1, pitch: Math.PI / 2 },
    { preset: 'rivet', origin: [201, 5.8, z], direction: [1, 0, 0], count: 17, spacing: 1, pitch: Math.PI / 2 },
  ]),
  // Rivet rows, end caps (x 199.75 / 236.25).
  ...[199.69, 236.31].flatMap((x): DecorRun[] => [
    { preset: 'rivet', origin: [x, 2.2, -11], direction: [0, 0, 1], count: 11, spacing: 1, pitch: 0 },
    { preset: 'rivet', origin: [x, 5.8, -11], direction: [0, 0, 1], count: 11, spacing: 1, pitch: 0 },
  ]),
  // Ceiling stringers across the hall crown.
  { preset: 'beam', origin: [206, 8.2, -11], direction: [0, 0, 1], count: 5, spacing: 5.4 },
  { preset: 'beam', origin: [218, 8.2, -11], direction: [0, 0, 1], count: 5, spacing: 5.4 },
  { preset: 'beam', origin: [230, 8.2, -11], direction: [0, 0, 1], count: 5, spacing: 5.4 },
  // Sodium lamp posts (ground ring; posts ride the 0.1 slab like N1).
  ...[
    [206, 11],
    [218, -11],
    [231, 11],
    [228, -11],
    [201.5, -2],
    [234, 3],
  ].flatMap(([x, z]): DecorRun[] => [
    { preset: 'lamp-post', origin: [x, 1.6, z], count: 1 },
    { preset: 'lamp-head', origin: [x, 3.2, z], count: 1 },
  ]),
  // Additive light shafts (cheap volumetric) over the set pieces.
  { preset: 'light-shaft', origin: [206, 2.6, 9], count: 1 },
  { preset: 'light-shaft', origin: [218, 2.2, 0], count: 1 },
  { preset: 'light-shaft', origin: [218, 7.5, 0], count: 1 },
  { preset: 'light-shaft', origin: [213, 7.3, -7.5], count: 1 },
];

// ---------------------------------------------------------------------------
// Calibration Stations (SPEC 05 §2): st-n2-01 at the spawn ring, st-n2-02 on
// the SUMMIT center platform (the future PUZ-02-A goal / Válvula #2 spot).
// ---------------------------------------------------------------------------

export const LEVEL_02_STATIONS: Array<{ id: string; levelId: string; position: Vec3 }> = [
  { id: 'st-n2-01', levelId: LEVEL_02.id, position: [206, 0, 9] },
  { id: 'st-n2-02', levelId: LEVEL_02.id, position: [218, 6.1, 0] },
];

// ---------------------------------------------------------------------------
// KillVolumes — the canal pit (fall = checkpoint respawn; the pit is the
// ONLY deadly fall: every other fall lands back on the ground ring) plus the
// mandatory global catcher spanning the whole level footprint (RF-139 §12.5).
// ---------------------------------------------------------------------------

export const LEVEL_02_KILL_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  { id: 'kv.n2.canal', position: [218, -5, 0], size: [16, 4, 12] },
  { id: 'kv.n2.global', position: [218, -9, 0], size: [40, 4, 28] },
];

// ---------------------------------------------------------------------------
// Steam hazards (E10 part 5, SPEC 09 N2: "el vapor es intermitente", RF-133 /
// SPEC 13 §9). Intermittent `steam-jet` DamageVolumes along the ROUTES — one
// per stretch of the Part-1 journey, never ON top of a puzzle actor (gauges,
// receivers, pads keep clear). The 20/s rate lives in `harmony.config.ts`
// (SPEC 05 §1.1; same-source rule: two jets touching at once still cost one
// source's rate). Cycles are staggered per jet via `phaseS` so the route
// reads as a rhythm (SPEC 13 §9: period/on/phase all in level data; the
// game-clock wave freezes while paused, RF-137). Center y = walk top + 1.0
// (same convention as N1's jets: the 2 m box covers capsule height).
// ---------------------------------------------------------------------------

export interface LevelSteamJet {
  id: string;
  kind: DamageVolumeKind;
  position: Vec3;
  size: Vec3;
  /** Staggered on/off square wave (RF-133). */
  cycle: HazardCycleConfig;
}

export const LEVEL_02_DAMAGE_VOLUMES: LevelSteamJet[] = [
  // Ground south lane, just west of the S1 climb base (walk line z 9..12).
  { id: 'dv.n2.vapor-1', kind: 'steam-jet', position: [224, 1.1, 10.5], size: [1.5, 2, 1.5], cycle: { periodS: 4, onDurationS: 2, phaseS: 0 } },
  // Segment A mid-walkway (pit edge open at z 6 — dodge by hugging the rail).
  { id: 'dv.n2.vapor-2', kind: 'steam-jet', position: [219, 2.6, 7.5], size: [1.5, 2, 1.5], cycle: { periodS: 4, onDurationS: 1.8, phaseS: 1.3 } },
  // Segment B, east of the S3 stairs (clear of em.n2.calderas at x 203.5 and
  // caldera-3's gauge at x 205).
  { id: 'dv.n2.vapor-3', kind: 'steam-jet', position: [206.5, 4.1, 8.3], size: [1.5, 2, 1.5], cycle: { periodS: 3.5, onDurationS: 1.6, phaseS: 0.8 } },
  // Segment C, mid-ring between S3 and S4.
  { id: 'dv.n2.vapor-4', kind: 'steam-jet', position: [201.5, 5.6, 0], size: [1.5, 2, 1.5], cycle: { periodS: 3, onDurationS: 1.5, phaseS: 0.4 } },
  // Segment D, mid-ring after flight S4 (clear of caldera-4's gauge at x 206).
  { id: 'dv.n2.vapor-5', kind: 'steam-jet', position: [213, 7.1, -7.5], size: [1.5, 2, 1.5], cycle: { periodS: 4, onDurationS: 1.6, phaseS: 2.1 } },
  // Bridge over the pit — the only hazard on the summit approach.
  { id: 'dv.n2.vapor-6', kind: 'steam-jet', position: [218, 7.1, -4.5], size: [1.5, 2, 1.5], cycle: { periodS: 3, onDurationS: 1.2, phaseS: 1 } },
];

// ---------------------------------------------------------------------------
// Diegetic signs (RF-109): catalog keys resolved via `t` at render time.
// ---------------------------------------------------------------------------

export const LEVEL_02_SIGNS: LevelSignPlacement[] = [
  // Depth plate at spawn, mounted on the west cap wall (faces east).
  { text: 'level-02.sign.cota', position: [200.6, 1.8, 9], rotationY: Math.PI / 2 },
  // Route hint beside flight S1 (mounted on the east cap wall, faces west —
  // readable while walking the ground ring toward the climb).
  { text: 'level-02.sign.calderas', position: [235.6, 2.5, 7.5], rotationY: -Math.PI / 2 },
  // Summit plate on the center platform (faces −z, toward the bridge arrival).
  { text: 'level-02.sign.cima', position: [218, 6.9, 2.5], rotationY: Math.PI },
  // PUZ-02-A hint plate at the canal edge beside the piston receiver (faces
  // east, readable while standing at the boarding spot). Written as a catalog
  // key with the Invert glyph token (RF-109, same pattern as N1's workshop).
  { text: 'level-02.sign.pistones', position: [207.4, 1.5, 3.5], rotationY: Math.PI / 2 },
  // PUZ-02-B hint plate beside the caldera-1 gauge (SE corner boiler; faces
  // west along the south ground lane). Invert glyph token (RF-109).
  { text: 'level-02.sign.presion', position: [235.6, 2, 10.2], rotationY: -Math.PI / 2 },
  // PUZ-02-C hint plate beside the engagement pad on the west band (mounted
  // on the west cap wall, faces east — read while standing on the pad).
  { text: 'level-02.sign.valvula', position: [200.6, 1.6, 1], rotationY: Math.PI / 2 },
  // Válvula #2 plate on the summit (faces north, toward the bridge arrival —
  // same convention as `sign.cima`): names the Confitería del Molino Aéreo as
  // the place the valve decision leads to (the slot-2 interlude's diegetic
  // announce; the grant itself rides the decision through the interlude
  // machinery — core/systems/interlude.ts, SPEC 09 §Interludios).
  { text: 'level-02.sign.molino', position: [216.2, 8.2, 2.7], rotationY: Math.PI },
];

// ---------------------------------------------------------------------------
// Navigation landmarks — dev bridge `__tpLandmark(name)` teleports through
// these; the ordered list IS the documented start → summit walk.
// ---------------------------------------------------------------------------

export interface LevelLandmark {
  name: string;
  position: [number, number];
  hint: string;
}

export const LEVEL_02_LANDMARKS: readonly LevelLandmark[] = [
  { name: 'spawn', position: [203, 9], hint: 'ground ring west — st-n2-01 + cota sign' },
  { name: 'south-lane', position: [220, 10.5], hint: 'outer ground lane z 9..12 (segment A blocks z 6..9)' },
  { name: 'climb-base', position: [227, 7.5], hint: 'flight S1: ground → segment A (top 1.6)' },
  { name: 'walk-a', position: [218, 7.5], hint: 'segment A, south elevated ring (top 1.6); pit edge open at z 6' },
  { name: 'walk-b', position: [204, 7.5], hint: 'segment B after flight S2 (top 3.1)' },
  { name: 'walk-c', position: [201.5, 1], hint: 'segment C after flight S3 (top 4.6)' },
  { name: 'walk-d', position: [213, -7.5], hint: 'segment D after flight S4 (top 6.1)' },
  { name: 'bridge', position: [218, -4.5], hint: 'bridge over the canal pit — pit edges open (kill volume below)' },
  { name: 'summit', position: [218, 0], hint: 'SUMMIT center platform — st-n2-02 + future PUZ-02-A / Válvula #2' },
  { name: 'pistons', position: [207.5, 1.5], hint: 'PUZ-02-A boarding edge — emitter + receiver on the west band, pistons in the pit at z 0' },
  { name: 'boiler-1', position: [232, 9.8], hint: 'PUZ-02-B caldera-1 gauge — ground SE corner (faces north)' },
  { name: 'boiler-2', position: [232, 7.5], hint: 'PUZ-02-B caldera-2 gauge — segment A east end (faces west)' },
  { name: 'boiler-3', position: [204.5, 6.6], hint: 'PUZ-02-B caldera-3 gauge — segment B (faces north); em.n2.calderas repeater beside it' },
  { name: 'boiler-4', position: [206.5, -6.6], hint: 'PUZ-02-B caldera-4 gauge — segment D (faces south)' },
  { name: 'valve-pad', position: [207.5, 1], hint: 'PUZ-02-C engagement pad — starts the 90 s cycle (em.n2.pistones beside it for a fresh sample)' },
  { name: 'master-valve', position: [218, -1.5], hint: 'PUZ-02-C master valve on the summit north edge — governor dial + rx.n2.valvula over it' },
  { name: 'balance-valve', position: [216.5, 1.5], hint: 'Válvula #2 console on the summit south edge — decision 2 + ranura-2 interlude' },
];

// ---------------------------------------------------------------------------
// PUZ-02-A — alternating piston climb with inverted phase (E10 part 2, SPEC 09
// N2: "escalar la sala central alternando pistones ascendentes y descendentes
// con fase invertida"). The climb is a direct route from the WEST ground band
// (top 0.1, fully walkable up to the pit edge x 210) up to the SUMMIT center
// platform (top 6.1), replacing the long spiral as the mechanic's schoolhouse:
//
//   piston 1 (x 211.6, z 0):  deck top 1.0 ↔ 3.55   (low ↔ MID hand-off)
//   piston 2 (x 214.0, z 0):  deck top 3.55 ↔ 6.1   (MID ↔ HIGH, flush with
//                                                    the summit slab edge)
//
// PHASE SEMANTICS (SPEC 03 §3.2/§3.3 — the receiver decides what inverted
// means): `rx.n2.pistones`'s MEDIA table carries `direction: 1`. Injecting a
// NORMAL (phase +1) sample delivers direction +1 → piston 1 (the lower one)
// starts cycling and piston 2 stays parked at MID (its mount pose). Injecting
// with the slot INVERTED (Q, phase −1) negates the tabled direction (RF-013)
// to −1 → piston 2 cycles MID↔HIGH. Only the inverted injection reaches the
// summit: a normal-only climb tops out at MID (piston 1, 3.55), 2.55 m short
// of the 6.1 platform (unjumpable), and an inverted-only start leaves piston 1
// parked at LOW (1.0) with piston 2's lowest reachable deck at 3.55 — 3.45 m
// over the ground, also unjumpable. Invert is mandatory; mis-phases are
// self-correcting (the receiver frees after every accepted injection, so the
// player can re-inject the other phase from where they stand).
// ---------------------------------------------------------------------------

/**
 * Boiler receivers + a MEDIA repeater (SPEC 13 §12.7 rule: a sample needed
 * after a risk stretch has a nearby emitter — the repeater stands on segment
 * B beside caldera-3, so a death anywhere on the spiral never strands the
 * 40 Hz sample). Receivers float over each gauge (the boiler dressing carries
 * the body; the node-coil housing only fits ground-level nodes).
 */
const BOILER_RECEIVER_NODES: FrequencyNodeProps[] = [
  { id: 'rx.n2.caldera-1', kind: 'receiver', bands: ['media'], effects: { media: { direction: 1 } }, position: [234, 2.7, 8.95] },
  { id: 'rx.n2.caldera-2', kind: 'receiver', bands: ['media'], effects: { media: { direction: 1 } }, position: [231.35, 4.2, 7.5] },
  { id: 'rx.n2.caldera-3', kind: 'receiver', bands: ['media'], effects: { media: { direction: 1 } }, position: [205, 5.7, 5.75] },
  { id: 'rx.n2.caldera-4', kind: 'receiver', bands: ['media'], effects: { media: { direction: 1 } }, position: [206, 8.7, -6.25] },
];

export const LEVEL_02_NODES: FrequencyNodeProps[] = [
  // MEDIA source beside the boarding edge (self-contained panel, like N1's
  // substation): the player absorbs 40 Hz, then injects — normal and/or
  // inverted — into the receiver watching the pit.
  { id: 'em.n2.pistones', kind: 'emitter', bands: ['media'], hz: 40, position: [207.5, 1.2, -0.5], housing: 'turbine', housingRotationY: Math.PI / 2 },
  {
    id: 'rx.n2.pistones',
    kind: 'receiver',
    bands: ['media'],
    // direction 1 = "normal phase drives the LOWER piston" (see puzzle block).
    effects: { media: { speedScale: 1, direction: 1 } },
    position: [207.5, 1.2, 2.5],
    housing: 'coil',
    housingRotationY: Math.PI / 2,
  },
  // MEDIA repeater on segment B, beside the caldera-3 gauge (spec §12.7).
  { id: 'em.n2.calderas', kind: 'emitter', bands: ['media'], hz: 40, position: [203.5, 4.3, 7.5] },
  // PUZ-02-B receivers: one per boiler, floating over each gauge.
  ...BOILER_RECEIVER_NODES,
  // PUZ-02-C receiver: floats over the master valve on the summit (media
  // band, direction 1 — any phase injection disarms; busy-locked until the
  // cycle runs, see MasterValve).
  {
    id: 'rx.n2.valvula',
    kind: 'receiver',
    bands: ['media'],
    effects: { media: { direction: 1 } },
    position: [218, 8.4, -2.3],
  },
];

/** Receiver → mechanism map (validator §12.3: every receiver is consumed). */
export const LEVEL_02_MECHANISMS: Record<string, string> = {
  'rx.n2.pistones': 'piston-climb',
  'rx.n2.caldera-1': 'boiler-pressure',
  'rx.n2.caldera-2': 'boiler-pressure',
  'rx.n2.caldera-3': 'boiler-pressure',
  'rx.n2.caldera-4': 'boiler-pressure',
  'rx.n2.valvula': 'master-valve',
};

export const LEVEL_02_PISTONS = {
  /** Save-registry puzzle id (RF-087 family persistence latch). */
  puzzleId: 'PUZ-02-A' as const,
  /** Receiver that powers the climb (normal MEDIA phase; invert flips it). */
  receiverId: 'rx.n2.pistones',
  /** Deck body extents [x, y, z] (top = center y + 0.25). */
  size: [2, 0.5, 2] as Vec3,
  /** Piston cruise speed m/s (slow: readable rhythm + safe ride). */
  cruiseSpeed: 1.3,
  /** Ease-in/out acceleration m/s² (visible mechanical ease). */
  accel: 3,
  /** Dwell at each extreme, s (hop-timing readability). */
  dwellS: 1.6,
  /** Visual shaft length under each deck, m (dressing only, no collider). */
  shaftLength: 3,
  pistons: [
    {
      key: 'bajo',
      carrierId: 'carrier.n2.piston-1',
      /** Deck CENTER at the LOW rest extreme (mount pose; top = 1.0). */
      origin: [211.6, 0.75, 0] as Vec3,
      /** Deck CENTER at the MID extreme (top = 3.55, hand-off height). */
      target: [211.6, 3.3, 0] as Vec3,
    },
    {
      key: 'alto',
      carrierId: 'carrier.n2.piston-2',
      /** Deck CENTER at MID (mount pose; parked there until inverted). */
      origin: [214, 3.3, 0] as Vec3,
      /** Deck CENTER at HIGH (top = 6.1, flush with the summit slab edge). */
      target: [214, 5.85, 0] as Vec3,
    },
  ],
};

// ---------------------------------------------------------------------------
// PUZ-02-B — 4 boilers with visible gauges, pressure stabilization (E10 part
// 3, SPEC 09 §N2: "equilibrar 4 calderas (inyectar la misma frecuencia media
// con distintas fases según el medidor)"). PURE MODEL lives in
// `core/systems/pressure.ts`; the tuning constants live HERE (level data =
// mechanism constants, SPEC 13 §12.2):
//
//   - NORMAL-phase injection (direction +1) RAISES pressure by `injectStep`.
//   - INVERTED-phase injection (RF-013 negates `direction`) LOWERS it.
//   - Every boiler LEAKS toward ambient at `leakPerSecond` → tuning the last
//     boiler drains the first: the solve requires all 4 inside the stable
//     band SIMULTANEOUSLY (latched the instant the condition holds; SPEC 09
//     defines no hold timer).
//   - Initial pressures are tuned so each boiler needs a DIFFERENT mix of
//     phases (see pressure.test.ts: 2·normal / 1·inverted / 1·normal /
//     3·normal), and a boiler over the band visibly vents (steam puff) —
//     "according to the gauge" reads without any HUD.
//
// ROUTE GATING DECISION (plan intent: puzzles gate progression): the four
// receivers sit ON the Part-1 spiral's segments (ground south lane → A 1.6 →
// C 4.6 → D 6.1), each out of inject range from any other segment, so the
// spiral IS the puzzle's route — traversal is inherent, no extra gate is
// bolted onto the stairs. The summit itself stays reachable by both routes
// (spiral + pistons, PUZ-02-A being the schoolhouse); PUZ-02-C (part 4,
// master valve, ON the summit) will consume the PUZ-02-B latch as its gate —
// that is where progression actually funnels.
// ---------------------------------------------------------------------------

export const LEVEL_02_BOILERS = {
  /** Save-registry puzzle id (RF-087 family persistence latch). */
  puzzleId: 'PUZ-02-B' as const,
  /** Receiver consumed per boiler (media band, one per spiral segment). */
  receiverIds: [
    'rx.n2.caldera-1',
    'rx.n2.caldera-2',
    'rx.n2.caldera-3',
    'rx.n2.caldera-4',
  ],
  /** Stable band (normalized 0..1) — gauges paint it as a colored arc. */
  stableMin: 0.45,
  stableMax: 0.65,
  /** Delta of ONE accepted injection (signed by the delivered phase). */
  injectStep: 0.2,
  /** Passive leak toward ambient, units/s (slow: tour-paced, not punishing). */
  leakPerSecond: 0.004,
  /** Boiler rating clamp. */
  maxPressure: 1,
  /** Initial pressure per boiler — each demands a different phase mix. */
  initialPressures: [0.2, 0.8, 0.35, 0] as const,
  /** Boiler shell radius/height m (procedural dressing, no collider). */
  radius: 1.15,
  height: 2.4,
  /** Per-boiler placement: floor point under the boiler base + yaw facing
      (where the gauge + receiver side points, toward its walkway). */
  boilers: [
    { key: 'sur', base: [234, 0.1, 11] as Vec3, rotationY: Math.PI }, // ground SE corner, gauge faces north (−z)
    { key: 'este', base: [233.4, 1.6, 7.5] as Vec3, rotationY: -Math.PI / 2 }, // segment A east end, gauge faces west (−x)
    { key: 'sudoeste', base: [205, 3.1, 7.8] as Vec3, rotationY: Math.PI }, // segment B, gauge faces north (−z)
    { key: 'norte', base: [206, 6.1, -8.3] as Vec3, rotationY: 0 }, // segment D, gauge faces south (+z)
  ],
} as const;

// ---------------------------------------------------------------------------
// PUZ-02-C — master valve with a 90 s in-scene timer (E10 part 4, SPEC 09
// §N2: "desactivar la válvula maestra antes del estallido (timer de 90 s,
// legible en escena)"). PURE MODEL lives in `core/systems/timer.ts` (+ the
// scene runtime in `masterValveRuntime.ts`); the tuning constants live HERE
// (level data = mechanism constants, SPEC 13 §12.2):
//
// FLOW (tension puzzle — the whole level is the timer's arena):
//   1. GATE: PUZ-02-B solved arms the master valve (part-3 decision: C
//      consumes the B latch). Unsolved, the pad is inert and the receiver is
//      busy-locked (injections reject — §7 case 2).
//   2. ENGAGE (fair start): stepping on the PAD beside the piston boarding
//      panel (west band, x 207.5 — the climb's base) starts the 90 s cycle.
//      The player chooses when to engage; nothing ticks before that.
//   3. RACE: climb to the summit (pistons — the fast route — or the spiral)
//      and inject MEDIA 40 Hz into `rx.n2.valvula`, floating over the valve
//      on the summit's north edge. The pad's panel emitter (`em.n2.pistones`,
//      40 Hz) is right beside the trigger, so a fresh sample is always one
//      absorb away (SPEC 13 §12.7 spirit: the sample exists where the cycle
//      starts).
//   4. TIMER READING (never HUD): the valve carries a mechanical governor —
//      a flywheel that winds DOWN as the cycle drains plus a red alarm lamp
//      blinking faster in the last stretch — legible from the climb, the
//      spiral ring D and the summit itself.
//   5. SOLVE: injection during a running cycle latches `PUZ-02-C` (valve
//      disarmed: wheel stopped, lamp steady band-color). Persisted via the
//      save registry (RF-087).
//   6. FAILURE (legible, recoverable): expiry fires an alarm chord + red
//      flash, then a checkpoint reset (`player:fell` emission — same channel
//      as the kill volumes). No soft-lock: the pad re-arms and the cycle
//      state NEVER persists (a remount or death always resets to idle — no
//      half-run resumes).
//
// BALANZA (SPEC 05 §4.2): the `timer-window` consumer scales the cycle
// duration (cristal ×0.9 harder / hierro ×1.1 gentler), applied at engage
// time by `MasterValve` via `useBalanceScaledParams` — never mid-cycle.
// ---------------------------------------------------------------------------

export const LEVEL_02_VALVE = {
  /** Save-registry puzzle id (RF-087 family persistence latch). */
  puzzleId: 'PUZ-02-C' as const,
  /** PUZ-02-B latch that arms the valve (the part-3 gating decision). */
  gatePuzzleId: 'PUZ-02-B' as const,
  /** Receiver over the valve — the disarming injection target (media band). */
  receiverId: 'rx.n2.valvula',
  /** Engagement trigger id (pad on the west band, at the climb's base). */
  triggerId: 'tv.n2.valvula',
  /** Cycle duration, s (SPEC 09 §N2: 90 s; Balanza scales ±10%). */
  cycleDurationS: 90,
  /** Engagement pad: trigger box CENTER + full extents (m). */
  padCenter: [207.5, 1.1, 1] as Vec3,
  padSize: [4, 2.2, 3] as Vec3,
  /** Valve assembly: base point on the summit's north edge + yaw facing
      (faces SOUTH toward the platform — the dial reads from the climb). */
  valveBase: [218, 6.1, -2.3] as Vec3,
  rotationY: 0,
} as const;

// ---------------------------------------------------------------------------
// E10 part 6 — narrative (SPEC 10 §3/§6, RF-091/RF-094): the mandatory N2
// beat — Clara warns about the boiler pressure ("la Usina respira mal") —
// fires on a zone trigger at the ENTRY to the boiler row (the south ground
// lane, just before the SE-corner caldera-1 and the S1 climb base). The spawn
// (x 203) stays far OUTSIDE the volume so the beat fires on approach, not on
// load. UNIQUE: latched into the save at start, never replayed on re-entry,
// death or reload (same semantics as N1's beats). Lines are catalog keys only
// (RF-109) — the Spanish content lives in `core/i18n/es-AR.ts` (`story.n2.*`).
// ---------------------------------------------------------------------------

/** Clara zone trigger: box across the south ground lane, east half. */
export const LEVEL_02_TRIGGER_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  // x 224..232, z 8.5..12.5: spans the walkable outer lane (z 9..12) so the
  // player cannot walk past caldera-1 without crossing it; spawn far west.
  { id: 'zone.n2.calderas', position: [228, 1.2, 10.5], size: [8, 3, 4] },
];

/** N2 story beats (SPEC 10 §3 — la Usina respira mal; urgencia del timer). */
export const LEVEL_02_STORY_BEATS: StoryBeat[] = [
  {
    id: 'beat.n2.clara-calderas',
    levelId: LEVEL_02.id,
    channel: 'clara-tube',
    trigger: { kind: 'zone', volumeId: 'zone.n2.calderas' },
    lines: [
      'story.n2.clara.presion.1',
      'story.n2.clara.presion.2',
      'story.n2.clara.presion.3',
    ],
    unique: true,
  },
];

/** PUZ-02-C pad trigger placement (Level02 mounts the generic TriggerVolume). */
export const LEVEL_02_VALVE_TRIGGER = {
  id: LEVEL_02_VALVE.triggerId,
  position: LEVEL_02_VALVE.padCenter,
  size: LEVEL_02_VALVE.padSize,
} as const;

// ---------------------------------------------------------------------------
// VÁLVULA #2 (E10 part 5, SPEC 05 §4.1 / SPEC 09 N2 "Salida: Válvula #2") —
// the campaign-loop `game.balance-valve` console at the END of the level,
// on the summit's south edge (the master valve keeps the north edge). Arms on
// the PUZ-02-C latch (the level's exit puzzle — a save restored past the
// disarm still offers the pending decision, same semantics as N1's valve);
// `level:completed` (emitted by MasterValve on the disarm) arms it this
// session too. Confirming records decision balance[2] (decisionIndex 1) —
// irreversible — whose `balance:decision-confirmed` (index 2) ALSO fires the
// slot-2 interlude (core/systems/interlude.ts: the Confitería del Molino
// Aéreo grants ranura 2 diegetically — SPEC 09 §Interludios; the summit
// `sign.molino` plate names the destination in-scene).
// ---------------------------------------------------------------------------

export const LEVEL_02_BALANCE_VALVE = {
  id: 'balance-valve.n2',
  levelId: LEVEL_02.id,
  /** 0-based slot: decision 2 of 8 (`balanceStore.decisions[1]`). */
  decisionIndex: 1,
  /** Console on the summit south half, clear of st-n2-02 (center) and the
      master valve (north edge); front faces the arriving player (north,
      local −Z rotated by π). */
  position: [216.2, 6.1, 2.3] as Vec3,
  rotationY: Math.PI,
  /** The exit latch arms the valve across sessions (same as N1's valve). */
  armOnPuzzle: 'PUZ-02-C',
} as const;
