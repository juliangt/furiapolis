import type { FrequencyNodeProps } from '@/entities';
import type { RailHoundDef } from '@/core/config';
import type { StoryBeat } from '@/core/systems/story';
import type { KitPiecePlacement, LevelSignPlacement } from '../levelFramework';
import { solidDiscCollider } from '../kitColliders';
import type { DecorRun } from '../decorationInstances';
import { LEVELS, SPAWN_CONFIG, type Vec3 } from '@/core/config';

/**
 * LEVEL-03 DATA — "Los Diques y el Puente Transbordador" (cota 0 m, SPEC 09
 * N3). E11 part 2 (issue #12): FIRST EXTERIOR layout + the transbordador
 * gondola. No puzzles yet (PUZ-03-A..D land in later parts and mount their
 * own components; the manifest lists no puzzles while the level is a
 * traversal shell, same convention as the N2 part-1 shell). Pure transforms
 * — `Level03.tsx` maps the arrays onto the framework pieces.
 *
 * The port reads as a SQUARE ANNULUS around a water ring (the "río anular",
 * SPEC 09 §N3), origin-centered so the shadow camera stays small:
 *
 *   - ISLAND (muelle B): |x| ≤ 10, |z| ≤ 10, top y 0.1 — the far side.
 *   - RIVER: water ring between the island edge (±10) and the outer dock
 *     edge (±26) — 16 m of water, ONLY crossable on the gondola.
 *   - OUTER DOCKS (muelle A + north/east/west quays): ±26..±48, top y 0.1.
 *
 * The TRANSBORDADOR gondola (MovingPlatform linear mode) shuttles along Z
 * at x 0: dock A boarding edge (z 26) ↔ island disembark edge (z 10), deck
 * top flush with the walk tops (0.1). At the extremes the deck edge meets
 * the dock edge EXACTLY (sandbox convention, `?scene=platforms`): no overlap
 * with the fixed slabs, a 0 m step at embark/disembark. The dock→island gap
 * with the gondola away is 16 m (≥ 5 m unjumpable rule, SPEC 13 §10).
 *
 * SPEC 09 §N3 jump windows (≥ 0.25 s) apply to the PUZ-03-C container hops
 * (later part); the gondola itself has a 3 s dwell — a slow, legible rhythm.
 *
 * Falls into the river hit the annular kill volume (checkpoint respawn);
 * falls off the outer quay edge hit the global catcher.
 */

/** Single source of truth: the level manifest from core config. */
export const LEVEL_03 = LEVELS[2];

/** Spawn vector (capsule-derived Y + plate top offset, same as N1/N2). */
export const SPAWN: Vec3 = [
  LEVEL_03.spawn.position[0],
  SPAWN_CONFIG.capsuleHeight / 2 + 0.1,
  LEVEL_03.spawn.position[1],
];

// ---------------------------------------------------------------------------
// Kit layout (registered kit.* ids only — rule 3). Minimal port dressing:
// the full art pass (silos, gantry cranes, galpones) lands in part 7.
// ---------------------------------------------------------------------------

/** 2×2 m plate-floor row along X (visual; collision comes from the slabs). */
function plateRunX(x0: number, count: number, z: number, y: number): KitPiecePlacement[] {
  return Array.from({ length: count }, (_, i): KitPiecePlacement => ({
    asset: 'kit.plate-floor',
    position: [x0 + i * 2, y, z],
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

/** Inner quay edge (river side) — solid railings, jumpable but legible. */
const QUAY_EDGE_Y = 0.1;
const southQuayRails = railingRunX([-25, -23, -21, -19, -17, -15, -13, -11, -9, -7, -5, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25], 25.9, QUAY_EDGE_Y);
// The NORTH edge leaves x −2..2 OPEN: the PUZ-03-C landing window (the last
// hop shuttle parks flush over this opening; a fall there still hits the river
// kill volume, so the opening is fair).
const northQuayRails = railingRunX([-25, -23, -21, -19, -17, -15, -13, -11, -9, -7, -5, -3, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25], -25.9, QUAY_EDGE_Y);
const eastQuayRails = railingRunZ([-25, -23, -21, -19, -17, -15, -13, -11, -9, -7, -5, -3, -1, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25], 25.9, QUAY_EDGE_Y);
const westQuayRails = railingRunZ([-25, -23, -21, -19, -17, -15, -13, -11, -9, -7, -5, -3, -1, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25], -25.9, QUAY_EDGE_Y);

export const LEVEL_03_KIT: KitPiecePlacement[] = [
  // ── Muelle A (south dock) waterfront dressing ──
  // Embark gate posts flanking the gondola (clear of the x 0 walk line).
  { asset: 'kit.column-foundry', position: [-6, 0, 28] },
  { asset: 'kit.column-foundry', position: [6, 0, 28] },
  { asset: 'kit.gear-medium', position: [-6, 3.2, 27.4] },
  { asset: 'kit.gear-medium', position: [6, 3.2, 27.4] },
  // Overhead gantry hint across the embark zone (≥ 2.2 m: registry 'none'
  // preset allowed, SPEC 13 §2.1 — dressing only).
  { asset: 'kit.beam-riveted', position: [0, 4.2, 28] },
  { asset: 'kit.beam-riveted', position: [4, 4.2, 28] },
  // Monumental sodium lamps along the south quay (spawn → embark).
  { asset: 'kit.lamp-monumental', position: [-24, 0, 36] },
  { asset: 'kit.lamp-monumental', position: [-10, 0, 32] },
  { asset: 'kit.lamp-monumental', position: [4, 0, 36] },
  { asset: 'kit.lamp-monumental', position: [20, 0, 32] },
  // Narrative channel prop (issue #125, SPEC 10 §2): Clara's voice tube at
  // the muelle A west end, beside the spawn — the N3 beat's diegetic channel
  // (bronze acoustic tube, origin = wall-bracket base facing local +Y; local
  // +Y rotated by −π/2 reads +Z, north, toward the quay walk line).
  { asset: 'prop.voice-tube', position: [-24, 0.1, 33], rotationY: -Math.PI / 2 },
  // Quay props (crane counterweight stand-ins + pipe runs).
  { asset: 'kit.valve-giant', position: [-34, 0, 40] },
  { asset: 'kit.pipe-straight', position: [-20, 2.6, 44] },
  { asset: 'kit.pipe-straight', position: [-16, 2.6, 44] },
  { asset: 'kit.pipe-elbow', position: [-12, 2.6, 44] },

  // ── North quay: GALPÓN graybox (PUZ-03-D destination, west end) + rail
  //    dressing. The shed reads from the whole quay; its door faces east
  //    toward the rail line. ──
  { asset: 'kit.column-foundry', position: [-46.5, 0, -30] },
  { asset: 'kit.column-foundry', position: [-46.5, 0, -38] },
  { asset: 'kit.column-foundry', position: [-41.5, 0, -30] },
  { asset: 'kit.column-foundry', position: [-41.5, 0, -38] },
  { asset: 'kit.beam-riveted', position: [-44, 4.2, -30] },
  { asset: 'kit.beam-riveted', position: [-44, 4.2, -38] },
  { asset: 'kit.gear-large', position: [-41, 1.5, -34], collider: solidDiscCollider(2.5, 0.625, 0.255) }, // buffer stop, main rail end
  { asset: 'kit.gear-medium', position: [38, 1.2, -34], collider: solidDiscCollider(1, 0.23) }, // buffer stop, main rail east end

  // ── Island (muelle B) dressing ──
  { asset: 'kit.column-foundry', position: [-8, 0, -8] },
  { asset: 'kit.column-foundry', position: [8, 0, -8] },
  { asset: 'kit.column-foundry', position: [8, 0, 8] },
  { asset: 'kit.gear-large', position: [-8, 1.8, -7.2], collider: solidDiscCollider(2.5, 0.625, 0.255) },
  { asset: 'kit.lamp-monumental', position: [-6, 0, 6] },
  { asset: 'kit.lamp-monumental', position: [7, 0, -2] },
  ...plateRunX(-8, 8, 2, 0.02), // embark apron dressing (slab below carries collision)
  ...plateRunX(-8, 8, 4, 0.02),

  // ── Inner quay edge railings (river side), all four quays. The SOUTH
  //    edge leaves x −4..4 OPEN: the gondola embark/disembark window. ──
  ...southQuayRails,
  ...northQuayRails,
  ...eastQuayRails,
  ...westQuayRails,

  // ── Island edge railings: north/west/east closed, SOUTH edge (gondola
  //    arrival, x −2.5..2.5) open. ──
  ...railingRunX([-9, -7, -5, -3, -1, 1, 3, 5, 7, 9], -9.9, QUAY_EDGE_Y),
  ...railingRunZ([-9, -7, -5, -3, -1, 1, 3, 5, 7], -9.9, QUAY_EDGE_Y),
  ...railingRunZ([-9, -7, -5, -3, -1, 1, 3, 5, 7], 9.9, QUAY_EDGE_Y),
  ...railingRunX([-9, -7, -5, 5, 7, 9], 9.9, QUAY_EDGE_Y),
];

// ---------------------------------------------------------------------------
// Physics floors — fixed CuboidColliders under every walkable area (kit
// plate-floor pieces are VISUAL only). All walk tops sit at y 0.1 (one level
// port: no step rises on the critical path, SPEC 06). The river is open
// water: no riverbed slabs — falls hit the annular kill volume mid-fall.
// ---------------------------------------------------------------------------

export interface LevelFloorSlab {
  position: Vec3;
  size: Vec3;
  visible?: boolean;
}

export const LEVEL_03_FLOORS: LevelFloorSlab[] = [
  // Island (muelle B), top 0.1.
  { position: [0, -0.4, 0], size: [20, 1, 20] },
  // Outer docks (top 0.1): N/S bands span the full width (corners included),
  // E/W quays fill the middle band between them.
  { position: [0, -0.4, 37], size: [96, 1, 22] }, // south (muelle A), z 26..48
  { position: [0, -0.4, -37], size: [96, 1, 22] }, // north quay, z −48..−26
  { position: [37, -0.4, 0], size: [22, 1, 52] }, // east quay, x 26..48
  { position: [-37, -0.4, 0], size: [22, 1, 52] }, // west quay, x −48..−26
];

// ---------------------------------------------------------------------------
// KillVolumes — the ANNULAR river (4 boxes approximating the water ring,
// SPEC 09 §N3: "el río bajo el nivel como kill volume anular") plus the
// mandatory global catcher spanning the whole level footprint (RF-139
// §12.5). Water tops read at y −0.9; the kill band starts at y −2 so a fall
// into the river respawns at the checkpoint before any landing.
// ---------------------------------------------------------------------------

export const LEVEL_03_KILL_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  { id: 'kv.n3.rio-sur', position: [0, -5, 18], size: [52, 6, 16] }, // x −26..26, z 10..26
  { id: 'kv.n3.rio-norte', position: [0, -5, -18], size: [52, 6, 16] },
  { id: 'kv.n3.rio-este', position: [18, -5, 0], size: [16, 6, 20] }, // z −10..10
  { id: 'kv.n3.rio-oeste', position: [-18, -5, 0], size: [16, 6, 20] },
  { id: 'kv.n3.global', position: [0, -14, 0], size: [110, 4, 110] },
];

// ---------------------------------------------------------------------------
// TRANSBORDADOR (E11 part 2, SPEC 09 §N3 / plan task 1 closure): the ferry
// gondola — a MovingPlatform LINEAR shuttle on the Z axis at x 0, governed
// by `rx.n3.barquilla` (RF-016): injecting a MEDIA sample slows the cycle to
// 25 % (the PUZ-03-A schoolhouse interaction, fully functional from here).
// Extremes are FLUSH with the dock edges (deck edge meets the quay edge
// exactly, `?scene=platforms` convention) so embark/disembark is a 0 m step;
// the 11 m travel crosses the 16 m water gap edge-to-edge in ~7 s at cruise.
// The 3 s dwell at each extreme gives the legible boarding rhythm (visual +
// the cycle's ease in/out). Balance scaling (SPEC 05 §4.2) applies in
// LEVEL code when PUZ-03-A lands, exactly like the level-01/02 puzzles.
// ---------------------------------------------------------------------------

export const LEVEL_03_GONDOLA = {
  /** Save-registry puzzle id (PUZ-03-A lands with the slowdown puzzle). */
  puzzleId: 'PUZ-03-A' as const,
  /** Receiver whose effect governs the cycle (media band). */
  receiverId: 'rx.n3.barquilla',
  /** MEDIA emitter beside the embark zone (fresh sample one absorb away). */
  emitterId: 'em.n3.barquilla',
  /** Governance factor while an injection is in effect (RF-016). */
  slowSpeedScale: 0.25,
  /** Deck extents [w, h, d] — top flush with the 0.1 walk tops. */
  size: [5, 0.3, 5] as Vec3,
  /** Deck CENTER at extreme A (dock A boarding edge, deck spans z 21..26). */
  origin: [0, -0.05, 23.5] as Vec3,
  /** Deck CENTER at extreme B (island edge, deck spans z 10..15). */
  target: [0, -0.05, 12.5] as Vec3,
  /** Cruise speed m/s (slow ferry: readable rhythm + safe ride). */
  cruiseSpeed: 1.8,
  /** Ease-in/out acceleration m/s². */
  accel: 1.2,
  /** Dwell at each extreme, s (boarding window legibility). */
  dwellS: 3,
  /** Initial direction: start docked at the embark (dock A) side. */
  initialDirection: 1 as const,
  /** Deck graybox color. */
  color: '#4d5f8f',
} as const;

// ---------------------------------------------------------------------------
// Frequency nodes — the gondola governance pair (RF-016). The receiver's
// placeholder mechanism ('gondola') keeps RF-139 §12.3 green until
// PUZ-03-A mounts the real puzzle latch; `Level03` clears the effect after
// a hold window so repeat injections are possible (same interim contract
// the `?scene=platforms` room used before the puzzle layer existed).
// ---------------------------------------------------------------------------

export const LEVEL_03_NODES: FrequencyNodeProps[] = [
  {
    id: 'em.n3.barquilla',
    kind: 'emitter',
    bands: ['media'],
    hz: 45,
    position: [-4.5, 1.2, 28.5],
    housing: 'turbine',
    housingRotationY: Math.PI / 2,
  },
  {
    id: 'rx.n3.barquilla',
    kind: 'receiver',
    bands: ['media'],
    effects: { media: { speedScale: 1 } },
    position: [-4.5, 1.2, 24],
    housing: 'coil',
    housingRotationY: Math.PI / 2,
  },

  // ── PUZ-03-B crane governance pairs (one band per crane: baja / media /
  //    alta — 2 unlocked slots mean the player CANNOT hold all three at
  //    once: the slot-management lesson of the puzzle). Receivers sit on
  //    fixed floor spots clear of every rotor deck (radius 3); the effect
  //    content is a placeholder — the governance binding reads only its
  //    PRESENCE and freezes the rotor (slowSpeedScale 0).
  { id: 'em.n3.grua-1', kind: 'emitter', bands: ['baja'], hz: 18, position: [-9, 1.2, 1], housing: 'turbine' },
  { id: 'rx.n3.grua-1', kind: 'receiver', bands: ['baja'], effects: { baja: { speedScale: 1 } }, position: [-8.5, 1.2, 3], housing: 'coil' },
  { id: 'em.n3.grua-2', kind: 'emitter', bands: ['media'], hz: 45, position: [-3, 1.2, 4], housing: 'turbine' },
  { id: 'rx.n3.grua-2', kind: 'receiver', bands: ['media'], effects: { media: { speedScale: 1 } }, position: [2.5, 1.2, 2], housing: 'coil' },
  { id: 'em.n3.grua-3', kind: 'emitter', bands: ['alta'], hz: 92, position: [9, 1.2, 1], housing: 'turbine' },
  { id: 'rx.n3.grua-3', kind: 'receiver', bands: ['alta'], effects: { alta: { speedScale: 1 } }, position: [8.5, 1.2, 3], housing: 'coil' },

  // ── PUZ-03-D rail pairs (north quay, E11 part 8). The NULLIFIER emitter
  //    (RF-017 / SPEC 03 §1.2: active, 0 Hz, no bands, reads white) stands
  //    beside the BRAKING SECTION; its special sample is the only thing
  //    `rx.n3.freno` accepts (bands [] + acceptsZeroHz — the braking rail
  //    segment of the Sabueso). `rx.n3.aguja` (media) drives the rail
  //    SWITCH: phase 1 → main route, inverted phase → dead track (the
  //    RailHound entity consumes both injections from the bus — RF-017
  //    keeps the 0 Hz effect table-free). ──
  { id: 'em.n3.nulo', kind: 'emitter', bands: [], hz: 0, position: [-12, 1.2, -30.5], housing: 'turbine' },
  { id: 'rx.n3.freno', kind: 'receiver', bands: [], acceptsZeroHz: true, effects: {}, position: [-12, 1.2, -33], housing: 'coil' },
  { id: 'rx.n3.aguja', kind: 'receiver', bands: ['media'], effects: { media: { direction: 1 } }, position: [8, 1.2, -30.5], housing: 'coil' },
];

/** Receiver → mechanism map (validator §12.3: every receiver is consumed). */
export const LEVEL_03_MECHANISMS: Record<string, string> = {
  'rx.n3.barquilla': 'gondola',
  'rx.n3.grua-1': 'crane',
  'rx.n3.grua-2': 'crane',
  'rx.n3.grua-3': 'crane',
  'rx.n3.freno': 'brake-section',
  'rx.n3.aguja': 'rail-switch',
};

// ---------------------------------------------------------------------------
// PUZ-03-D (E11 part 8, SPEC 07 §2 + SPEC 09 §N3): the RAIL HOUND patrols
// the main rail on the north quay (a west↔east vaivén at 8 m/s, rail top
// 0.12) and its electrified track is the west passage's gatekeeper: the
// GALPÓN sits at the west end, past the braking section and the switch.
// Treating the rail opens the way:
// - 0 Hz (from `em.n3.nulo`) injected into `rx.n3.freno` ARMS the braking
//   section (x −14..−10, white legibility): the hound tripping it brakes,
//   stalls 12 s and resumes at the cautious 2 m/s (SPEC 07 §2);
// - media with INVERTED phase (RF-013) at `rx.n3.aguja` (the switch, x 8)
//   diverts it to the DEAD TRACK spur (z −34 → −44) — PERMANENT (RF-087:
//   PUZ-03-D latch) — clearing the main rail and opening the galpón route.
// Contact = electric discharge 30 (1 s cooldown, SPEC 05 §1.1); the frontal
// 30 m line gives fair warning (siren `alert` one-shot). Falls are the
// river's problem; the quay route has no other hazards (checkpoint fair).
// ---------------------------------------------------------------------------

export const LEVEL_03_HOUND: RailHoundDef = {
  id: 'hound.n3.1',
  railY: 0.12,
  waypoints: [
    [-40, -34],
    [36, -34],
  ],
  divertedWaypoints: [
    [8, -34],
    [8, -44],
  ],
  brakeReceiverId: 'rx.n3.freno',
  brakeSection: { axis: 'x', from: -14, to: -10 },
  switchReceiverId: 'rx.n3.aguja',
};

// ---------------------------------------------------------------------------
// Second hound (issue #135, decision A — SPEC 09 §N3 "Sabueso de Riel ×2
// (tutorial de 0 Hz + amenaza real)"): the TUTORIAL hound above is fully
// tratable (0 Hz brake + switch diversion); the REAL THREAT patrols the same
// main lane with NO switch — the diversion that clears the tutorial hound
// does nothing to it (issue #135 decision A: it cannot be removed, only
// managed with the learned 0 Hz brake). It shares the brake receiver and
// section (`rx.n3.freno`, x −14..−10 — the one nullifier emitter beside the
// track, SPEC 09 §N3) and starts ANTI-PHASE (east end, facing west) so the
// two hounds spawn at opposite ends of the vaivén.
// ---------------------------------------------------------------------------

export const LEVEL_03_HOUND_THREAT: RailHoundDef = {
  id: 'hound.n3.2',
  railY: 0.12,
  waypoints: [
    [36, -34],
    [-40, -34],
  ],
  brakeReceiverId: 'rx.n3.freno',
  brakeSection: { axis: 'x', from: -14, to: -10 },
};

/** All N3 hound mounts (SPEC 07 §5 counts N3 Sabuesos = 2; issue #135). */
export const LEVEL_03_HOUNDS: RailHoundDef[] = [LEVEL_03_HOUND, LEVEL_03_HOUND_THREAT];

// ---------------------------------------------------------------------------
// Rail track visuals (graybox): two steel rails per segment (gauge 1.435,
// tops 0.12) + the switch spur to the dead track. Collision-free dressing —
// the electrified-rail damage volumes (later part) and the hound carry the
// gameplay.
// ---------------------------------------------------------------------------

export interface RailSegment {
  /** Segment center (rails run along X for the main track, Z for the spur). */
  position: Vec3;
  /** Length along the run axis (m). */
  length: number;
  /** Run axis of the two rails. */
  axis: 'x' | 'z';
}

export const LEVEL_03_RAILS: RailSegment[] = [
  { position: [-2, 0.06, -34], length: 80, axis: 'x' }, // main rail, x −42..38
  { position: [8, 0.06, -39], length: 10, axis: 'z' }, // dead-track spur, z −34..−44
];

// ---------------------------------------------------------------------------
// Electrified rail (E11 part 9, SPEC 07 §2 + SPEC 05 §1.1): the rail the
// Sabueso patrols is LIVE — `electric-discharge` strips (30 per contact, 1 s
// re-application cooldown, the E05 harmony source) hug the track. The charge
// FOLLOWS the hound: the main strip is live until PUZ-03-D (diversion) moves
// it to the spur — the galpón route only becomes crossable once the main
// rail goes dark. Strips are thin (2.4 m wide): a deliberate jump-over at
// the crossing, never a wall; the crackle overlay marks the live side.
// ---------------------------------------------------------------------------

export const LEVEL_03_ELECTRIFIED_RAIL = {
  /** Main-rail strip (center/size AABB, y band generous for capsule center). */
  main: { position: [-2, 0.35, -34] as Vec3, size: [78, 0.7, 2.4] as Vec3 },
  /** Dead-track spur strip (goes live with the diverted hound). */
  spur: { position: [8, 0.35, -39] as Vec3, size: [2.4, 0.7, 10] as Vec3 },
};

// ---------------------------------------------------------------------------
// PUZ-03-B (E11 part 6, SPEC 09 §N3): the 3 gantry cranes (MovingPlatform
// ROTOR mode) on muelle B's north strip. Each crane spins at its own pace;
// injecting its band FREEZES the rotor (RF-016 governance, slowSpeedScale 0
// — one band per crane: baja / media / alta, so holding all three at once is
// impossible with 2 slots = slot management). A crane is ALIGNED when frozen
// with the spin angle inside `toleranceRad` of `targetAngle` (the boom points
// at its suspended container): it then LATCHES (RF-087 flag
// `PUZ-03-B.grua-i`) and its container slides out north over the river,
// clearing the blocked north passage. All 3 latched = PUZ-03-B solved.
// Alignment legibility: each crane's deck carries an off-center gold marker
// (KinematicCarrier default) and a fixed floor plate marks the target angle.
// ---------------------------------------------------------------------------

export interface CraneConfig {
  /** Crane index label (1..3). */
  id: string;
  /** RF-087 per-crane latch flag (save registry, mid-puzzle step). */
  flagId: string;
  /** Governance pair: freezing receiver + its band emitter. */
  receiverId: string;
  emitterId: string;
  band: 'baja' | 'media' | 'alta';
  emitterHz: number;
  /** Rotor disc (MovingPlatform `rotor` mode, deck top flush 0.1). */
  crane: {
    carrierId: string;
    /** Disc CENTER (y = deck-top − thickness/2 for a flush 0.1 top). */
    center: Vec3;
    /** Disc diameter + thickness (m). */
    diameter: number;
    thickness: number;
    /** Signed spin speed rad/s and mount angle. */
    angularSpeed: number;
    startAngle: number;
  };
  /** Alignment window: target spin angle (rad) + tolerance (rad). */
  targetAngle: number;
  toleranceRad: number;
  /** Suspended container (linear carrier, slides north when latched). */
  container: {
    carrierId: string;
    origin: Vec3;
    target: Vec3;
    size: Vec3;
    cruiseSpeed: number;
    accel: number;
    dwellS: number;
  };
}

/** Seconds a freezing injection stays active before the retry clears it. */
export const LEVEL_03_CRANE_HOLD_S = 3;

// ---------------------------------------------------------------------------
// PUZ-03-C (E11 part 7, SPEC 09 §N3): TIMING HOPS over the north river. With
// PUZ-03-B solved, the released crane container 2 (x 0, center z −14, deck
// top 2.6) becomes the takeoff for a lane of two oscillating shuttle
// containers crossing to the north quay (inner edge z −26). The shuttles are
// linear carriers on z with dwell 0.6 s at both extremes: the rhythm (visual
// gold strip + mechanical tick at every snap) opens and closes each jump
// window. Fairness (§10 / §N3, proven in `core/systems/timingJumps.test.ts`
// against these exact numbers): every hop's gap ≤ 3.5 m when legal, window
// ≥ 0.25 s at every Balanza `platform-cycle` speed (cristal 1.15× / hierro
// 0.85× — the matrix DEMONSTRABLY changes the rhythm via
// `useBalanceScaledParams(3).carrierSpeed`, the FunicularPuzzle wiring).
// Far extremes deliberately exceed the crossable gap: the windows open
// periodically, no constant-state solution. Falls hit the river kill volume
// (checkpoint respawn — no soft-lock: the lane is stateless, the gate is the
// PUZ-03-B flag). SOLVE: the trigger plate on the north quay landing window
// (`tv.n3.salto`) marks PUZ-03-C solved (RF-087 persistence).
// ---------------------------------------------------------------------------

export interface HopShuttleConfig {
  carrierId: string;
  /** Deck center at the NEAR extreme (island side) and FAR extreme. */
  nearCenter: Vec3;
  farCenter: Vec3;
  size: Vec3;
  cruiseSpeed: number;
  accel: number;
  dwellS: number;
  /** Initial travel direction (anti-phase starts keep the rhythm staggered). */
  initialDirection: 1 | -1;
}

export const LEVEL_03_HOPS = {
  /** Save-registry puzzle id (traversal puzzle — no frequency receiver). */
  puzzleId: 'PUZ-03-C' as const,
  /** Gate flag: the lane only runs once PUZ-03-B released the containers. */
  gateFlag: 'PUZ-03-B' as const,
  /** Trigger plate on the north quay landing window (solves the puzzle). */
  solveTrigger: { id: 'tv.n3.salto', position: [0, 1.3, -27.5] as Vec3, size: [6, 2.6, 3] as Vec3 },
  /** Shuttle containers (tops flush with the released container's 2.6). */
  shuttles: [
    {
      carrierId: 'carrier.n3.salto-1',
      nearCenter: [0, 1.3, -18.2] as Vec3,
      farCenter: [0, 1.3, -20.8] as Vec3,
      size: [2.6, 2.6, 2.6] as Vec3,
      cruiseSpeed: 1.4,
      accel: 3,
      dwellS: 0.6,
      initialDirection: 1 as const,
    },
    {
      carrierId: 'carrier.n3.salto-2',
      nearCenter: [0, 1.3, -23.7] as Vec3,
      farCenter: [0, 1.3, -25.9] as Vec3,
      size: [2.6, 2.6, 2.6] as Vec3,
      cruiseSpeed: 1.4,
      accel: 3,
      dwellS: 0.6,
      initialDirection: -1 as const,
    },
  ] as HopShuttleConfig[],
} as const;

export const LEVEL_03_CRANES: CraneConfig[] = [
  {
    id: 'grua-1',
    flagId: 'PUZ-03-B.grua-1',
    receiverId: 'rx.n3.grua-1',
    emitterId: 'em.n3.grua-1',
    band: 'baja',
    emitterHz: 18,
    crane: {
      carrierId: 'carrier.n3.grua-1',
      center: [-5, -0.1, -2],
      diameter: 6,
      thickness: 0.4,
      angularSpeed: 0.55,
      startAngle: 0,
    },
    targetAngle: Math.atan2(-4, -3), // boom points at its container (SW)
    toleranceRad: 0.2,
    container: {
      carrierId: 'carrier.n3.contenedor-1',
      origin: [-8, 1.3, -6],
      target: [-8, 1.3, -14],
      size: [3, 2.6, 3],
      cruiseSpeed: 1.4,
      accel: 3,
      dwellS: 0,
    },
  },
  {
    id: 'grua-2',
    flagId: 'PUZ-03-B.grua-2',
    receiverId: 'rx.n3.grua-2',
    emitterId: 'em.n3.grua-2',
    band: 'media',
    emitterHz: 45,
    crane: {
      carrierId: 'carrier.n3.grua-2',
      center: [0, -0.1, -2],
      diameter: 6,
      thickness: 0.4,
      angularSpeed: -0.5, // opposite spin: the timing read stays fresh
      startAngle: Math.PI,
    },
    targetAngle: -Math.PI / 2, // boom points straight at its container (S→N lane)
    toleranceRad: 0.2,
    container: {
      carrierId: 'carrier.n3.contenedor-2',
      origin: [0, 1.3, -6],
      target: [0, 1.3, -14],
      size: [3, 2.6, 3],
      cruiseSpeed: 1.4,
      accel: 3,
      dwellS: 0,
    },
  },
  {
    id: 'grua-3',
    flagId: 'PUZ-03-B.grua-3',
    receiverId: 'rx.n3.grua-3',
    emitterId: 'em.n3.grua-3',
    band: 'alta',
    emitterHz: 92,
    crane: {
      carrierId: 'carrier.n3.grua-3',
      center: [5, -0.1, -2],
      diameter: 6,
      thickness: 0.4,
      angularSpeed: 0.6,
      startAngle: Math.PI / 2,
    },
    targetAngle: Math.atan2(-4, 3), // boom points at its container (SE)
    toleranceRad: 0.2,
    container: {
      carrierId: 'carrier.n3.contenedor-3',
      origin: [8, 1.3, -6],
      target: [8, 1.3, -14],
      size: [3, 2.6, 3],
      cruiseSpeed: 1.4,
      accel: 3,
      dwellS: 0,
    },
  },
];


export const LEVEL_03_BALANCE_VALVE = {
  id: 'balance-valve.n3',
  levelId: LEVEL_03.id,
  /** 0-based slot: decision 3 of 8 (`balanceStore.decisions[2]`). */
  decisionIndex: 2,
  /** Console at the galpón door (the exit puzzle, west end of the north
      quay); front faces the arriving player (east, local −Z rotated π/2). */
  position: [-42.5, 0.1, -32.5] as Vec3,
  rotationY: Math.PI / 2,
  /** The exit latch arms the valve across sessions (same as N1/N2). */
  armOnPuzzle: 'PUZ-03-D',
} as const;

// ---------------------------------------------------------------------------
// Decoration (RF-123): sodium lamp posts along the south quay + the island,
// rivet rows on the gate posts, additive light shafts over the embark zone
// and the island apron. Same instanced presets as N1/N2 (≤ 8 draw calls).
// ---------------------------------------------------------------------------

export const LEVEL_03_DECORATION: DecorRun[] = [
  // Sodium lamp posts (quay walk line + island).
  ...[
    [-26, 30],
    [-14, 30],
    [-2, 30],
    [10, 30],
    [22, 30],
    [30, 12],
    [-30, -12],
    [-4, -6],
  ].flatMap(([x, z]): DecorRun[] => [
    { preset: 'lamp-post', origin: [x, 0.1, z], count: 1 },
    { preset: 'lamp-head', origin: [x, 1.7, z], count: 1 },
  ]),
  // Rivet rows on the embark gate posts (dressing).
  ...[-5.85, 5.85].flatMap((x): DecorRun[] => [
    { preset: 'rivet', origin: [x, 1.2, 27.8], direction: [0, 0, 1], count: 3, spacing: 1, pitch: 0 },
  ]),
  // Additive light shafts over the set pieces (cheap volumetric).
  { preset: 'light-shaft', origin: [0, 2.4, 26], count: 1 },
  { preset: 'light-shaft', origin: [-4.5, 2.2, 26], count: 1 },
  { preset: 'light-shaft', origin: [0, 2.2, 2], count: 1 },
];

// ---------------------------------------------------------------------------
// Calibration Stations (SPEC 05 §2): st-n3-01 on muelle A (spawn quay),
// st-n3-02 on the island (base of the transbordador arrival).
// ---------------------------------------------------------------------------

export const LEVEL_03_STATIONS: Array<{ id: string; levelId: string; position: Vec3 }> = [
  { id: 'st-n3-01', levelId: LEVEL_03.id, position: [-8, 0.1, 30] },
  { id: 'st-n3-02', levelId: LEVEL_03.id, position: [5, 0.1, 5] },
];

// ---------------------------------------------------------------------------
// Diegetic signs (RF-109): catalog keys resolved via `t` at render time.
// ---------------------------------------------------------------------------

export const LEVEL_03_SIGNS: LevelSignPlacement[] = [
  // Depth/route plate at spawn (faces west, toward the spawn point).
  { text: 'level-03.sign.cota', position: [-26, 1.8, 34], rotationY: -Math.PI / 2 },
  // Gondola hint beside the embark zone (faces south, readable while
  // approaching the boarding window along muelle A).
  { text: 'level-03.sign.transbordador', position: [0, 1.8, 27.2], rotationY: 0 },
  // Island plate on muelle B's north edge (faces the arriving player).
  { text: 'level-03.sign.isla', position: [0, 1.8, -8.6], rotationY: 0 },
  // Hop-lane plate at the PUZ-03-C takeoff (faces south, read from the island
  // strip before stepping onto the released container).
  { text: 'level-03.sign.salto', position: [2.4, 1.8, -10.6], rotationY: 0 },
  // Galpón plate on the shed's east face (PUZ-03-D destination).
  { text: 'level-03.sign.galpon', position: [-40.8, 1.8, -34], rotationY: Math.PI / 2 },
];

// ---------------------------------------------------------------------------
// Navigation landmarks — dev bridge `__tpLandmark(name)` teleports through
// these; the ordered list IS the documented spawn → island walk.
// ---------------------------------------------------------------------------

export interface LevelLandmark {
  name: string;
  position: [number, number];
  hint: string;
}

export const LEVEL_03_LANDMARKS: readonly LevelLandmark[] = [
  { name: 'spawn', position: [-30, 34], hint: 'muelle A west end — st-n3-01 nearby + cota sign' },
  { name: 'quay', position: [-8, 30], hint: 'south quay walk, sodium lamps + station st-n3-01' },
  { name: 'emitter', position: [-4.5, 28.5], hint: 'em.n3.barquilla (media 45 Hz) — absorb before boarding' },
  { name: 'receiver', position: [-4.5, 24], hint: 'rx.n3.barquilla — inject to slow the gondola to 25 %' },
  { name: 'embark', position: [0, 28], hint: 'gondola boarding window (dwell 3 s, deck flush with the quay edge)' },
  { name: 'ride', position: [0, 19], hint: 'mid-crossing over the annular river (kill volume below)' },
  { name: 'island', position: [0, 8], hint: 'disembark on muelle B — deck flush with the island edge' },
  { name: 'station-b', position: [5, 5], hint: 'st-n3-02 on the island + isla sign on the north edge' },
  { name: 'hops', position: [0, -12], hint: 'PUZ-03-C takeoff on released container 2 (needs PUZ-03-B) — hop the shuttle rhythm north' },
  { name: 'landing', position: [0, -28], hint: 'north quay landing window (tv.n3.salto solves PUZ-03-C)' },
  { name: 'freno', position: [-12, -30], hint: 'braking section + em.n3.nulo (0 Hz) + rx.n3.freno — arm the Sabueso trap' },
  { name: 'aguja', position: [8, -30], hint: 'rail switch rx.n3.aguja (media, invert phase → dead track)' },
  { name: 'galpon', position: [-40, -34], hint: 'galpón graybox at the west end (PUZ-03-D opens this route)' },
];

/**
 * River water surface planes (visual only — collision/kill comes from the
 * kill volumes). Mounted by `Level03` as dark planes just below the walk
 * tops so the ring reads as water from the quays.
 */
export const LEVEL_03_WATER_PLANES: Array<{ position: Vec3; size: [number, number] }> = [
  { position: [0, -0.9, 18], size: [52, 16] }, // south ring
  { position: [0, -0.9, -18], size: [52, 16] }, // north ring
  { position: [18, -0.9, 0], size: [16, 20] }, // east ring
  { position: [-18, -0.9, 0], size: [16, 20] }, // west ring
];

// ---------------------------------------------------------------------------
// Narrative (issue #125, SPEC 10 §3 row N3): the mandatory N3 beat — Los
// Turnos del Vapor recognise Kael as «uno de los que no corta la luz» (the
// GDD §4 factions enter the game text; afinador neutral). Clara relays the
// workers' recognition through her bronze tube (channel `clara-tube`), which
// the kit mounts beside the spawn. The beat fires on a zone trigger across
// the muelle A walk line toward the embark zone (spawn far OUTSIDE the
// volume). UNIQUE: latched into the save at start, never replayed on
// re-entry, death or reload (N1/N2 semantics). Lines are catalog keys only
// (RF-109) — the Spanish content lives in `core/i18n/es-AR.ts`
// (`story.n3.turnos.*`).
// ---------------------------------------------------------------------------

/** Turnos del Vapor zone trigger: box across the south quay walk line. */
export const LEVEL_03_TRIGGER_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  // x −4..4, z 28..32: spans the south quay walk (z 26..48) on the direct
  // spawn → gondola-embark line; the spawn (x −30, z 34) stays far outside.
  { id: 'zone.n3.turnos', position: [0, 1.2, 30], size: [8, 3, 4] },
];

/** N3 story beats (SPEC 10 §3 — factions: afinador neutral). */
export const LEVEL_03_STORY_BEATS: StoryBeat[] = [
  {
    id: 'beat.n3.turnos-vapor',
    levelId: LEVEL_03.id,
    channel: 'clara-tube',
    trigger: { kind: 'zone', volumeId: 'zone.n3.turnos' },
    lines: [
      'story.n3.turnos.reconocimiento.1',
      'story.n3.turnos.reconocimiento.2',
      'story.n3.turnos.reconocimiento.3',
    ],
    unique: true,
  },
];
