import type { FrequencyNodeProps, DamageVolumeKind } from '@/entities';
import type { StoryBeat } from '@/core/systems/story';
import type { KitPiecePlacement, LevelSignPlacement } from '../levelFramework';
import { solidDiscCollider } from '../kitColliders';
import type { DecorRun } from '../decorationInstances';
import { LEVELS, SPAWN_CONFIG, type Band, type Vec3 } from '@/core/config';

/**
 * LEVEL-01 DATA — "Las Bóvedas del Subte Profundo" (cota −60 m, SPEC 09 N1).
 *
 * E07 PART 2 — full graybox layout, start → funicular dock. Pure transforms
 * only: every placement is a plain record; `Level01.tsx` maps the arrays onto
 * the framework pieces. The walkable path is LINEAR along +X (west → east):
 *
 *   ① Andén (platform)     x ∈ [−36, −16]   spawn, st-n1-01, tutorial turbine
 *                                           emitters; wagon track strip kept
 *                                           clear for PUZ-01-A (part 3).
 *   ② Túnel 1              x ∈ [−16,   0]   brick walls + vaults, plate floor.
 *   ③ Sala de vías         x ∈ [  0,  24]   rotating-tracks room with the 7 m
 *                                           PIT (x 4..11) over a kill volume;
 *                                           TEMP graybox bridge keeps the path
 *                                           walkable until PUZ-01-B rotating
 *                                           platforms land (part 4).
 *   ④ Túnel 2              x ∈ [ 24,  40]   second brick run + the PUZ-01-E
 *                                           DRAWBRIDGE over the 5 m zanja
 *                                           (x 30..35) — RF-055, issue #138.
 *   ⑤ Subestación          x ∈ [ 40,  60]   st-n1-02 + PUZ-01-C receivers.
 *   ⑥ Andén del funicular  x ∈ [ 60,  76]   dock + track stub (funicular is
 *                                           part 6); exit arch east.
 *
 * Floor top everywhere = y 0.1 (kit plate height). No elevation changes on
 * the critical path → zero required jumps, no step rises (trivially within
 * SPEC 06 limits: max run-jump gap ~4 m, step rise ≤ 0.35 m). Max real gap =
 * the 7 m pit, deliberately uncrossable by jumping (kill volume below).
 * Gameplay rules (puzzle solving, completion) are NOT here — part 3/4/6.
 */

/** Single source of truth: the level manifest from core config. */
export const LEVEL_01 = LEVELS[0];

/** Spawn vector (capsule-derived Y + plate top offset, same as sandboxes). */
export const SPAWN: Vec3 = [
  LEVEL_01.spawn.position[0],
  SPAWN_CONFIG.capsuleHeight / 2 + 0.1,
  LEVEL_01.spawn.position[1],
];

// ---------------------------------------------------------------------------
// Kit layout (registered kit.* ids only — rule 3). Small builders below keep
// the manifest readable; everything expands to plain transforms.
// ---------------------------------------------------------------------------

/** Straight brick wall run along X at height y (module: 4×0.5×4, base origin). */
function wallRunX(xs: readonly number[], z: number, y = 0): KitPiecePlacement[] {
  return xs.map((x) => ({ asset: 'kit.wall-brick-straight', position: [x, y, z] }));
}
/** Vault row along X (vault segment is 4 m long in X → rotY π/2 spans it over an X run). */
function vaultRunX(xs: readonly number[], z: number, y = 4): KitPiecePlacement[] {
  return xs.map((x) => ({
    asset: 'kit.vault-tunnel',
    position: [x, y, z],
    rotationY: Math.PI / 2,
  }));
}
/** Wall run along Z (rotated straight modules) + optional arch at center. */
function wallRunZ(zs: readonly number[], x: number, arch = false): KitPiecePlacement[] {
  const run: KitPiecePlacement[] = zs.map((z) => ({
    asset: 'kit.wall-brick-straight',
    position: [x, 0, z],
    rotationY: Math.PI / 2,
  }));
  if (!arch) return run;
  return [
    ...run,
    { asset: 'kit.wall-brick-arch', position: [x, 0, 0], rotationY: Math.PI / 2 },
  ];
}
/** 2×2 m plate-floor row along X at z (walkway visual; colliders come from slabs). */
function plateRunX(x0: number, count: number, z: number): KitPiecePlacement[] {
  return Array.from({ length: count }, (_, i): KitPiecePlacement => ({
    asset: 'kit.plate-floor',
    position: [x0 + i * 2, 0, z],
  }));
}

export const LEVEL_01_KIT: KitPiecePlacement[] = [
  // ── ① Andén (x −36..−16, z ±7): side walls + vaults, sealed west cap. ──
  ...wallRunX([-34, -30, -26, -22, -18], -7.25),
  ...vaultRunX([-34, -30, -26, -22, -18], -7.25),
  ...wallRunX([-34, -30, -26, -22, -18], 7.25),
  ...vaultRunX([-34, -30, -26, -22, -18], 7.25),
  { asset: 'kit.wall-brick-straight', position: [-36.25, 0, 0], rotationY: Math.PI / 2 },
  // East seal: arch exit to Túnel 1 at z = 0, straight flanks (z ±4.5).
  ...wallRunZ([4.5, -4.5], -16.25, true),
  // ── ② Túnel 1 (x −16..0, z ±2.25): masonry barrel vault over plate floor. ──
  ...wallRunX([-14, -10, -6, -2], -2.25),
  ...vaultRunX([-14, -10, -6, -2], -2.25),
  ...wallRunX([-14, -10, -6, -2], 2.25),
  ...vaultRunX([-14, -10, -6, -2], 2.25),
  ...plateRunX(-15, 8, -1),
  ...plateRunX(-15, 8, 1),
  // ── ③ Sala de vías (x 0..24, z ±10): perimeter + pit railings + dressing. ──
  ...wallRunX([2, 6, 10, 14, 18, 22], -10.25),
  ...vaultRunX([2, 6, 10, 14, 18, 22], -10.25),
  ...wallRunX([2, 6, 10, 14, 18, 22], 10.25),
  ...vaultRunX([2, 6, 10, 14, 18, 22], 10.25),
  // West seal flanking the Túnel 1 mouth; east seal with arch exit to Túnel 2.
  ...wallRunZ([6.25, -6.25], -0.25),
  ...wallRunZ([6.25, -6.25], 24.25, true),
  // Pit safety railings (pit x 4..11): both edges, both sides of the bridge
  // opening (z −1.5..1.5). 2 m railing modules rotated to run along Z.
  ...[-8.5, -6.5, -4.5, -2.5, 2.5, 4.5, 6.5, 8.5].flatMap((z): KitPiecePlacement[] => [
    { asset: 'kit.railing-straight', position: [4, 0.1, z], rotationY: Math.PI / 2 },
    { asset: 'kit.railing-straight', position: [11, 0.1, z], rotationY: Math.PI / 2 },
  ]),
  // Foundry columns at the room corners (ceiling line for the art pass).
  { asset: 'kit.column-foundry', position: [2, 0, -8] },
  { asset: 'kit.column-foundry', position: [2, 0, 8] },
  { asset: 'kit.column-foundry', position: [22, 0, -8] },
  { asset: 'kit.column-foundry', position: [22, 0, 8] },
  // Rotating-track dressing (E08 part 1): the PROP-N1-05 turntable disc sits
  // at the PIT BOTTOM (top plate protrudes 0.1 above the pit floor slab —
  // y -6.0), visible through the pit opening as the PUZ-01-B mechanism bed.
  // Inside kv.n1.foso: decorative only, no proxy (registry preset 'none').
  { asset: 'prop.n1.turntable', position: [7.5, -6.1, 0] },
  // Riveted track segments lying on the floor beside the pit approach.
  { asset: 'kit.beam-riveted', position: [13, 0.35, -6] },
  { asset: 'kit.beam-riveted', position: [13, 0.35, 6] },
  // Pit dressing gears sunk into the north pit wall BELOW the ride band of
  // the PUZ-01-B platforms (deck y ~0) and above the kill volume — the player
  // never occupies their band (kv.n1.foso below, platforms above), so they
  // stay walk-through on purpose (issue #84 coverage-test placement allowlist).
  { asset: 'kit.gear-large', position: [7.5, -2.5, -9.8] },
  { asset: 'kit.gear-medium', position: [9.5, -1.5, -9.8] },
  { asset: 'kit.lamp-monumental', position: [2, 0, 5] },
  { asset: 'kit.lamp-monumental', position: [22, 0, -5] },
  // ── ④ Túnel 2 (x 24..40): second masonry run + plates around the PUZ-01-E
  //    zanja opening (x 30..35 — the drawbridge deck spans it when closed). ──
  ...wallRunX([26, 30, 34, 38], -2.25),
  ...vaultRunX([26, 30, 34, 38], -2.25),
  ...wallRunX([26, 30, 34, 38], 2.25),
  ...vaultRunX([26, 30, 34, 38], 2.25),
  ...plateRunX(25, 2, -1),
  ...plateRunX(25, 2, 1),
  ...plateRunX(35, 3, -1),
  ...plateRunX(35, 3, 1),
  // ── ⑤ Subestación (x 40..60, z ±8): framed by arches on both ends. ──
  ...wallRunX([42, 46, 50, 54, 58], -8.25),
  ...vaultRunX([42, 46, 50, 54, 58], -8.25),
  ...wallRunX([42, 46, 50, 54, 58], 8.25),
  ...vaultRunX([42, 46, 50, 54, 58], 8.25),
  ...wallRunZ([6.25, -6.25], 39.75, true),
  ...wallRunZ([6, -6], 60.25, true),
  ...plateRunX(41, 10, 0),
  { asset: 'kit.column-foundry', position: [42, 0, -6] },
  { asset: 'kit.column-foundry', position: [42, 0, 6] },
  { asset: 'kit.column-foundry', position: [58, 0, -6] },
  { asset: 'kit.column-foundry', position: [58, 0, 6] },
  { asset: 'kit.pipe-straight', position: [50, 3.5, -7.9], rotationY: 0 },
  { asset: 'kit.pipe-elbow', position: [52, 3.5, -7.9] },
  { asset: 'kit.valve-giant', position: [57, 0, 7] },
  // Static dressing gear inside the player band (issue #84): disc proxy.
  { asset: 'kit.gear-medium', position: [45, 1, 6], collider: solidDiscCollider(1, 0.23) },
  { asset: 'kit.lamp-monumental', position: [44, 0, -5] },
  { asset: 'kit.lamp-monumental', position: [56, 0, 5] },
  // ── ⑥ Andén del funicular (x 60..76, z ±6): dock + track stub exit. ──
  ...wallRunX([62, 66, 70, 74], -6.25),
  ...vaultRunX([62, 66, 70, 74], -6.25),
  ...wallRunX([62, 66, 70, 74], 6.25),
  ...vaultRunX([62, 66, 70, 74], 6.25),
  ...wallRunZ([4, -4], 76.25, true),
  ...plateRunX(67, 4, -1),
  ...plateRunX(67, 4, 1),
  // Funicular track stub (PROP-N1-04; the funicular car itself is part 6):
  // two riveted rails running east through the exit arch.
  { asset: 'kit.beam-riveted', position: [74, 0.35, -0.75] },
  { asset: 'kit.beam-riveted', position: [74, 0.35, 0.75] },
  { asset: 'kit.railing-straight', position: [73, 0.1, -2], rotationY: 0 },
  { asset: 'kit.railing-straight', position: [73, 0.1, 2], rotationY: 0 },
  { asset: 'kit.valve-giant', position: [75, 0, -4] },
  { asset: 'kit.lamp-monumental', position: [62, 0, 5] },
  { asset: 'kit.lamp-monumental', position: [70, 0, -5] },
  // Inactive Sabueso seed (SPEC 09 N1 "siembra decorativa"): gears + valve.
  // Static dressing gear pair inside the player band (issue #84).
  { asset: 'kit.gear-medium', position: [-31, 1, -5], collider: solidDiscCollider(1, 0.23) },
  { asset: 'kit.gear-large', position: [-31, 2.5, -5], collider: solidDiscCollider(2.5, 0.625, 0.255) },
  // ── E09b part 6 — narrative channel props (CHR-04/05) ───────────────────
  // Clara's voice tube, wall-mounted on the andén south wall (inner face
  // z 7.0): the model's horn protrudes toward −z by default (registry
  // collider offset z −0.36), so rotationY 0 points it into the room at
  // speaking height. Its zone trigger (LEVEL_01_TRIGGER_VOLUMES) fires the
  // Clara contact beat.
  { asset: 'prop.voice-tube', position: [-31, 1.2, 7.05] },
  // Vance screen on the substation north wall (inner face z −8.0), rotated
  // π so the panel faces the room (+z). Panel bbox is y −2.43..1.51 around
  // the back-face origin (projector pods hang low) → base y 2.5 puts the
  // panel top at ~4 m and the pods just above the floor slab.
  { asset: 'prop.vance-screen', position: [48, 2.5, -8.05], rotationY: Math.PI },
  // ── Inactive decorative Rail Hound (SPEC 07 §2/§5 — N1 count "0 (1
  // decorativo)"): didactic dressing only, NO FSM/detection is mounted —
  // LevelKit renders the static model (registry collider 'none', so it never
  // blocks the route; excuse in kitColliderCoverage NONE_ALLOWLIST). Parked
  // beside the Sabueso "siembra decorativa" gear seed on the andén, clear of
  // the locomotive siding (x −26) and the wagon track strip (z ±1.5).
  { asset: 'enemy.railhound', position: [-33, 0.1, -5], rotationY: Math.PI / 2 },
  // ── E08 part 1 hero props ──────────────────────────────────────────────
  // PROP-N1-02 locomotive (decorative): parked on the andén siding, clear of
  // the wagon track strip and the walking line (registry solid proxy).
  { asset: 'prop.n1.locomotive', position: [-26, 0, -4.8] },
  // PROP-N1-03 substation panel: receiver housing BEHIND the PUZ-01-C row
  // (receivers at x 52 stay untouched); rotated so its 6 m run follows the
  // row's Z axis and the front face looks west at the player (logic-free
  // dressing mounted through LevelKit with its registry proxy).
  { asset: 'prop.n1.substation', position: [53, 0, 0], rotationY: Math.PI / 2 },
];

// ---------------------------------------------------------------------------
// Physics floors — fixed CuboidColliders under every walkable area (kit
// plate-floor pieces are VISUAL only; the player walks on these slabs).
// Slab tops all sit at y = 0.1 (kit plate height), so every floor is level.
// ---------------------------------------------------------------------------

export interface LevelFloorSlab {
  /** Center of the fixed cuboid. */
  position: Vec3;
  /** Full extents. */
  size: Vec3;
  /** Render a graybox slab mesh matching the collider (default true). */
  visible?: boolean;
}

export const LEVEL_01_FLOORS: LevelFloorSlab[] = [
  // ① Andén slab (x −37..−15, z ±7).
  { position: [-26, -0.4, 0], size: [22, 1, 14] },
  // ② Túnel 1 floor (x −16..0, z ±2).
  { position: [-8, -0.4, 0], size: [16, 1, 4] },
  // ③ Sala de vías: floor splits around the pit (x 4..11, full z width).
  { position: [2, -0.4, 0], size: [4, 1, 20] },
  { position: [17.5, -0.4, 0], size: [13, 1, 20] },
  // (No bridge slab: PUZ-01-B's rotating platforms (E07 part 4) are the ONLY
  // way across — see LEVEL_01_PIT_PLATFORMS / RotatingPitPlatforms.)
  // Pit shell (walls + floor, 6 m deep) so the fall reads as a foso de vías.
  { position: [7.5, -3.1, -10], size: [7, 6, 0.5] },
  { position: [7.5, -3.1, 10], size: [7, 6, 0.5] },
  { position: [4, -3.1, 0], size: [0.5, 6, 20] },
  { position: [11, -3.1, 0], size: [0.5, 6, 20] },
  { position: [7.5, -6.1, 0], size: [7, 0.2, 20] },
  // ④ Túnel 2 floor (x 24..40, z ±2) split around the PUZ-01-E zanja
  //    opening (x 30..35): the drawbridge deck (DrawbridgePuzzle) spans the
  //    gap when closed — no slab under it, so an open deck is a real fall.
  { position: [27, -0.4, 0], size: [6, 1, 4] },
  { position: [37.5, -0.4, 0], size: [5, 1, 4] },
  // Zanja shell (end walls + floor 4 m down) so the fall reads as a service
  // trench, same graybox convention as the sala de vías pit. The tunnel
  // walls (z ±2.25) bound the trench on both sides.
  { position: [30.25, -2, 0], size: [0.5, 4.4, 4.5] },
  { position: [34.75, -2, 0], size: [0.5, 4.4, 4.5] },
  { position: [32.5, -4.1, 0], size: [5.5, 0.2, 4.5] },
  // ⑤ Subestación slab (x 40..60, z ±8).
  { position: [50, -0.4, 0], size: [20, 1, 16] },
  // ⑥ Funicular dock slab (x 60..76, z ±6).
  { position: [68, -0.4, 0], size: [16, 1, 12] },
  // ⑦ Balanza vestibule (E08 part 4): end-of-track platform past the
  // exit arch — the parked funicular car (center x 86) and the Balance
  // Valve console stand here. Top stays level with the deck (y 0.1).
  { position: [85, -0.4, 0], size: [18, 1, 10] },
];

// ---------------------------------------------------------------------------
// Decoration (E08 part 2, RF-123) — instanced decoration runs: bronze rivets
// along the brick walls, riveted ceiling stringers, sodium lamp posts with
// emissive heads (NO real lights — emissive + fog carry the Abisal look) and
// additive light shafts (the cheap "volumetric" over the puzzle rooms).
// Expanded deterministically to ONE InstancedMesh per preset (5 draw calls
// total, well under the RF-123 budget of 50).
// ---------------------------------------------------------------------------

export const LEVEL_01_DECORATION: DecorRun[] = [
  // Rivet rows, tunnel walls (Túnel 1 + 2, two heights per wall).
  ...[
    [-2.25, 1],
    [2.25, 1],
    [-2.25, -1],
    [2.25, -1],
  ].flatMap(([z, dir]): DecorRun[] =>
    [-14, 26].flatMap((x0): DecorRun[] => [
      { preset: 'rivet', origin: [x0, 2.0, z + dir * 0.06], direction: [1, 0, 0], count: 15, spacing: 1, pitch: Math.PI / 2 },
      { preset: 'rivet', origin: [x0, 3.4, z + dir * 0.06], direction: [1, 0, 0], count: 15, spacing: 1, pitch: Math.PI / 2 },
    ]),
  ),
  // Rivet rows, andén walls (z ±7.25).
  ...[-7.19, 7.19].flatMap((z): DecorRun[] => [
    { preset: 'rivet', origin: [-35, 2.2, z], direction: [1, 0, 0], count: 19, spacing: 1, pitch: Math.PI / 2 },
    { preset: 'rivet', origin: [-35, 3.6, z], direction: [1, 0, 0], count: 19, spacing: 1, pitch: Math.PI / 2 },
  ]),
  // Rivet rows, sala de vías walls (z ±10.25).
  ...[-10.19, 10.19].flatMap((z): DecorRun[] => [
    { preset: 'rivet', origin: [1, 2.2, z], direction: [1, 0, 0], count: 23, spacing: 1, pitch: Math.PI / 2 },
    { preset: 'rivet', origin: [1, 3.8, z], direction: [1, 0, 0], count: 23, spacing: 1, pitch: Math.PI / 2 },
  ]),
  // Rivet rows, subestación walls (z ±8.25).
  ...[-8.19, 8.19].flatMap((z): DecorRun[] => [
    { preset: 'rivet', origin: [41, 2.2, z], direction: [1, 0, 0], count: 19, spacing: 1, pitch: Math.PI / 2 },
    { preset: 'rivet', origin: [41, 3.6, z], direction: [1, 0, 0], count: 19, spacing: 1, pitch: Math.PI / 2 },
  ]),
  // Rivet rows, funicular dock walls (z ±6.25).
  ...[-6.19, 6.19].flatMap((z): DecorRun[] => [
    { preset: 'rivet', origin: [61, 2.0, z], direction: [1, 0, 0], count: 15, spacing: 1, pitch: Math.PI / 2 },
    { preset: 'rivet', origin: [61, 3.4, z], direction: [1, 0, 0], count: 15, spacing: 1, pitch: Math.PI / 2 },
  ]),

  // Ceiling stringers along the tunnel vault crowns (crosswise to the run).
  ...[
    [-14, 0],
    [26, 0],
  ].flatMap(([x0]): DecorRun[] => [
    { preset: 'beam', origin: [x0, 4.55, 0], direction: [1, 0, 0], count: 5, spacing: 3.5, yaw: Math.PI / 2 },
  ]),
  // Transverse stringers over the sala de vías and the subestación.
  { preset: 'beam', origin: [4, 4.9, -9.5], direction: [0, 0, 1], count: 5, spacing: 4.75 },
  { preset: 'beam', origin: [44, 4.9, -7.5], direction: [0, 0, 1], count: 4, spacing: 5 },

  // Sodium lamp posts (instanced) + emissive heads — paired runs share x/z.
  ...[
    [-34, -6.5],
    [-26, 6.5],
    [-18, -6.5],
    [3, -9],
    [11, 9],
    [19, -9],
    [43, -7.5],
    [51, 7.5],
    [59, -7.5],
    [62, 5.5],
    [68, -5.5],
    [74, 5.5],
  ].flatMap(([x, z]): DecorRun[] => [
    { preset: 'lamp-post', origin: [x, 1.6, z], count: 1 },
    { preset: 'lamp-head', origin: [x, 3.2, z], count: 1 },
  ]),

  // Additive light shafts (cheap volumetric) over the set pieces.
  { preset: 'light-shaft', origin: [-26, 2.6, 0], count: 1 },
  { preset: 'light-shaft', origin: [7.5, 2.2, 0], count: 1 },
  { preset: 'light-shaft', origin: [32, 2.6, 0], count: 1 },
  { preset: 'light-shaft', origin: [52, 2.6, 0], count: 1 },
  { preset: 'light-shaft', origin: [68, 2.6, 0], count: 1 },
];

// ---------------------------------------------------------------------------
// FrequencyNodes — tutorial emitters on the andén (beat ①, PUZ-01-A spot:
// the wagon track strip z ∈ [−1.5, 1.5] stays clear) and the PUZ-01-C
// substation receivers (3 nodes, free sequence) in the substation room.
// ---------------------------------------------------------------------------

export const LEVEL_01_NODES: FrequencyNodeProps[] = [
  { id: 'em.n1.turbina', kind: 'emitter', bands: ['media'], hz: 40, position: [-30, 1.2, 3.5], housing: 'turbine', housingRotationY: Math.PI },
  { id: 'em.n1.aux', kind: 'emitter', bands: ['baja'], hz: 18.5, position: [-28, 1.2, 3.5], housing: 'turbine', housingRotationY: Math.PI },
  // High-band emitter feed for the substation (vapor section).
  { id: 'em.n1.vapor', kind: 'emitter', bands: ['alta'], hz: 92, position: [44, 1.2, -5], housing: 'turbine', housingRotationY: -Math.PI / 2 },
  // PUZ-01-C substation source panel (E07 part 5): baja/media emitters beside
  // st-n1-02 so the room is SELF-CONTAINED (beat ③) — with em.n1.vapor the
  // player can absorb all 3 bands here and feed the receivers in free order.
  { id: 'em.n1.sub-baja', kind: 'emitter', bands: ['baja'], hz: 18.5, position: [44, 1.2, -6.6], housing: 'turbine', housingRotationY: -Math.PI / 2 },
  { id: 'em.n1.sub-media', kind: 'emitter', bands: ['media'], hz: 40, position: [44, 1.2, -3.4], housing: 'turbine', housingRotationY: -Math.PI / 2 },
  // PUZ-01-E drawbridge feed (issue #138): a baja turbine on the WEST zanja
  // edge so the beat is SELF-CONTAINED — absorb 18.5 Hz, inject into the
  // pedestal receiver beside it and the heavy deck slowly lowers (SPEC 03:
  // baja = heavy slow movement → puentes levadizos).
  { id: 'em.n1.puente', kind: 'emitter', bands: ['baja'], hz: 18.5, position: [26, 1.2, -1.8], housing: 'turbine', housingRotationY: -Math.PI / 2 },
  // PUZ-01-A traction-motor receiver: mounted on a pedestal on the andén,
  // right beside the wagon parked at the Túnel 1 mouth (see LEVEL_01_WAGON).
  {
    id: 'rx.n1.motor',
    kind: 'receiver',
    bands: ['media'],
    effects: { media: { targetState: 'wagon.depart', speedScale: 1 } },
    position: [-17.4, 1.2, 2.5],
    housing: 'coil',
    housingRotationY: -Math.PI / 2,
  },
  // PUZ-01-B pit-platform receivers (E07 part 4), both on the WEST pit edge
  // so the player can feed both from safety before boarding. The west
  // platform answers a normal MEDIA sample (direction +1); the east one's
  // table is written INVERTED (direction −1), so a normal injection spins its
  // drive the wrong way (clutch disengaged) and the player must INVERT the
  // slot (Q) before injecting — phase −1 negates the tabled direction back
  // to +1 (RF-013). This teaches Invert early, ahead of Nivel 2.
  {
    id: 'rx.n1.rot-oeste',
    kind: 'receiver',
    bands: ['media'],
    effects: { media: { speedScale: 1, direction: 1 } },
    position: [2.6, 1.2, 2.2],
    housing: 'coil',
    housingRotationY: -Math.PI / 2,
  },
  {
    id: 'rx.n1.rot-este',
    kind: 'receiver',
    bands: ['media'],
    effects: { media: { speedScale: 1, direction: -1 } },
    position: [2.6, 1.2, -2.2],
    housing: 'coil',
    housingRotationY: -Math.PI / 2,
  },
  // Substation receivers (PUZ-01-C), row facing the west entrance. Each takes
  // ONE band (baja/media/alta, free order — any accepted injection latches);
  // the per-band effect table is a placeholder speedScale consumed by the
  // SubstationPuzzle component (cleared on latch, like PUZ-01-B).
  {
    id: 'rx.n1.sub-1',
    kind: 'receiver',
    bands: ['baja'],
    effects: { baja: { speedScale: 1 } },
    position: [52, 1.2, -2],
    housing: 'coil',
    housingRotationY: -Math.PI / 2,
  },
  {
    id: 'rx.n1.sub-2',
    kind: 'receiver',
    bands: ['media'],
    effects: { media: { speedScale: 1 } },
    position: [52, 1.2, 0],
    housing: 'coil',
    housingRotationY: -Math.PI / 2,
  },
  {
    id: 'rx.n1.sub-3',
    kind: 'receiver',
    bands: ['alta'],
    effects: { alta: { speedScale: 1 } },
    position: [52, 1.2, 2],
    housing: 'coil',
    housingRotationY: -Math.PI / 2,
  },
  // PUZ-01-E drawbridge receiver (issue #138) on a pedestal on the WEST
  // zanja edge, facing the approach. ONE accepted baja injection latches the
  // deployment (effect targetState consumed by DrawbridgePuzzle, like the
  // wagon trigger — PUZ-01-A).
  {
    id: 'rx.n1.puente',
    kind: 'receiver',
    bands: ['baja'],
    effects: { baja: { targetState: 'drawbridge.deploy', speedScale: 1 } },
    position: [28.6, 1.2, 1.8],
    housing: 'coil',
    housingRotationY: -Math.PI / 2,
  },
  // PUZ-01-D funicular receiver (E07 part 6) on a pedestal beside the docked
  // car. MEDIA 40 Hz like every other mechanism in the level (the substation
  // beat already taught baja/media/alta in free order; the FINAL injection
  // reuses the level's consistent MEDIA band so no new teaching is needed —
  // spec 09 N1 just says "inyección final").
  {
    id: 'rx.n1.funicular',
    kind: 'receiver',
    bands: ['media'],
    effects: { media: { targetState: 'funicular.depart', speedScale: 1 } },
    position: [63.5, 1.2, 2.6],
    housing: 'coil',
    housingRotationY: -Math.PI / 2,
  },
];

/** Placeholder mechanism kind per receiver id (graybox reactions). */
export const LEVEL_01_MECHANISMS: Record<
  string,
  'gate' | 'platform' | 'coil' | 'wagon' | 'funicular' | 'drawbridge'
> = {
  'rx.n1.motor': 'wagon',
  'rx.n1.rot-oeste': 'platform',
  'rx.n1.rot-este': 'platform',
  'rx.n1.sub-1': 'coil',
  'rx.n1.sub-2': 'coil',
  'rx.n1.sub-3': 'coil',
  'rx.n1.puente': 'drawbridge',
  'rx.n1.funicular': 'funicular',
};

// ---------------------------------------------------------------------------
// PUZ-01-A — wagon + traction motor (SPEC 09 N1 beat ①, E07 part 3). The
// graybox car sits on the track strip (z ∈ [−1.5, 1.5]) sealing the Túnel 1
// arch: with its 3.2 m z-extent plus the tunnel walls at z ±2.25 there is no
// squeeze gap, so the path east is physically blocked until the motor is
// fed MEDIA 40 Hz. `targetState: 'wagon.depart'` (rx.n1.motor effect table)
// drives a slow lateral siding departure OFF the walking line (−z), so the
// moving car never crosses the player's line — push-free by construction.
// ---------------------------------------------------------------------------

export const LEVEL_01_WAGON = {
  /** Receiver that powers the motor. */
  receiverId: 'rx.n1.motor',
  /** Save-registry puzzle id (persistence latch, RF-087 family). */
  puzzleId: 'PUZ-01-A',
  /** Car body center at rest (blocking the tunnel mouth). */
  position: [-15, 0.9, 0] as Vec3,
  /** Car body full extents (x length, y height, z width). */
  size: [2.6, 1.6, 3.2] as Vec3,
  /** Siding departure speed in m/s along −z (slow: legible + safe). */
  departSpeed: 1.6,
  /** Final car-center z once departed (fully clear of the walking line). */
  departZ: -4.2,
  /** Siding rail dressing segments (visual only) rendered under the car path. */
  rails: [
    { from: -16, to: -13, z: 0 },
    { from: -16, to: -13, z: -4.2 },
  ],
};

// ---------------------------------------------------------------------------
// PUZ-01-E — drawbridge (RF-055, issue #138 decision B: ONE drawbridge level
// element). The Túnel 2 zanja (x 30..35, slab split above) is spanned by a
// graybox deck that starts RAISED (`open` — the 5 m gap is deliberately
// unjumpable, SPEC 13 §10) and pivots down around the WEST hinge when a
// baja sample is injected into `rx.n1.puente`: open → opening → closed.
// Heavy/slow by construction (baja, SPEC 03); the collider retires at the
// FIRST frame of travel and only returns once fully deployed, so the
// animated deck can never push or clip the player (RF-055 acceptance).
// Latched via `PUZ-01-E` in the save registry (RF-087): a solved reload
// mounts the deck already closed.
// ---------------------------------------------------------------------------

export const LEVEL_01_DRAWBRIDGE = {
  /** Save-registry puzzle id (RF-087 family persistence latch). */
  puzzleId: 'PUZ-01-E',
  /** Receiver that powers the deployment. */
  receiverId: 'rx.n1.puente',
  /** Hinge point (west zanja edge, deck top level with the floor tops). */
  hinge: [30, 0.1, 0] as Vec3,
  /** Deck extents when closed: [x span, y thickness, z width]. */
  deckSize: [5, 0.25, 3] as Vec3,
  /** Deck deployment speed in progress/second (heavy baja feel: ~7 s). */
  deploySpeed: 0.14,
  /** Deck pitch when fully raised (rad, ~60° — clears the tunnel crown). */
  raisedAngle: 1.05,
};

// ---------------------------------------------------------------------------
// PUZ-01-C — substation reactivation (SPEC 09 N1 beat ③, E07 part 5). Three
// receivers (rx.n1.sub-1..3, bands baja/media/alta) each latch on ONE accepted
// injection, in FREE ORDER; all 3 latched → the substation gauges light and a
// graybox gate sealing the exit arch to the funicular dock (x = 60) slides
// open. Per-receiver latches are namespaced sub-flags in `puzzlesSolved`
// (`PUZ-01-C.<receiverId>` — schema-pure, RF-087): they survive death/
// respawn and reload even before the puzzle is solved.
// ---------------------------------------------------------------------------

export const LEVEL_01_SUBSTATION = {
  /** Save-registry puzzle id. */
  puzzleId: 'PUZ-01-C',
  /** Receivers in the row, west→east-facing order along +z. */
  receivers: [
    { key: 'baja', receiverId: 'rx.n1.sub-1' },
    { key: 'media', receiverId: 'rx.n1.sub-2' },
    { key: 'alta', receiverId: 'rx.n1.sub-3' },
  ] as Array<{ key: Band; receiverId: string }>,
  /** Gauge column with one lamp per receiver (stands beside the row). */
  gauge: {
    /** Column base position (on the slab, east of the receivers). */
    position: [54, 0, 0] as Vec3,
    /** Lamp Y heights, bottom→top matching receivers[] order. */
    lampYs: [1.3, 2.0, 2.7],
  },
  /** Graybox gate sealing the exit arch (kit.wall-brick-arch at x 60.25). */
  gate: {
    /** Gate panel center at rest (blocking the arch opening). */
    position: [60.25, 1.9, 0] as Vec3,
    /** Panel full extents (x thickness, y height, z width). */
    size: [0.7, 3.6, 4] as Vec3,
    /** Open travel: panel slides UP into the wall by this many meters. */
    openRise: 3.3,
    /** Slide speed in m/s. */
    openSpeed: 1.4,
  },
};

// ---------------------------------------------------------------------------
// PUZ-01-D — funicular + level exit (SPEC 09 N1 beat ⑥, E07 part 6). The
// graybox car waits DOCKED on the track stub, west door closed (sealed by a
// collider). Injecting MEDIA 40 Hz into `rx.n1.funicular` (the FINAL
// injection — targetState 'funicular.depart') powers the car: lamps light,
// the door collider drops (open door) and the player can WALK INTO the car.
// Once aboard (interior AABB check), a short 0.8 s dwell fires and the car
// DEPARTS AUTOMATICALLY (timer choice: no extra interaction inside the car,
// the ride reads as a cinematic exit; documented in FunicularPuzzle.tsx).
// The ride is a `KinematicCarrier` shuttle along +X (accel → cruise → brake)
// carrying the player through the exit arch via the standard carrier-ride
// channel (SPEC 13 §5). Reaching end-of-track emits
// `level:completed {levelId: 'level-01', nextLevelId: null}` — E08/E19 will
// replace the placeholder overlay with the real valve/balance screen.
// ---------------------------------------------------------------------------

export const LEVEL_01_FUNICULAR = {
  /** Save-registry puzzle id (RF-087 family persistence latch). */
  puzzleId: 'PUZ-01-D',
  /** Save latch marking the car as POWERED (doors open) before the ride
      (namespaced sub-flag inside `puzzlesSolved` — schema-pure). */
  poweredFlag: 'PUZ-01-D.powered',
  /** Receiver that powers the car. */
  receiverId: 'rx.n1.funicular',
  /** Kinematic body center at rest (docked on the track stub, z = 0). */
  position: [68, 0, 0] as Vec3,
  /** Car interior/deck extents reference (x length, y body height, z width). */
  size: [3.4, 1.9, 2.4] as Vec3,
  /** Deck top surface (level with the kit plate floors). */
  topY: 0.1,
  /** Final car-center X (past the exit arch; end-of-track trigger). */
  endX: 86,
  /** Cruise speed in m/s (slow legible ride). */
  cruiseSpeed: 2.2,
  /** Acceleration magnitude in m/s². */
  accel: 1.2,
  /** Braking distance in m (ease-out into the end-of-track stop). */
  brakeDistance: 3,
  /** Dwell after boarding detection before the car departs, in s. */
  departDelayS: 0.8,
  /** West door panel: slide-up speed in m/s and final panel-center Y (open). */
  door: {
    openSpeed: 1.4,
    openY: 2.75,
  },
  /**
   * Boarding band (PUZ-01-D departure trigger) as `isRidingCarrier` margins
   * over the interior AABB: XZ margins are NEGATIVE (the interior is tighter
   * than the deck) and the band extends 1.4 m above the deck top — values
   * preserved from the ad-hoc implementation.
   */
  boardBand: {
    marginX: -0.15,
    marginZ: -0.15,
    bandAbove: 1.4,
  },
  /**
   * Ride band while the car moves (glue carry band of the ad-hoc code):
   * XZ margins OVER the deck half-extents and 1.4 m of headroom — the wider
   * brother of `boardBand` so the player stays glued through the ride.
   */
  rideBand: {
    marginX: 0.6,
    marginZ: 0.3,
    bandAbove: 1.4,
  },
};

// ---------------------------------------------------------------------------
// PUZ-01-B — two rotating carrier platforms over the pit (SPEC 09 N1 beat ②,
// E07 part 4). Each platform is a kinematic body shuttling along X, driven by
// a crank wheel whose ROTATION carries it (the wheel spins with the injected
// sample's effective direction; the carrier engages only on the correct
// phase). The cycles are MIRRORED and equal-width so the platforms meet with
// a short run-jump gap at the inner ends every half cycle:
//
//   west platform: x ∈ [3 .. 6.5]  (docked flush at the west pit edge x = 4)
//   east platform: x ∈ [12 .. 9.5] (docked flush at the east pit edge x = 11)
//
// Aligned: west at 6.5 (east face 7.5) faces east at 9.5 (west face 8.5) →
// a 1.0 m transfer gap, well within SPEC 06 jump reach. Unsynced platforms
// rest at 3 / 12 → a 7 m gap over kv.n1.foso, beyond `minUnjumpableGapM`
// (5 m): the pit is uncrossable until both are fed. (Issue #102: the carriers
// previously parked at 2.5 / 12.5, overlapping the floor slabs and never
// connecting the crossing.)
// ---------------------------------------------------------------------------

export const LEVEL_01_PIT_PLATFORMS = {
  /** Save-registry puzzle id (RF-087 family persistence latch). */
  puzzleId: 'PUZ-01-B',
  /** Carrier body full extents (x length, y height, z width); top at y 0.1. */
  size: [2, 0.5, 3] as Vec3,
  /** Carrier top surface (level with the kit plate floors). */
  topY: 0.1,
  /** Shuttle speed in m/s (slow: readable + safe ride). */
  speed: 1.15,
  /**
   * Ease-in/out acceleration in m/s². The ad-hoc shuttle ran at CONSTANT
   * speed with hard stops; the generic cycle eases, so this value is high
   * enough that the accel/brake ramps (≈ 6 cm at each end) are imperceptible
   * and the cycle timing matches the previous tuning.
   */
  accel: 20,
  /** Dwell at each end in s (jump-timing readability). */
  dwellS: 1.1,
  /** Seconds a wrong-direction injection keeps the wheel spinning (idle window). */
  wrongSpinS: 2.2,
  platforms: [
    {
      key: 'oeste',
      /** Receiver that powers this platform (normal MEDIA phase). */
      receiverId: 'rx.n1.rot-oeste',
      /**
       * Rest / boarding position, docked flush at the WEST pit edge
       * (issue #102): the west floor slab ends at x = 4, and the carrier is
       * 2 m long, so restX = 3 puts its east face exactly at x = 4 —
       * walk-on boarding with no overlap into the floor slab.
       */
      restX: 3,
      /** Shuttle range along X (rest extreme → inner extreme). */
      minX: 3,
      /**
       * Inner extreme: center 6.5 → east face at 7.5. Aligned with the east
       * carrier at its minX = 9.5 (west face 8.5), the transfer gap is
       * 8.5 − 7.5 = 1.0 m, well under the SPEC 06 jump reach
       * (LEVEL_DESIGN_LIMITS.maxCrossableGapM = 3.5 m; a flat jump covers
       * ≈ 4.4 m at walk speed: air time 2·√(2·1.2/20) ≈ 1.39 s × 3.2 m/s).
       */
      maxX: 6.5,
      /** Initial shuttle direction (east, mirrored with the east platform). */
      initialDir: 1 as 1 | -1,
      /** Z center of the carrier (track strip opening z ∈ [−1.5, 1.5]). */
      z: 0,
    },
    {
      key: 'este',
      /** Receiver expecting an INVERTED (phase −1) MEDIA sample. */
      receiverId: 'rx.n1.rot-este',
      /**
       * Rest / boarding (dismount) position, docked flush at the EAST pit
       * edge (issue #102): the east floor slab starts at x = 11, so
       * restX = 12 puts the carrier's west face exactly at x = 11 — flush
       * dismount, no overlap into the floor slab.
       */
      restX: 12,
      /**
       * Inner extreme (mirror of the west carrier): center 9.5 → west face
       * at 8.5, giving the 1.0 m aligned transfer gap documented above.
       * While unsynchronized the inner edges sit 7 m apart
       * (11 − 1 − (3 + 1)) — beyond `minUnjumpableGapM` (5 m), so the pit
       * cannot be luck-crossed without solving the puzzle.
       */
      minX: 9.5,
      maxX: 12,
      initialDir: -1 as 1 | -1,
      z: 0,
    },
  ],
};

// ---------------------------------------------------------------------------
// DamageVolumes (SPEC 05 §1.1) — steam jets + a desync zone, all inside the
// substation room so the earlier beats stay tutorial-safe.
// ---------------------------------------------------------------------------

export const LEVEL_01_DAMAGE_VOLUMES: Array<{
  id: string;
  kind: DamageVolumeKind;
  position: Vec3;
  size: Vec3;
}> = [
  { id: 'dv.n1.vapor-1', kind: 'steam-jet', position: [46, 1, -3], size: [1.5, 2, 1.5] },
  { id: 'dv.n1.vapor-2', kind: 'steam-jet', position: [48, 1, 3], size: [1.5, 2, 1.5] },
  { id: 'dv.n1.desync', kind: 'desync-zone', position: [56, 1, -4], size: [2.5, 2, 2.5] },
];

// ---------------------------------------------------------------------------
// Calibration Stations (SPEC 05 §2: st-n1-01 andén, st-n1-02 before the
// substation receivers).
// ---------------------------------------------------------------------------

export const LEVEL_01_STATIONS: Array<{ id: string; levelId: string; position: Vec3 }> = [
  { id: 'st-n1-01', levelId: LEVEL_01.id, position: [-33, 0, 4] },
  { id: 'st-n1-02', levelId: LEVEL_01.id, position: [42, 0, -5] },
];

// ---------------------------------------------------------------------------
// KillVolumes — the pit under the (future) rotating platforms, plus a global
// safety volume under the whole level catching any seam fall.
// ---------------------------------------------------------------------------

export const LEVEL_01_KILL_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  { id: 'kv.n1.foso', position: [7.5, -4, 0], size: [7, 4, 20] },
  // PUZ-01-E zanja: falling through the open drawbridge gap resets to the
  // checkpoint (same channel as the foso — recoverable, legible).
  { id: 'kv.n1.zanja', position: [32.5, -3, 0], size: [5, 2, 4.5] },
  { id: 'kv.n1.global', position: [20, -8, 0], size: [160, 4, 60] },
];

// ---------------------------------------------------------------------------
// Diegetic signs (RF-109): `text` holds a catalog key, resolved via `t` at
// render time in Level01.
// ---------------------------------------------------------------------------

export const LEVEL_01_SIGNS: LevelSignPlacement[] = [
  { text: 'level-01.sign.cota', position: [-35.8, 1.8, 2], rotationY: Math.PI / 2 },
  { text: 'level-01.sign.dock', position: [74, 1.8, 3], rotationY: -Math.PI / 2 },
  // PUZ-01-B invert hint (early Invert tutorial, per plan): workshop plate at
  // the west pit edge, between the two rotating-platform receivers. Faces WEST
  // (−x) — the player's approach direction — so the text is readable before
  // crossing (part 8 fix: it previously faced east, showing its back on
  // approach).
  { text: 'level-01.sign.workshop', position: [2.2, 1.8, 0], rotationY: -Math.PI / 2 },
  // PUZ-01-C hint: free-order injection across the 3 substation bands. Also
  // faces west, readable while walking the Túnel 2 → substation approach.
  { text: 'level-01.sign.substation', position: [40.6, 1.8, -3], rotationY: -Math.PI / 2 },
  // PUZ-01-E hint: baja drives the heavy drawbridge — absorb, then inject.
  { text: 'level-01.sign.drawbridge', position: [28, 1.8, 2.2], rotationY: -Math.PI / 2 },
  // PUZ-01-D hint: the final injection powers the funicular; board and ride.
  { text: 'level-01.sign.funicular', position: [63.2, 1.8, 3.4], rotationY: -Math.PI / 2 },
];

// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// E08 part 4 — Balance Valve (SPEC 05 §4.1, RF-104): the Main Distribution
// Valve console at the END of the funicular track. Interacting opens the
// diegetic 2-step Balance overlay; confirming records decision balance[1]
// (decisionIndex 0) in `balanceStore` — irreversible, persisted via the
// checkpoint the confirm emits (E05 save schema, no schema change).
// ---------------------------------------------------------------------------
export const LEVEL_01_BALANCE_VALVE = {
  id: 'balance-valve.n1',
  levelId: 'level-01',
  decisionIndex: 0,
  /** Vestibule console position (east of the parked car, west face at 88.5). */
  position: [90, 0, 0] as Vec3,
  /** Console front faces the arriving player (west, −X). */
  rotationY: Math.PI / 2,
  /** A save restored past the exit latch arms the valve without a new
      `level:completed` (the ride is one-shot per session). */
  armOnPuzzle: 'PUZ-01-D',
};

// ---------------------------------------------------------------------------
// E09b part 6 — narrative (SPEC 10 §3/§6, RF-091): zone trigger + beats.
//
// Clara fires on entering her TriggerVolume (beside the voice tube on the
// andén — the player walks into it on the way to the tutorial emitters, it
// deliberately excludes the spawn point so the beat reads as "reaching the
// tube"). Vance fires on the substation latch via the event convention
// `puzzle:PUZ-01-C` (storyStore maps the bus `puzzle:solved` payload).
// Both beats are UNIQUE (RF-094): latched into the save at start, never
// replayed on re-entry, death or reload. Lines are catalog keys only
// (RF-109) — the Spanish content lives in `core/i18n/es-AR.ts`
// (`story.n1.*`).
// ---------------------------------------------------------------------------

/** Clara zone trigger: box beside the voice tube on the andén walk line. */
export const LEVEL_01_TRIGGER_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  // x −34..−26, z 1..7: the tube is at (−31, z 7); the spawn (−34, z 0)
  // stays OUTSIDE so the beat fires on approach, not on load.
  { id: 'zone.n1.anden', position: [-30, 1.2, 4], size: [8, 3, 6] },
];

/** N1 story beats (SPEC 10 §3 — tutorial diegético + antagonista). */
export const LEVEL_01_STORY_BEATS: StoryBeat[] = [
  {
    id: 'beat.n1.clara-anden',
    levelId: LEVEL_01.id,
    channel: 'clara-tube',
    trigger: { kind: 'zone', volumeId: 'zone.n1.anden' },
    lines: [
      'story.n1.clara.contacto.1',
      'story.n1.clara.contacto.2',
      'story.n1.clara.contacto.3',
    ],
    unique: true,
  },
  {
    id: 'beat.n1.vance-subestacion',
    levelId: LEVEL_01.id,
    channel: 'vance-screen',
    trigger: { kind: 'event', eventId: `puzzle:${LEVEL_01_SUBSTATION.puzzleId}` },
    lines: ['story.n1.vance.subestacion.1', 'story.n1.vance.subestacion.2'],
    unique: true,
  },
];

// Navigation landmarks — dev bridge `__tpLandmark(name)` teleports through
// these for headless traversal checks (rAF throttling makes synthetic input
// coarse). The ordered list IS the documented start → dock walk.
// ---------------------------------------------------------------------------

export interface LevelLandmark {
  name: string;
  /** XZ ground position (Y is resolved by physics). */
  position: [number, number];
  hint: string;
}

export const LEVEL_01_LANDMARKS: readonly LevelLandmark[] = [
  { name: 'spawn', position: [-34, 0], hint: 'andén west — st-n1-01 + cota sign' },
  { name: 'anden-east', position: [-18, 0], hint: 'turbine emitters at z 3.5; track strip clear' },
  { name: 'tunnel-1', position: [-8, 0], hint: 'brick run, plate floor' },
  { name: 'tracks-room-west', position: [2, 0], hint: 'sala de vías, pit ahead (x 4..11)' },
  { name: 'pit-bridge', position: [2.5, 0], hint: 'PUZ-01-B west boarding edge — receivers at z ±2.2' },
  { name: 'tracks-room-east', position: [13, 0], hint: 'east half, track dressing' },
  { name: 'tunnel-2', position: [32, 0], hint: 'second brick run' },
  { name: 'substation', position: [46, 0], hint: 'st-n1-02 + steam jets' },
  { name: 'receivers', position: [51, 0], hint: 'PUZ-01-C row at x 52 (baja/media/alta)' },
  { name: 'dock', position: [66, 0], hint: 'funicular dock' },
  { name: 'funicular-stub', position: [74, 0], hint: 'track stub rails, exit arch east' },
  { name: 'funicular-board', position: [68, 0], hint: 'PUZ-01-D car interior — inject MEDIA 40 Hz at rx.n1.funicular (63.5, 2.6) first' },
  { name: 'balanza', position: [90, 0], hint: 'E08 Balance Valve — interact (E) to open the 2-step decision overlay' },
];
