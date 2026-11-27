import type { DetectionOccluderDef, TurretDef, Vec3, WatcherRouteDef } from '@/core/config';
import type { FrequencyNodeProps } from '@/entities';
import { LEVEL_05 } from '@/core/config/levels.config';
import type { DecorRun } from '../decorationInstances';
import type { KitPiecePlacement, LevelFloorSlab, LevelLandmark, LevelSignPlacement } from '../levelFramework';
import type { ShadowCasterConfig, ShadowCasterFrequency } from '@/scene/ShadowCaster';
import type { StoryBeat } from '@/core/systems/story';

/**
 * LEVEL-05 DATA — "Las Galerías de la Avenida Colosal" (cota +60 m, SPEC 09
 * N5). E13 part 3 (issue #14): the monumental AVENUE LAYOUT — one open civic
 * exterior (first `civico` stratum level), three surveillance zones, and
 * the DESIGNED shadow corridors. PUZ-05-A..C mount in later parts (the
 * manifest lists no puzzles while the level is a layout shell — N2 part-1
 * convention); the reflectors ALREADY mount live (they are the level's core
 * light sources and their foci feed every watcher's condition 3), but their
 * governance receivers + the alignment latch arrive with PUZ-05-A.
 *
 * ===========================================================================
 * AVENUE PLAN (x −6..126, z −9..9 — west → east):
 *
 *   z −12 ───────── south Art Déco façade row (4 m modules) ─────────
 *   z −9..9        THE AVENUE (one level slab, top 0.1)
 *   z +12 ───────── north Art Déco façade row ─────────
 *
 *   spawn/x0    ZONA 1 (x 10..40)   ZONA 2 (x 45..75)   ZONA 3 (x 80..110)  estación/x120
 *   st-n5-01    reflector R1 (N)    reflector R2 (S)    reflector R3 (N)    st-n5-02
 *               kiosk K1 (mid)      kiosk K2 (mid)      kiosk K3 (mid)
 * ===========================================================================
 *
 * SHADOW-CORRIDOR DESIGN (the level's contract — SPEC 09 §N5, DoD 1):
 * each zone is ONE reflector + ONE mid-avenue occluder kiosk + ONE watcher
 * crossing the avenue through the middle. The reflector parks aiming
 * STRAIGHT ACROSS the avenue (R1/R3 south←north, R2 north←south): its lit
 * cone covers the central crossing lane, so a player crossing in the open is
 * ILLUMINATED → the zone watcher detects (cone + LOS + condition 3 all
 * pass). The 3.5 m kiosk standing mid-lane casts a REAL shadow pocket
 * behind it — the only guaranteed safe spot while the reflector is parked.
 *
 * INTENDED PUZ-05-A ROUTE (data comment = design doc): inject MEDIA into
 * each zone's governance receiver (`rx.n5.reflector.1..3`, mounted with the
 * puzzle) to rotate the rotor ±90° so the beam sweeps ALONG the avenue
 * (yaw ±π/2) instead of across it. With all three rotated ("aligned"), the
 * whole central lane of all three zones goes dark → the documented crossing
 * spawn → st-n5-01 → K1 pocket → zone lane → K2 → K3 → st-n5-02 is
 * walkable UNDETECTED (watchers still patrol — timing stays). Free order:
 * zones are independent; any rotation order works. PUZ-05-A latches on
 * "all 3 rotors parked within tolerance of their shadow yaw" (RF-087).
 *
 * Landmarks (SPEC 09 RF-086, issue #131): `landmark.kavanagh-moloch` rises
 * over the north skyline (mounted at the end of LEVEL_05_KIT) and the
 * `landmark.molino-aereo` Confitería sits just north of the west mouth as
 * the interlude composition point (RF-088). `landmark.obelisco` (already
 * produced, issue #18) is reserved for the EAST perspective closure —
 * not part of #131's six missing assets.
 */

export { LEVEL_05 };
export const SPAWN: Vec3 = [4, 0.1, 4];

// ---------------------------------------------------------------------------
// FLOORS — one level avenue slab (top 0.1, no step rises on the critical
// path, SPEC 06). Sidewalk reads come from kit dressing, not extra slabs.
// ---------------------------------------------------------------------------

export const LEVEL_05_FLOORS: LevelFloorSlab[] = [
  { position: [60, -0.4, 0], size: [132, 1, 18] }, // x −6..126, z −9..9
];

// ---------------------------------------------------------------------------
// KIT — the Art Déco façade rows (KIT-19, 4×8×0.6 modules) + monumental
// lamps (KIT-15). Facades stand at z ±12 (solid, shadow-casting — they are
// the avenue's ambient shadow structure); alleys between clusters stay open
// for later puzzles. The façade rows also WALL the level (no perimeter
// walls needed: the colliders keep the player on the avenue).
// ---------------------------------------------------------------------------

/** Facade module x positions: clusters per zone + station front. */
const FACADE_XS = [
  2, 6, 10, 14, // west mouth front
  18, 22, 26, 30, 34, 38, // zone 1
  46, 50, 54, 58, 62, 66, 70, 74, // zone 2
  82, 86, 90, 94, 98, 102, 106, 110, // zone 3
  114, 118, 122, // station front
] as const;

export const LEVEL_05_KIT: KitPiecePlacement[] = [
  // South façade row (facing +z, default asset orientation).
  ...FACADE_XS.map((x): KitPiecePlacement => ({ asset: 'kit.facade-artdeco', position: [x, 0.1, -12.3] })),
  // North façade row (facing −z).
  ...FACADE_XS.map((x): KitPiecePlacement => ({
    asset: 'kit.facade-artdeco',
    position: [x, 0.1, 12.3],
    rotationY: Math.PI,
  })),
  // Art Déco colonnade along both sidewalks — one column per zone mouth +
  // per kiosk approach (readable shadow structure, few bodies).
  ...[10, 22, 40, 52, 60, 74, 86, 95, 110].flatMap((x): KitPiecePlacement[] => [
    { asset: 'kit.column-artdeco', position: [x, 0.1, -9.2] },
    { asset: 'kit.column-artdeco', position: [x, 0.1, 9.2] },
  ]),
  // Monumental lamps (KIT-15) marking the zone mouths.
  ...[10, 40, 52, 74, 86, 114].map((x): KitPiecePlacement => ({
    asset: 'kit.lamp-monumental',
    position: [x, 0.1, x % 2 === 0 ? 6.5 : -6.5],
  })),
  // Narrative channel prop (issue #125, SPEC 10 §2): Vance's monochrome
  // screen on the south façade at the zone-1 mouth — the N5 beat's diegetic
  // channel (origin = center of the back face facing local +Y; rotated by
  // −π/2 it reads +Z, north, across the avenue).
  { asset: 'prop.vance-screen', position: [18, 2.5, -12], rotationY: -Math.PI / 2 },
  // PROP-N5-04 tram station (E13 assets task): elevated boarding platform at
  // the avenue's east end — the PUZ-05-C disembark anchor (deck top at 4.1;
  // front = glTF +Z turned WEST toward the arriving player).
  {
    asset: 'prop.n5.tram-station',
    position: [118, 0.1, 0],
    rotationY: -Math.PI / 2,
  },

  // ── HITO-01 skyline (issue #131, RF-086): the Coloso Kavanagh-Moloch —
  //    120 m of stepped concrete-prow mass closing the north skyline behind
  //    the façade rows (towering over the 8 m KIT-19 modules). Registry
  //    collider 'none' — pure backdrop (NONE_ALLOWLIST + verifier
  //    exemption).
  { asset: 'landmark.kavanagh-moloch', position: [50, 0, -130] },

  // ── HITO-06 interlude backdrop (issue #131): the Confitería del Molino
  //    Aéreo at the fixed `confiteria` camera composition point, just
  //    beyond the west-mouth façade row (footprint z −31..−13, clear of
  //    the x −6..126 / z ±9 avenue slab and the z −12.3 façade line).
  //    Front (glTF -Z) turned south toward the avenue and the interlude
  //    drift camera (rotationY π).
  { asset: 'landmark.molino-aereo', position: [0, 0, -22], rotationY: Math.PI },
];

// ---------------------------------------------------------------------------
// OCCLUDER KIOSKS — the mid-avenue shadow casters (static detection
// occluders: fixed bodies block detection rays by default AND cast the real
// spotlight/moon shadow — one geometry, both truths, RF-065). 3.5 m tall
// (head-covering, both capsule sample points), 3×3 m.
// ---------------------------------------------------------------------------

export const LEVEL_05_OCCLUDERS: DetectionOccluderDef[] = [
  { id: 'occluder.n5.kiosco.1', position: [25, 1.85, -3], size: [3, 3.5, 3] },
  { id: 'occluder.n5.kiosco.2', position: [60, 1.85, 3], size: [3, 3.5, 3] },
  { id: 'occluder.n5.kiosco.3', position: [95, 1.85, -3], size: [3, 3.5, 3] },
];

// ---------------------------------------------------------------------------
// REFLECTORS — the three surveillance light sources (E13 part 2's
// ShadowCaster, SPEC 09 §N5). Mounted 7 m up on façade brackets at the
// sidewalk edge, parked aiming STRAIGHT ACROSS the avenue (the crossing
// lane lit — see the SHADOW-CORRIDOR DESIGN header). NO `frequency` binding
// yet: PUZ-05-A mounts the governance receivers and the alignment latch;
// until then they are static (parked) light sources — the zones already
// read as surveilled, and the shadow pockets behind the kiosks already work.
// ---------------------------------------------------------------------------

export const LEVEL_05_REFLECTORS: ShadowCasterConfig[] = [
  {
    // ZONA 1: north sidewalk, parked aiming SOUTH across the avenue.
    id: 'reflector.n5.1',
    origin: [25, 7, 9],
    startYawRad: Math.PI, // −Z (across)
    angularSpeedRadS: 0.6, // ≈ 5 s of injection per 90° rotation (PUZ-05-A)
    pitchDownRad: Math.PI / 5,
    focusAngleRad: (80 * Math.PI) / 180,
    focusDistanceM: 24, // covers the full z −9..9 crossing
    poleHeightM: 7,
    castShadowRadiusM: 40,
  },
  {
    // ZONA 2: south sidewalk (mirrored), parked aiming NORTH.
    id: 'reflector.n5.2',
    origin: [60, 7, -9],
    startYawRad: 0, // +Z (across)
    angularSpeedRadS: 0.6,
    pitchDownRad: Math.PI / 5,
    focusAngleRad: (80 * Math.PI) / 180,
    focusDistanceM: 24,
    poleHeightM: 7,
    castShadowRadiusM: 40,
  },
  {
    // ZONA 3: north sidewalk again, parked aiming SOUTH.
    id: 'reflector.n5.3',
    origin: [95, 7, 9],
    startYawRad: Math.PI,
    angularSpeedRadS: 0.6,
    pitchDownRad: Math.PI / 5,
    focusAngleRad: (80 * Math.PI) / 180,
    focusDistanceM: 24,
    poleHeightM: 7,
    castShadowRadiusM: 40,
  },
];

/**
 * SHADOW YAW TARGETS (PUZ-05-A data, shipped ahead of the puzzle so the
 * design stays in one place): rotating a rotor to ±π/2 sweeps its beam ALONG
 * the avenue — off the crossing lane. The puzzle latches when all three
 * parked yaws sit within `alignToleranceRad` of these targets.
 */
export const LEVEL_05_REFLECTOR_SHADOW_YAW: Record<string, number> = {
  'reflector.n5.1': -Math.PI / 2, // west-along (away from the station)
  'reflector.n5.2': Math.PI / 2, // east-along
  'reflector.n5.3': -Math.PI / 2,
};

/** PUZ-05-A alignment tolerance (rad) — ~±0.1 (the rotor parks on release). */
export const LEVEL_05_ALIGN_TOLERANCE_RAD = 0.12;

/**
 * PUZ-05-A GOVERNANCE BINDINGS (E13 part 4): each reflector's rotor is
 * governed by a media receiver mounted AT the reflector (ShadowCaster's
 * `frequency` prop mounts the FrequencyNode itself — `Level05` must NOT map
 * `LEVEL_05_NODES`, which mirrors these same receivers for the validator).
 * Receiver positions: ground pedestals at each zone's kiosk approach —
 * reachable without crossing the lit lane (free-order solve, zones are
 * independent).
 */
export const LEVEL_05_REFLECTOR_FREQUENCIES: Record<string, ShadowCasterFrequency> = {
  'reflector.n5.1': {
    receiverId: 'rx.n5.reflector.1',
    band: 'media',
    receiverPosition: [21, 1.2, 6],
  },
  'reflector.n5.2': {
    receiverId: 'rx.n5.reflector.2',
    band: 'media',
    receiverPosition: [64, 1.2, -6],
  },
  'reflector.n5.3': {
    receiverId: 'rx.n5.reflector.3',
    band: 'media',
    receiverPosition: [91, 1.2, 6],
  },
};

/** PUZ-05-A manifest block (puzzle id + driving receivers, validator §12.1). */
export const LEVEL_05_PUZZLE_A = {
  puzzleId: 'PUZ-05-A' as const,
  receiverIds: Object.values(LEVEL_05_REFLECTOR_FREQUENCIES).map((f) => f.receiverId),
};

// ---------------------------------------------------------------------------
// WATCHER ROUTES — base garrison (SPEC 07 §5: Vigía ×4 BEFORE the Balanza;
// the balance rounding task wires `garrisonWatcherCount` over these routes).
// alpha/beta/gamma CROSS the avenue through the middle (through the lit lane
// and the kiosk pockets) — detection condition 3 is the only thing that
// changes between the parked beam and the aligned corridor. delta beats the
// long south sidewalk.
// ---------------------------------------------------------------------------

export const LEVEL_05_WATCHER_ROUTES: WatcherRouteDef[] = [
  { id: 'watcher.n5.alpha', waypoints: [[16, 0], [34, 0]], groundY: 0.1 },
  { id: 'watcher.n5.beta', waypoints: [[52, 0], [68, 0]], groundY: 0.1 },
  { id: 'watcher.n5.gamma', waypoints: [[87, 0], [103, 0]], groundY: 0.1 },
  { id: 'watcher.n5.delta', waypoints: [[10, 6.5], [110, 6.5]], groundY: 0.1 },
];

// ---------------------------------------------------------------------------
// TURRET MOUNTS (data only — PUZ-05-B mounts the live entities): SPEC 07 §5
// gives N5 Torreta ×3 before the Balanza. Brackets on the façade line
// overlooking each zone's kiosk approach (motor = absorbable media emitter,
// frozen latch RF-063 — same contract as `turret.n4.1`).
// ---------------------------------------------------------------------------

export const LEVEL_05_TURRET_MOUNTS: TurretDef[] = [
  {
    id: 'turret.n5.1',
    position: [40, 5, -11.5],
    yaw: Math.PI * 0.25, // NE into the zone-1 approach
    sweepHalfArcRad: Math.PI / 4,
    pitchDownRad: 0.35,
    beamRangeM: 28,
  },
  {
    id: 'turret.n5.2',
    position: [46, 5, 11.5],
    yaw: -Math.PI * 0.25, // SE into the zone-2 approach
    sweepHalfArcRad: Math.PI / 4,
    pitchDownRad: 0.35,
    beamRangeM: 28,
  },
  {
    id: 'turret.n5.3',
    position: [110, 5, 11.5],
    yaw: Math.PI * 0.75, // SW covering the station approach
    sweepHalfArcRad: Math.PI / 4,
    pitchDownRad: 0.35,
    beamRangeM: 28,
  },
];

/**
 * PUZ-05-B manifest block (E13 part 5): the FIRST TWO mounts are the puzzle
 * turrets (their motors are absorbable media emitters — SPEC 07 §3); the
 * third stays an ambient threat covering the station approach. The puzzle
 * latches when BOTH motors are absorbed (the turret entity writes
 * `turret.frozen.<id>` per RF-063; PUZ-05-B reads the pair). NO frequency
 * receiver drives it (the motor is an EMITTER — PUZ-04-C convention: the
 * validator fixture lists frequency-driven puzzles only).
 */
export const LEVEL_05_PUZZLE_B = {
  puzzleId: 'PUZ-05-B' as const,
  turretIds: ['turret.n5.1', 'turret.n5.2'],
};

// ---------------------------------------------------------------------------
// PUZ-05-C (E13 part 6, SPEC 09 §N5): the AERIAL TRAM — a ride carrier (the
// N1 funicular convention) crossing the avenue at height as the ALTERNATIVE
// shadow-free route. Geometry:
//
//   WEST DOCK (x 12..20, deck top 4.1 — 12 autostep stairs rise from the
//   street) ——— 102 m of rail at z 0 ——— STATION (PROP-N5-04 at x 118, deck
//   top 4.1, deck spans x 112..124).
//
// The tram DECK (6 × 3 m, top 4.1) parks FLUSH with both platforms (0 m step
// at embark AND disembark — the E11 edge convention). The puzzle is the SYNC
// (RF-016): an accepted MEDIA injection at the dock receiver `rx.n5.tranvia`
// latches PUZ-05-C and the cycle runs synchronized (60 %) from then on — the
// slow ride + long dwell make stepping off the cabin REAR onto the station
// platform stable and readable. Arriving on the platform by tram ALSO
// latches (`tv.n5.desembarco` trigger — the PUZ-03-C traversal convention:
// the ride itself is honored). RF-087: both latches persist.
// ---------------------------------------------------------------------------

export const LEVEL_05_TRAM = {
  /** Save-registry puzzle id (RF-087 persistence). */
  puzzleId: 'PUZ-05-C' as const,
  /** Carrier id (telemetry + validator fixture). */
  carrierId: 'carrier.n5.tranvia',
  /** MEDIA emitter beside the boarding dock (fresh sample one absorb away). */
  emitterId: 'em.n5.tranvia',
  /** Receiver whose effect synchronizes (slows) the cycle — RF-016. */
  receiverId: 'rx.n5.tranvia',
  /** Cycle factor while the sync effect is active. */
  slowSpeedScale: 0.6,
  /** Tram deck extents [w, h, d] — top flush with both platform tops (4.1). */
  size: [6, 0.3, 3] as Vec3,
  /** Deck CENTER at extreme A: parked INSIDE the west dock (x 13..19). */
  origin: [16, 3.95, 0] as Vec3,
  /** Deck CENTER at extreme B: parked INSIDE the station deck (x 115..121). */
  target: [118, 3.95, 0] as Vec3,
  /** Cruise: the full 102 m crossing reads as a city flyover (~20 s). */
  cruiseSpeed: 5,
  accel: 1.5,
  /** Boarding/disembark window at each extreme (s). */
  dwellS: 4,
  /** Starts docked at the west boarding dock. */
  initialDirection: 1 as const,
} as const;

/** Disembark trigger: standing on the station deck after a tram ride. */
export const LEVEL_05_TRAM_ARRIVAL = {
  id: 'tv.n5.desembarco',
  /** Station deck surface (top 4.1), centered on the parked cabin. */
  position: [118, 4.4, 0] as Vec3,
  size: [8, 1.2, 4] as Vec3,
} as const;

/** West dock deck (top 4.1) + the 12 autostep stairs rising from the street. */
export const LEVEL_05_TRAM_FLOORS: LevelFloorSlab[] = [
  { position: [16, 3.6, 0], size: [8, 1, 5] }, // top 4.1, x 12..20
  ...Array.from({ length: 12 }, (_, i): LevelFloorSlab => {
    const top = 4.1 - (i + 1) * (4 / 12); // 0.333 m rises (< autostep 0.35)
    return {
      position: [12 - (i + 1) * 0.45, (top - 0.5) / 2, 0],
      size: [0.9, top + 0.5, 3],
    };
  }),
];

// ---------------------------------------------------------------------------
// Nodes/mechanisms — PUZ-05-A (E13 part 4): the three media governance
// receivers. These are mounted THROUGH ShadowCaster's `frequency` binding
// (one FrequencyNode per reflector, same id) — `Level05` must not render
// this array again. PUZ-05-B/C receivers join here when those puzzles mount.
// ---------------------------------------------------------------------------

export const LEVEL_05_NODES: FrequencyNodeProps[] = [
  ...Object.values(LEVEL_05_REFLECTOR_FREQUENCIES).map(
    (binding): FrequencyNodeProps => ({
      id: binding.receiverId,
      kind: 'receiver',
      bands: [binding.band],
      effects: { [binding.band]: { speedScale: 1 } },
      position: binding.receiverPosition,
    }),
  ),
  // PUZ-05-C (E13 part 6): the tram governance pair, mounted ON the west
  // boarding dock (deck top 4.1) by Puzzle05C — mirrored here for the
  // validator (§12.1) only. MEDIA 45 Hz: fresh sample one absorb away.
  {
    id: LEVEL_05_TRAM.emitterId,
    kind: 'emitter',
    bands: ['media'],
    hz: 45,
    position: [16, 5.2, 2.1],
    housing: 'turbine',
    housingRotationY: Math.PI / 2,
  },
  {
    id: LEVEL_05_TRAM.receiverId,
    kind: 'receiver',
    bands: ['media'],
    effects: { media: { speedScale: 1 } },
    position: [16, 5.2, -2.1],
    housing: 'coil',
    housingRotationY: Math.PI / 2,
  },
];

/** Validator §12.3 mechanism map for the PUZ-05-A receivers. */
export const LEVEL_05_MECHANISMS: Record<string, string> = Object.fromEntries([
  ...LEVEL_05_PUZZLE_A.receiverIds.map((id) => [id, 'reflector-rotor']),
  // PUZ-05-C: the tram receiver drives the carrier cycle (RF-016).
  [LEVEL_05_TRAM.receiverId, 'tram-cycle'],
] as const);

/** PUZ-05-C manifest block: receiver-driven cycle sync (validator §12.1). */
export const LEVEL_05_PUZZLE_C = {
  puzzleId: LEVEL_05_TRAM.puzzleId,
  receiverIds: [LEVEL_05_TRAM.receiverId],
};

// ---------------------------------------------------------------------------
// Calibration Stations (SPEC 05 §2): st-n5-01 boca de calle (spawn) and
// st-n5-02 before the communications station (SPEC 09 §N5 station list).
// ---------------------------------------------------------------------------

export const LEVEL_05_STATIONS: Array<{ id: string; levelId: string; position: Vec3 }> = [
  { id: 'st-n5-01', levelId: LEVEL_05.id, position: [6, 0.1, 4] },
  { id: 'st-n5-02', levelId: LEVEL_05.id, position: [76, 0.1, -4] },
];

// ---------------------------------------------------------------------------
// Válvula #5 (E13 part 6, SPEC 09 §N5 "Salida: Válvula #5"): the campaign
// Balance Valve console at the avenue's east end, in front of the
// communications station. PUZ-05-C's tram latch arms it across sessions
// (same convention as N3/N4); the HUD's Balance overlay (RF-104) opens on
// interaction and records decision 5 of 8 (slot 4, 0-based).
// ---------------------------------------------------------------------------

export const LEVEL_05_BALANCE_VALVE = {
  id: 'balance-valve.n5',
  levelId: LEVEL_05.id,
  /** 0-based slot: decision 5 of 8 (`balanceStore.decisions[4]`). */
  decisionIndex: 4,
  /** Console at the station front, facing the arriving player (west). */
  position: [114, 0.1, 0] as Vec3,
  rotationY: -Math.PI / 2,
  /** The tram-ride finale latch arms the valve across sessions. */
  armOnPuzzle: 'PUZ-05-C',
} as const;

// ---------------------------------------------------------------------------
// Kill volume — global fall catcher only (RF-139 §12.5); the avenue is flat.
// ---------------------------------------------------------------------------

export const LEVEL_05_KILL_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  { id: 'kv.n5.global', position: [60, -12, 0], size: [140, 4, 32] },
];

// ---------------------------------------------------------------------------
// Decoration (RF-123): sodium lamp posts down both sidewalks + light shafts
// over the kiosks (the shadow structures read even before the reflectors).
// ---------------------------------------------------------------------------

export const LEVEL_05_DECORATION: DecorRun[] = [
  ...[14, 34, 54, 74, 94, 114].flatMap((x): DecorRun[] => [
    { preset: 'lamp-post', origin: [x, 0.1, -7.5], count: 1 },
    { preset: 'lamp-head', origin: [x, 1.7, -7.5], count: 1 },
    { preset: 'lamp-post', origin: [x + 8, 0.1, 7.5], count: 1 },
    { preset: 'lamp-head', origin: [x + 8, 1.7, 7.5], count: 1 },
  ]),
  { preset: 'light-shaft', origin: [25, 2.4, -3], count: 1 },
  { preset: 'light-shaft', origin: [60, 2.4, 3], count: 1 },
  { preset: 'light-shaft', origin: [95, 2.4, -3], count: 1 },
];

// ---------------------------------------------------------------------------
// Diegetic signs (RF-109 catalog keys).
// ---------------------------------------------------------------------------

export const LEVEL_05_SIGNS: LevelSignPlacement[] = [
  { text: 'level-05.sign.cota', position: [1.8, 1.8, 6], rotationY: -Math.PI / 2 },
  { text: 'level-05.sign.avenida', position: [10, 1.8, -8.9], rotationY: Math.PI / 2 },
  { text: 'level-05.sign.sombras', position: [45, 1.8, 8.9], rotationY: -Math.PI / 2 },
  { text: 'level-05.sign.estacion', position: [116, 1.8, -8.9], rotationY: Math.PI / 2 },
];

// ---------------------------------------------------------------------------
// Dev landmarks — `__tpLandmark` ordered walk IS the documented traversal.
// ---------------------------------------------------------------------------

export const LEVEL_05_LANDMARKS: readonly LevelLandmark[] = [
  { name: 'spawn', position: [4, 4], hint: 'boca de calle — st-n5-01 + cota plate' },
  { name: 'zone-1-pocket', position: [25, -6.5], hint: 'ZONA 1 kiosk shadow pocket (reflector R1 parked aiming south across)' },
  { name: 'zone-2-pocket', position: [60, 6.5], hint: 'ZONA 2 kiosk pocket (reflector R2 south side, aiming north)' },
  { name: 'zone-3-pocket', position: [95, -6.5], hint: 'ZONA 3 kiosk pocket (reflector R3 north side)' },
  { name: 'station', position: [118, 0], hint: 'communications station front — st-n5-02 at x 76; reserved Válvula #5 + PUZ-05-C tram' },
];

// ---------------------------------------------------------------------------
// Narrative (issue #125, SPEC 10 §3 row N5): the mandatory N5 beat — La Junta
// de Cristal deploys the reflectors and Vance declares «protege la belleza»
// (the surveillance becomes explicit; channel `vance-screen`, whose prop the
// kit mounts on the zone-1 façade). The beat fires on a zone trigger at the
// ZONA 1 mouth (spawn far OUTSIDE the volume). UNIQUE + latched like every
// beat; lines are catalog keys only (RF-109) — the Spanish content lives in
// `core/i18n/es-AR.ts` (`story.n5.vance.*`).
// ---------------------------------------------------------------------------

/** Junta/reflectors zone trigger: box across the avenue at the zone-1 mouth. */
export const LEVEL_05_TRIGGER_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  // x 16..20, z −9..9: spans the full avenue width on the spawn → zone-1
  // walk line; the spawn (x 4) stays far outside the box.
  { id: 'zone.n5.junta', position: [18, 1.2, 0], size: [4, 3, 18] },
];

/** N5 story beats (SPEC 10 §3 — la vigilancia se vuelve explícita). */
export const LEVEL_05_STORY_BEATS: StoryBeat[] = [
  {
    id: 'beat.n5.junta-reflectores',
    levelId: LEVEL_05.id,
    channel: 'vance-screen',
    trigger: { kind: 'zone', volumeId: 'zone.n5.junta' },
    lines: ['story.n5.vance.belleza.1', 'story.n5.vance.belleza.2'],
    unique: true,
  },
];
