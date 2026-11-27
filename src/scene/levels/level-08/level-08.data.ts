import { LEVEL_08 } from '@/core/config/levels.config';
import type { TurretDef, Vec3 } from '@/core/config';
import { useSaveStore } from '@/core/store';
import type { StoryBeat } from '@/core/systems/story';
import type { KitPiecePlacement, LevelFloorSlab, LevelLandmark, LevelSignPlacement } from '../levelFramework';

/**
 * LEVEL-08 DATA — "La Arena del Corazón" (cota +350 m, SPEC 08 §1). E16 part 1
 * (issue #17): GRAYBOX ONLY (cylinders + slabs per the plan's prototyping
 * rule) around the composed boss asset — the MOLOCH core hangs over the
 * central platform and the 4 ring-walkways rotate around it (visual-only
 * rotation for now; the KinematicCarrier angular carry + hazards land in
 * parts 2–5).
 *
 * E17 part 1 (issue #18) — ACCESS SCENE lead-in: the level boots at the
 * Plaza de la Convergencia UNDER the arena (same scene, no seam): the
 * composed `landmark.obelisco` portal + the ceremonial elevator (a vertical
 * KinematicCarrier carrying the player +70 m through the cloud-sea fog with
 * the camera handed to the `obelisco-ride` follow mode, `landmark.babel-dome`
 * looming above). The ride ends flush at the arena entry platform and hands
 * back the camera behind a fade — no visible seam.
 *
 * ===========================================================================
 * LEVEL PLAN (Y in scene units; arena top = 0.1, plaza floor = -40):
 *
 *  z 46..66  PLAZA slab (top -40) — plaza under the obelisk base
 *  z 50..62  OBELISK (landmark.obelisco at [0,-48,56]; portal faces -Z,
 *            the side the elevator rises along)
 *  z 38..42  ELEVATOR deck (4x4 carrier) — plaza stop -40 / arena stop 0.1
 *  z 30..38  ENTRY PLATFORM (box slab) — st-n8-01 + cota plate
 *  z 6..30   radial BRIDGE slab over the ring gaps (graybox stand-in for
 *            the phase-opened radial bridges)
 *  R 6.2     CENTRAL PLATFORM cylinder under the core — st-n8-02 (F3 node)
 *  R 0..50   BABEL DOME platform ring (landmark.babel-dome subtree at
 *            [0,-1.9,0]; its top sits flush at 0.1 under the arena solids)
 *  R 9..30   the 4 rotating ring-walkways (BossMoloch entity)
 *  below     ANNULAR fall catcher (kill volume box under the arena proper;
 *            SPEC 08 §6.4 — shrunk to clear the elevator shaft column)
 * ===========================================================================
 */

export { LEVEL_08 };

// ---------------------------------------------------------------------------
// ACCESS RIDE gating (consumed by AccessScene + Level08).
// ---------------------------------------------------------------------------

/** Save-level latch id (storyBeatsFired): the ride plays once per save. */
export const ACCESS_RIDE_LATCH = 'level-08.access-ride';
/** Boarding trigger on the plaza deck — (re)arms the ride after a respawn. */
export const ACCESS_BOARD_TRIGGER_ID = 'n8.access-board';

/** True when the boss-phase dev jump boots straight into the fight. */
function devBossPhaseJump(): boolean {
  return (
    import.meta.env.DEV &&
    new URLSearchParams(window.location.search).has('bossPhase')
  );
}

/** Whether this mount skips the ride (save already rode it, or dev jump). */
export function accessRideSkipped(): boolean {
  return (
    useSaveStore.getState().storyBeatsFired.includes(ACCESS_RIDE_LATCH) ||
    devBossPhaseJump()
  );
}

/** Ride spawn: standing on the parked elevator deck at the plaza stop.
    Player `position` is the CAPSULE CENTER (SPAWN_CONFIG convention:
    ground + capsuleHeight / 2 + 0.1) — deck top -40 → center -39. A
    center AT deck top sinks the capsule into the slab and the character
    controller's shape-cast blocks the upward carry (the deck departs
    without the rider). Facing +Z toward the obelisk portal. */
export const SPAWN_PLAZA: Vec3 = [0, -39, 40];
export const SPAWN_PLAZA_YAW = Math.PI;
/** Post-ride spawn: the arena entry platform (campaign respawn semantics). */
export const SPAWN: Vec3 = [0, 0.1, 34];
export const SPAWN_YAW = 0;

// ---------------------------------------------------------------------------
// ACCESS SCENE geometry — plaza slab + elevator constants (consumed by
// `AccessScene` in this folder).
// ---------------------------------------------------------------------------

export const ACCESS_PLAZA = {
  /** Plaza slab (top at -40) under the obelisk base. The scene compresses
      the fiction's 350 m into a 40 m rise — the cloud-sea fog hides the
      scale cheat and keeps the ride at a ceremonial length. */
  position: [0, -40.5, 56] as Vec3,
  size: [28, 1, 20] as Vec3,
  /** Obelisk placement: base center at plaza level (model is 70 m tall;
      its crown pokes above the arena edge at z 56, outside the dome r50). */
  obeliscoPosition: [0, -48, 56] as Vec3,
  /** Obelisk base solid proxy (12x12x8 model base). */
  obeliscoBaseHalfExtents: [6, 4, 6] as const,
} as const;

/** Ceremonial elevator (vertical KinematicCarrier, one-way ride up).
    Speed is deliberately LOW: the character controller's shape-cast clips
    upward carry once the deck's per-frame step exceeds the capsule radius
    (delta is clamped at 0.1 s, so 3.5 m/s = 0.35 m worst-case — exactly the
    capsule radius), which let the deck depart without a rider at low FPS. */
export const ACCESS_ELEVATOR = {
  id: 'n8.access-elevator',
  /** Deck CENTER at the plaza stop (deck top -40 = plaza floor). */
  origin: [0, -40.25, 40] as Vec3,
  /** Deck CENTER at the arena stop (deck top 0.1 = entry floor top). */
  target: [0, -0.15, 40] as Vec3,
  size: [4, 0.5, 4] as Vec3,
  cruiseSpeed: 3.5,
  accel: 2,
  dwellS: 1.5,
} as const;

// ---------------------------------------------------------------------------
// FLOORS — entry platform + radial bridge (LevelFloors box slabs). The
// central platform is a cylinder → see `Arena08` (graybox, plan's rule).
// ---------------------------------------------------------------------------

export const LEVEL_08_FLOORS: LevelFloorSlab[] = [
  { position: [0, -0.4, 34], size: [8, 1, 8] }, // entry platform, z 30..38
  // ALWAYS-open bridge stub: entry platform → ring D's outer edge (the F1
  // walkway). The gaps ring D → central are crossed by the PHASE-opened
  // bridges (see BossPhaseBridges in entities/MolochPhase1 — they appear
  // when the 4 regulators are braked, SPEC 08 §2 apertura).
  { position: [0, -0.15, 29.5], size: [3, 0.5, 5] }, // z 27..32 (top 0.1)
  // E17 part 1 — access plaza (top -40): the elevator departs from here.
  { position: ACCESS_PLAZA.position, size: ACCESS_PLAZA.size },
];

// ---------------------------------------------------------------------------
// Graybox arena geometry (cylinders per the plan): central platform +
// perimeter drum with the south entry gap. Consumed by `Arena08`.
// ---------------------------------------------------------------------------

export const LEVEL_08_CENTRAL = {
  /** Central platform cylinder (top at 0.1, meets ring-a's inner edge). */
  radius: 6.2,
  halfHeight: 0.5,
  centerY: -0.4,
} as const;

export const LEVEL_08_PERIMETER = {
  /** Perimeter drum radius + post size; posts are graybox cylinders. */
  radius: 36,
  postRadius: 1.2,
  postHalfHeight: 7,
  /** South entry gap: posts within ±12 deg of due-south are skipped. */
  gapCenterDeg: 180,
  gapHalfDeg: 12,
  count: 32,
} as const;

// ---------------------------------------------------------------------------
// Calibration Stations (SPEC 05 §2): st-n8-01 entry · st-n8-02 central
// platform (the F3 "Estación central" node mounts here in Part 5).
// ---------------------------------------------------------------------------

export const LEVEL_08_STATIONS: Array<{ id: string; levelId: string; position: Vec3 }> = [
  { id: 'st-n8-01', levelId: LEVEL_08.id, position: [3, 0.1, 34] },
  { id: 'st-n8-02', levelId: LEVEL_08.id, position: [2.5, 0.1, 2] },
];

// ---------------------------------------------------------------------------
// Válvula #8 (issue #112 — GDD §5.4: the Main Distribution Valve is operated
// "8 veces en total"): the FINAL Balance Valve stands on the arena entry
// platform, next to st-n8-01 and BEFORE the arena gate — reachable on both
// entry paths (elevator ride and the skip path). It arms on mount (it is
// not a level-end valve: it gates the fight itself) and records decision 8
// of 8 (slot 7, 0-based). Its confirmation opens `LEVEL_08_ARENA_GATE` and
// engages the boss (`beginFight`), so no run can reach Armonía Cero with 7
// decisions.
// ---------------------------------------------------------------------------

export const LEVEL_08_BALANCE_VALVE = {
  id: 'balance-valve.n8',
  levelId: LEVEL_08.id,
  /** 0-based slot: decision 8 of 8 (`balanceStore.decisions[7]`). */
  decisionIndex: 7,
  /** West side of the entry platform (st-n8-01 sits east), facing the
      elevator arrival (+Z — the console front is −Z after export). */
  position: [-2.4, 0.1, 34] as Vec3,
  rotationY: Math.PI,
  /** Always-on valve: it gates the fight, not a level exit. */
  armedOnMount: true,
} as const;

/** Arena gate on the radial bridge (issue #112): a closed bar blocks the
    bridge (z 27..32, see `LEVEL_08_FLOORS`) until decision 8 is confirmed;
    `ArenaGate08` mounts the collider + visible bar and opens on
    `balance:decision-confirmed` with `index === 8`. */
export const LEVEL_08_ARENA_GATE = {
  id: 'n8.arena-gate',
  /** Bar CENTER: across the bridge at its entry-side end (z ≈ 30), top at
      2 m — above the capsule, so the closed bar blocks the walk-through. */
  position: [0, 1.0, 30] as Vec3,
  /** Spans the 3 m bridge plus margin; 2 m tall; 0.5 m thick. */
  size: [3.4, 2.0, 0.5] as Vec3,
} as const;

// ---------------------------------------------------------------------------
// ACCESS TURRETS (issue #130 — SPEC 07 §3/§5: "2 en N8 (acceso a la
// cúpula)", table §5 N8 "Torretas: 2"). Two live `SearchlightTurret` mounts
// on graybox pedestals flanking the plaza approach: their sweeping beams
// guard the walk between the elevator deck (z 40) and the obelisk portal
// (z 56) — the only stretch of the access scene the player walks (both
// spawn paths stand on the deck). The absorbable motors (media ~48 Hz) make
// them both hazard and media source, per the N8 "sigilo + Enjambre" SPEC 09
// matrix row. La Balanza does NOT trim these: the N8 decision (Válvula #8)
// happens at the arena entry, AFTER the access — the base count of 2 always
// mounts (the §5 table counts are "el máximo que el nivel define").
// ---------------------------------------------------------------------------

export const LEVEL_08_TURRET_MOUNTS: TurretDef[] = [
  // West pedestal: faces the deck approach (-Z, yaw π) angled slightly
  // inward (toward the plaza center); ±60° sweep + 0.35 rad downtilt
  // covers the plaza lane within a 26 m beam.
  {
    id: 'turret.n8.1',
    position: [-9, -38.5, 48],
    yaw: Math.PI - 0.15,
    sweepHalfArcRad: Math.PI / 3,
    pitchDownRad: 0.35,
    beamRangeM: 26,
  },
  // East pedestal: mirrored mount (slightly inward toward the center).
  {
    id: 'turret.n8.2',
    position: [9, -38.5, 48],
    yaw: Math.PI + 0.15,
    sweepHalfArcRad: Math.PI / 3,
    pitchDownRad: 0.35,
    beamRangeM: 26,
  },
];

// ---------------------------------------------------------------------------
// Kill volumes — the annular fall catcher (SPEC 08 §6.4): one box under the
// WHOLE arena (the ring gaps are the fall path; respawn at st-n8-01).
// ---------------------------------------------------------------------------

export const LEVEL_08_KILL_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  // E17 part 1: shrunk from 90x90 to 72x72 so the elevator shaft column
  // (deck at z 38..42) rises BESIDE the catcher, never through it — the
  // arena solids still sit entirely inside x/z ±36.
  { id: 'kv.n8.cloud-sea', position: [0, -10, 0], size: [72, 4, 72] },
  // E17 part 1 — access-scene catcher: falls off the plaza / shaft column
  // respawn at the access baseline. Sits BELOW the plaza floor (-40) so the
  // elevator column (never below -40.25) passes beside it, not through it.
  // Issue #116 (RF-139 §12.5): widened from z 50±20 to z 29±39 — the old
  // range (z 30..70) left the bridge stub (z 27..32) and the central
  // platform outside every single-spanning kill volume; the widened catcher
  // (z −10..68, x ±40) now spans ALL slab footprints while its top (-43)
  // stays below the deck's lowest point (-40.25).
  { id: 'kv.n8.access', position: [0, -45, 29], size: [80, 4, 78] },
];

// ---------------------------------------------------------------------------
// Diegetic signs (RF-109 catalog keys).
// ---------------------------------------------------------------------------

export const LEVEL_08_SIGNS: LevelSignPlacement[] = [
  { text: 'level-08.sign.cota', position: [-3.8, 1.8, 33], rotationY: Math.PI / 2 },
  { text: 'level-08.sign.anillos', position: [-1.9, 1.2, 29.6], rotationY: 0 },
  { text: 'level-08.sign.vigias', position: [3.8, 1.8, 33], rotationY: -Math.PI / 2 },
  // E17 part 1 — plaza plate beside the elevator (facing -Z, to the rider).
  { text: 'level-08.sign.plaza', position: [-2.6, -38.6, 42.4], rotationY: Math.PI },
  // Issue #112 — plate over the final Balance Valve (facing the elevator).
  { text: 'level-08.sign.valvula', position: [-2.4, 2.4, 34], rotationY: Math.PI },
];

// ---------------------------------------------------------------------------
// E17 part 2 — narrative (SPEC 10 §3 N8 row, RF-094): Vance/Clara closure
// beats on the E09b machinery (storyStore conductor + engine + subtitles).
//
// Four beats fire at the scripted moments, each UNIQUE (latched into
// `SaveData.storyBeatsFired` at start — once per run, never replayed on
// death/respawn/reload):
//   1. post-F1  — Vance's last offering (boss phase 2 entered, bus
//                 `boss:phase-changed:phase-2`), Vance screen.
//   2. post-F2  — Clara's Guild go-ahead (phase 3 entered,
//                 `boss:phase-changed:phase-3`), voice tube.
//   3. pre-F3   — Clara guides to the central node (zone on the central
//                 platform — reachable only once the phase bridges open).
//   4. post-Armonía Cero — Vance closes his arc (`boss:defeated`), screen.
// Lines are catalog keys ONLY (RF-109); the Spanish values live in
// `core/i18n/es-AR.ts` — final copy since issue #126 (a guard test fails
// if a `[PLACEHOLDER]` marker is reintroduced).
// ---------------------------------------------------------------------------

/** Diegetic channel props (registered `prop.*` assets — no new assets). */
export const LEVEL_08_KIT: KitPiecePlacement[] = [
  // Vance screen mounted on the north-east perimeter drum post (r 36),
  // angled to face the arena center — visible across the whole fight.
  { asset: 'prop.vance-screen', position: [20, 2.6, -30], rotationY: 2.55 },
  // Clara voice tube on the entry platform's south-east corner post,
  // facing +z toward the arriving elevator. The bracket sits on a simple
  // graybox post rendered in `Level08` (no new assets).
  { asset: 'prop.voice-tube', position: [3.4, 1.15, 36.85], rotationY: Math.PI },
];

/** Clara's pre-F3 zone: box over the central platform (top 0.1). Only
    reachable after the phase bridges open (F1 done), so it never fires
    before its scripted window; the spawn (z 34) is far outside. */
export const LEVEL_08_TRIGGER_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  { id: 'zone.n8.node', position: [0, 1.4, 2], size: [10, 3, 10] },
];

/** N8 closure beats (SPEC 10 §3 — cierre de arcos). */
export const LEVEL_08_STORY_BEATS: StoryBeat[] = [
  {
    id: 'beat.n8.vance-ofrecimiento',
    levelId: LEVEL_08.id,
    channel: 'vance-screen',
    trigger: { kind: 'event', eventId: 'boss:phase-changed:phase-2' },
    lines: ['story.n8.vance.ofrecimiento.1', 'story.n8.vance.ofrecimiento.2'],
    unique: true,
  },
  {
    id: 'beat.n8.clara-vistobueno',
    levelId: LEVEL_08.id,
    channel: 'clara-tube',
    trigger: { kind: 'event', eventId: 'boss:phase-changed:phase-3' },
    lines: ['story.n8.clara.vistobueno.1', 'story.n8.clara.vistobueno.2'],
    unique: true,
  },
  {
    id: 'beat.n8.clara-nodo',
    levelId: LEVEL_08.id,
    channel: 'clara-tube',
    trigger: { kind: 'zone', volumeId: 'zone.n8.node' },
    lines: ['story.n8.clara.nodo.1', 'story.n8.clara.nodo.2'],
    unique: true,
  },
  {
    id: 'beat.n8.vance-cierre',
    levelId: LEVEL_08.id,
    channel: 'vance-screen',
    trigger: { kind: 'event', eventId: 'boss:defeated' },
    lines: ['story.n8.vance.cierre.1', 'story.n8.vance.cierre.2'],
    unique: true,
  },
];

// ---------------------------------------------------------------------------
// Dev landmarks — `__tpLandmark` ordered walk IS the documented traversal.
// ---------------------------------------------------------------------------

export const LEVEL_08_LANDMARKS: readonly LevelLandmark[] = [
  { name: 'plaza', position: [0, 56], hint: 'access plaza — obelisk portal + elevator (E17 part 1 ride)' },
  { name: 'spawn', position: [0, 34], hint: 'entry platform — st-n8-01 + cota plate' },
  { name: 'bridge', position: [0, 18], hint: 'radial graybox bridge over the ring gaps (phase bridges land in parts 2–5)' },
  { name: 'rings', position: [16, 0], hint: 'ring-b walkway — rotating visuals only; carrier carry lands Part 3' },
  { name: 'core', position: [0, 2], hint: 'central platform — st-n8-02 (F3 node) under the suspended core' },
];
