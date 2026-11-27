import type {
  DetectionOccluderDef,
  LightFocusParams,
  TurretDef,
  Vec3,
  WatcherRouteDef,
} from '@/core/config';
import { LEVEL_06 } from '@/core/config/levels.config';
import type { FrequencyNodeProps } from '@/entities';
import type { StoryBeat } from '@/core/systems/story';
import type { DecorRun } from '../decorationInstances';
import type { KitPiecePlacement, LevelFloorSlab, LevelLandmark, LevelSignPlacement } from '../levelFramework';

/**
 * LEVEL-06 DATA — "El Teatro Colón Mecánico" (cota +95 m, SPEC 09 §N6). E14
 * part 5 (issue #15): the FULL LEVEL composition around the parts 1–4
 * mechanics — resonance chain (PUZ-06-A), mobile boxes + rotating stage
 * (PUZ-06-B), dual-band double gate (PUZ-06-C) — plus the gentle garrison
 * (Vigía ×2 + Torreta ×1), the calibration stations and Válvula #6.
 *
 * ===========================================================================
 * AUDITORIUM PLAN (x −30.5..32, z −14..14 — exit alcove west, boxes east):
 *
 *   z −14 ─────────── north wall ───────────────────────────────────────
 *   RESONADORES      baja (−12,−8) · media (−2,−12) · alta (8,−8)
 *   z −5..−1         west wall DOORWAY (PUZ-06-C dual gate) → alcove
 *                    x −30.5..−25.5: PUENTE AÉREO + Válvula #6 (x −29)
 *   z 4.6            stage boarding steps
 *   z 8              ROTATING STAGE (center x 0) — st-n6-02 beside it
 *   x 18..30         PALCOS MÓVILES lane (3 boxes, desynced) + turret north
 *   z +14 ─────────── south wall ───────────────────────────────────────
 *
 *   spawn (−22,10)   st-n6-01 (−20,12, hall)          st-n6-02 (3,10)
 * ===========================================================================
 *
 * INTENDED RUN: st-n6-01 → solve the CHAIN (PUZ-06-A: inject baja → media →
 * alta inside the 20 s echo window; conduits light the order in Vision and
 * the tones carry it by ear, RF-110) → the STAGE spins (chained to the door
 * latch, the documented part-3 choice) → ride/park the BOXES (PUZ-06-B:
 * each box parks under a media injection; a mid-box hop onto the spinning
 * stage latches the trigger) → cross to the west receivers and open the
 * DUAL GATE (PUZ-06-C: media + alta into two receivers in one shared
 * window, slot switching) → the door rises → the alcove's Válvula #6 arms
 * on the PUZ-06-C latch → decision 6 → `level:completed` (end of the demo
 * manifest; N7 Barolo-Rotwang is pending).
 *
 * GARRISON PACING (SPEC 07 §5/§9 N6: Vigía ×2 + Torreta ×1): the patrol
 * lanes run BETWEEN the puzzle areas — never on a receiver pedestal or a
 * boarding step — and the two fixed surveillance foci cover the lanes, not
 * the puzzles. Enemies are PACING, not the challenge (issue #15 part 5):
 * a detected player simply breaks the attempt, the checkpoints sit one
 * station apart (≤ 60 s back, SPEC 09 rule).
 */

export { LEVEL_06 };
export const SPAWN: Vec3 = [-22, 0.1, 10];

// ---------------------------------------------------------------------------
// FLOORS — one auditorium slab (top 0.1, no step rises on the critical path)
// + the west exit alcove slab behind the dual gate.
// ---------------------------------------------------------------------------

export const LEVEL_06_FLOORS: LevelFloorSlab[] = [
  { position: [3, -0.4, 0], size: [58, 1, 28] }, // x −26..32, z −14..14
  { position: [-28, -0.4, -3], size: [5, 1, 6] }, // alcove x −30.5..−25.5, z −6..0
];

/**
 * PERIMETER — the auditorium walls (one fixed RigidBody in `Auditorium`).
 * Half-extent boxes, world centers. The west wall splits around the dual
 * gate doorway (z −4.4..−1.6); the alcove adds its own cap + side walls.
 */
export const LEVEL_06_WALLS: Array<{ position: Vec3; size: Vec3 }> = [
  { position: [3, 8, -14.5], size: [58, 16, 1] }, // north
  { position: [3, 8, 14.5], size: [58, 16, 1] }, // south
  { position: [32.5, 8, 0], size: [1, 16, 28] }, // east cap
  // West wall with the doorway gap (z −4.4..−1.6).
  { position: [-25.5, 8, -9.45], size: [1, 16, 10.1] }, // z −14.5..−4.4
  { position: [-25.5, 8, 7.95], size: [1, 16, 13.1] }, // z 1.4..14.5
  { position: [-25.5, 5.4, -3], size: [1, 5.2, 2.8] }, // lintel above the door
  // Alcove shell.
  { position: [-30.5, 8, -3], size: [1, 16, 6] }, // west cap (the air bridge door)
  { position: [-28, 8, -6.5], size: [5, 16, 1] }, // alcove north side
  { position: [-28, 8, 0.5], size: [5, 16, 1] }, // alcove south side
];

// ---------------------------------------------------------------------------
// KIT — sparse cívico dressing: an Art Déco colonnade ringing the hall
// (batched, few bodies) + monumental lamps at the zone corners, plus the
// HITO-07/01 landmark shells rising beyond the perimeter (issue #131 —
// the auditorium interior stays graybox; the real coliseum is the shell).
// ---------------------------------------------------------------------------

const COLUMN_XS = [-22, -14, -6, 2, 10, 18, 26] as const;

export const LEVEL_06_KIT: KitPiecePlacement[] = [
  ...COLUMN_XS.flatMap((x): KitPiecePlacement[] => [
    { asset: 'kit.column-artdeco', position: [x, 0.1, -12.6] },
    { asset: 'kit.column-artdeco', position: [x, 0.1, 12.6] },
  ]),
  ...[
    [-22, -10],
    [26, -10],
    [-22, 10],
    [26, 10],
  ].map(([x, z]): KitPiecePlacement => ({ asset: 'kit.lamp-monumental', position: [x, 0.1, z] })),
  // Narrative channel prop (issue #125, SPEC 10 §2): Clara's voice tube by
  // the hall entry (spawn side) — the N6 beat's diegetic channel (origin =
  // wall-bracket base facing local +Y; rotated by −π/2 it reads +Z, south,
  // toward the entry walk line).
  { asset: 'prop.voice-tube', position: [-16, 0.1, 12], rotationY: -Math.PI / 2 },

  // ── HITO-07 shell (issue #131, RF-086): the REAL Teatro Colón Mecánico
  //    coliseum (Ø45 drum + gear crown + resonance drums) rising north
  //    beyond the auditorium's north wall — open-top hall, so the shell
  //    reads over it from anywhere on the floor. Front foyer (glTF -Z)
  //    turned SOUTH toward the level (rotationY π). Registry collider
  //    'none' — pure backdrop (NONE_ALLOWLIST + verifier exemption).
  { asset: 'landmark.teatro-colon', position: [3, 0, -85], rotationY: Math.PI },

  // ── HITO-01 background (issue #131, RF-086): the Coloso Kavanagh-Moloch
  //    anchoring the SOUTH-EAST skyline of the N6 backdrop composition.
  { asset: 'landmark.kavanagh-moloch', position: [80, 0, 95], rotationY: -Math.PI / 2 },
];

// ---------------------------------------------------------------------------
// PUZ-06-A — RESONANCE CHAIN (parts 1+2): resonator ids in required echo
// order + world points (the harp-oven housings stand on the north arc).
// ---------------------------------------------------------------------------

export const LEVEL_06_CHAIN = {
  puzzleId: 'PUZ-06-A' as const,
  order: ['res.n6.baja', 'res.n6.media', 'res.n6.alta'] as const,
  points: [
    [-12, 1.6, -8],
    [-2, 1.6, -12],
    [8, 1.6, -8],
  ] as Vec3[],
};

// ---------------------------------------------------------------------------
// PUZ-06-B — MOBILE BOXES (part 3): 3 desynced vertical cycles, each
// frequency-governed (RF-016: an injected media effect PARKS the box for
// boarding — park high to hop onto the stage ring, park low to ride). The
// stage-top trigger latches the puzzle (PUZ-03-C traversal convention: the
// ride itself is honored).
// ---------------------------------------------------------------------------

export const LEVEL_06_BOXES = [
  {
    id: 'carrier.n6.palco1',
    governance: 'rx.n6.palco1',
    origin: [18, 0.65, -4] as Vec3,
    target: [18, 4.65, -4] as Vec3,
    cruiseSpeed: 1.2,
    dwellS: 1.6,
    initialDirection: 1 as const,
  },
  {
    id: 'carrier.n6.palco2',
    governance: 'rx.n6.palco2',
    origin: [24, 0.65, 1] as Vec3,
    target: [24, 5.65, 1] as Vec3,
    cruiseSpeed: 1.0,
    dwellS: 2.4,
    initialDirection: -1 as const,
  },
  {
    id: 'carrier.n6.palco3',
    governance: 'rx.n6.palco3',
    origin: [30, 0.65, -4] as Vec3,
    target: [30, 6.65, -4] as Vec3,
    cruiseSpeed: 1.4,
    dwellS: 0.8,
    initialDirection: 1 as const,
  },
] as const;

export const LEVEL_06_STAGE = {
  center: [0, 0.4, 8] as Vec3,
  angularSpeed: 0.45,
  /** Chained to the acoustic door: active only once PUZ-06-A is solved. */
  gateOnPuzzle: 'PUZ-06-A' as const,
};

/** Stage-top latch (PUZ-06-B): standing on the spinning stage surface. */
export const LEVEL_06_STAGE_TRIGGER = {
  id: 'tv.n6.escenario',
  puzzleId: 'PUZ-06-B' as const,
  position: [0, 1.2, 8] as Vec3,
  size: [7, 1.4, 7] as Vec3,
};

// ---------------------------------------------------------------------------
// PUZ-06-C — DUAL-BAND DOUBLE GATE (part 4): two receivers (media + alta)
// sharing ONE acceptance window; the door blocks the west-wall doorway. The
// valve alcove behind it closes the level (SPEC 09 §N6 "Salida: Válvula #6").
// ---------------------------------------------------------------------------

export const LEVEL_06_GATE = {
  puzzleId: 'PUZ-06-C' as const,
  receivers: [
    { id: 'rx.n6.compuerta.media', band: 'media' as const, position: [-20, 1.2, -6] as Vec3 },
    { id: 'rx.n6.compuerta.alta', band: 'alta' as const, position: [-20, 1.2, 2] as Vec3 },
  ],
  /** Door slab center (blocks the doorway at z −3, half-depth 0.15 in x). */
  door: { position: [-25.2, 1.4, -3] as Vec3, openOffsetX: 2.6 },
  /** Band trim colors on the door (media teal / alta gold). */
  trims: { media: '#45C8D8', alta: '#e8a94f' },
};

// ---------------------------------------------------------------------------
// Nodes — validator mirror (§12.1): the box governance receivers (PUZ-06-B)
// and the dual-gate receiver pair (PUZ-06-C). The chain resonators are
// Resonator entities (not FrequencyNodes); the puzzle blocks below carry
// their ids for the validator fixture.
// ---------------------------------------------------------------------------

export const LEVEL_06_NODES: FrequencyNodeProps[] = [
  ...LEVEL_06_BOXES.map(
    (box): FrequencyNodeProps => ({
      id: box.governance,
      kind: 'receiver',
      bands: ['media'],
      effects: { media: { speedScale: 1 } },
      position: [box.origin[0], 1.2, box.origin[2] + 4],
    }),
  ),
  {
    id: LEVEL_06_GATE.receivers[0].id,
    kind: 'receiver',
    bands: ['media'],
    effects: { media: { speedScale: 1 } },
    position: LEVEL_06_GATE.receivers[0].position,
  },
  {
    id: LEVEL_06_GATE.receivers[1].id,
    kind: 'receiver',
    bands: ['alta'],
    effects: { alta: { speedScale: 1 } },
    position: LEVEL_06_GATE.receivers[1].position,
  },
];

/** Validator §12.3 mechanism map: receiver → driven mechanism. */
export const LEVEL_06_MECHANISMS: Record<string, string> = Object.fromEntries([
  ...LEVEL_06_BOXES.map((box) => [box.governance, 'box-cycle']),
  [LEVEL_06_GATE.receivers[0].id, 'dual-gate-window'],
  [LEVEL_06_GATE.receivers[1].id, 'dual-gate-window'],
] as const);

// ---------------------------------------------------------------------------
// GARRISON (SPEC 09 §N6: Vigía ×2, Torreta ×1) — pacing lanes between the
// puzzle areas. The two fixed surveillance foci cover the patrol lanes only:
// the resonator arc, the stage steps, the receiver pedestals and the alcove
// stay DARK (the chain puzzles keep the focus — issue #15 part 5).
// ---------------------------------------------------------------------------

export const LEVEL_06_WATCHER_ROUTES: WatcherRouteDef[] = [
  // alpha: west lane, between the chain arc and the stage — crosses the
  // gate-receiver approach (timing read for the west crossing).
  { id: 'watcher.n6.alpha', waypoints: [[-16, -4], [2, -4]], groundY: 0.1, patrolSpeedMps: 1.1 },
  // beta: east lane along the boxes' south flank — never on a boarding deck.
  { id: 'watcher.n6.beta', waypoints: [[12, 8], [28, 8]], groundY: 0.1, patrolSpeedMps: 1.2 },
];

/** Static zone foci (detection condition 3) over the two patrol lanes. */
export const LEVEL_06_FOCI: LightFocusParams[] = [
  {
    origin: [-8, 9, -4],
    direction: [0, -1, 0.02],
    angle: (120 * Math.PI) / 180,
    distance: 12,
    active: true,
  },
  {
    origin: [20, 9, 8],
    direction: [0, -1, 0],
    angle: (110 * Math.PI) / 180,
    distance: 12,
    active: true,
  },
];

/** Safe pockets: static occluders that block detection rays (real shadows). */
export const LEVEL_06_OCCLUDERS: DetectionOccluderDef[] = [
  { id: 'occluder.n6.foyer', position: [-8, 1.85, 1], size: [3, 3.5, 3] },
  { id: 'occluder.n6.palcos', position: [16, 1.85, 11], size: [3, 3.5, 3] },
];

/** The single Turret: north-wall bracket sweeping the box lane (ambient
    threat; its motor is an absorbable media emitter — SPEC 07 §3). */
export const LEVEL_06_TURRET: TurretDef = {
  id: 'turret.n6.1',
  position: [24, 5, -13.4],
  yaw: Math.PI * 0.25, // SE into the box lane
  sweepHalfArcRad: Math.PI / 5,
  pitchDownRad: 0.35,
  beamRangeM: 26,
};

// ---------------------------------------------------------------------------
// Calibration Stations (SPEC 05 §2): st-n6-01 hall (spawn side) ·
// st-n6-02 boca de escenario (stage boarding side).
// ---------------------------------------------------------------------------

export const LEVEL_06_STATIONS: Array<{ id: string; levelId: string; position: Vec3 }> = [
  { id: 'st-n6-01', levelId: LEVEL_06.id, position: [-20, 0.1, 12] },
  { id: 'st-n6-02', levelId: LEVEL_06.id, position: [3, 0.1, 10.5] },
];

// ---------------------------------------------------------------------------
// Válvula #6 (SPEC 09 §N6 "Salida: Válvula #6"): the campaign Balance Valve
// in the west alcove, BEHIND the PUZ-06-C dual gate. The gate latch arms it
// across sessions (same convention as N3/N4/N5); the HUD's Balance overlay
// (RF-104) opens on interaction and records decision 6 of 8 (slot 5,
// 0-based). Confirming emits `balance:decision-confirmed` (index 6), which
// `LevelExit06` translates into `level:completed` (N7 pending).
// ---------------------------------------------------------------------------

export const LEVEL_06_BALANCE_VALVE = {
  id: 'balance-valve.n6',
  levelId: LEVEL_06.id,
  /** 0-based slot: decision 6 of 8 (`balanceStore.decisions[5]`). */
  decisionIndex: 5,
  /** Console in the alcove, facing the arriving player (east). */
  position: [-29, 0.1, -3] as Vec3,
  rotationY: -Math.PI / 2,
  /** The dual-gate latch arms the valve across sessions. */
  armOnPuzzle: 'PUZ-06-C',
} as const;

// ---------------------------------------------------------------------------
// Kill volumes — global fall catcher only (RF-139 §12.5); the hall is flat.
// ---------------------------------------------------------------------------

export const LEVEL_06_KILL_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  { id: 'kv.n6.global', position: [3, -12, 0], size: [70, 4, 40] },
];

// ---------------------------------------------------------------------------
// Decoration (RF-123): sodium lamp posts around the perimeter + light shafts
// over the puzzle areas (the acoustic machinery reads even before Vision).
// ---------------------------------------------------------------------------

export const LEVEL_06_DECORATION: DecorRun[] = [
  ...[-16, 0, 16, 28].flatMap((x): DecorRun[] => [
    { preset: 'lamp-post', origin: [x, 0.1, -11], count: 1 },
    { preset: 'lamp-head', origin: [x, 1.7, -11], count: 1 },
    { preset: 'lamp-post', origin: [x + 6, 0.1, 11], count: 1 },
    { preset: 'lamp-head', origin: [x + 6, 1.7, 11], count: 1 },
  ]),
  { preset: 'light-shaft', origin: [-2, 2.4, -10], count: 1 },
  { preset: 'light-shaft', origin: [0, 2.4, 8], count: 1 },
  { preset: 'light-shaft', origin: [24, 2.4, 0], count: 1 },
];

// ---------------------------------------------------------------------------
// Diegetic signs (RF-109 catalog keys).
// ---------------------------------------------------------------------------

export const LEVEL_06_SIGNS: LevelSignPlacement[] = [
  { text: 'level-06.sign.cota', position: [-23.8, 1.8, 9], rotationY: Math.PI / 2 },
  { text: 'level-06.sign.cadena', position: [-10, 1.8, -11.4], rotationY: 0 },
  { text: 'level-06.sign.palcos', position: [18, 1.8, 5.6], rotationY: Math.PI },
  { text: 'level-06.sign.compuerta', position: [-24.4, 1.8, 0.5], rotationY: Math.PI / 2 },
  { text: 'level-06.sign.coloso', position: [-29.9, 1.8, -3], rotationY: -Math.PI / 2 },
];

// ---------------------------------------------------------------------------
// Dev landmarks — `__tpLandmark` ordered walk IS the documented traversal.
// ---------------------------------------------------------------------------

export const LEVEL_06_LANDMARKS: readonly LevelLandmark[] = [
  { name: 'spawn', position: [-22, 10], hint: 'entrada del hall — st-n6-01 + cota plate' },
  { name: 'chain', position: [-2, -8], hint: 'PUZ-06-A resonator arc (baja → media → alta; conduits mark the order)' },
  { name: 'stage', position: [0, 5], hint: 'rotating stage steps — spins once PUZ-06-A latches (PUZ-06-B trigger on top)' },
  { name: 'boxes', position: [24, 4], hint: 'palcos móviles lane — park with media injections (rx.n6.palco1..3)' },
  { name: 'gate', position: [-20, -3], hint: 'PUZ-06-C dual receivers (media + alta in one window) — door to the alcove' },
  { name: 'valve', position: [-27.5, -3], hint: 'Válvula #6 (behind the dual gate) — decision 6 closes the level' },
];

// ---------------------------------------------------------------------------
// Narrative (issue #125, SPEC 10 §3 row N6): the mandatory N6 beat — Clara:
// «el Teatro era del pueblo; ahora afina a su dueño» (peso simbólico; channel
// `clara-tube`, whose prop the kit mounts by the hall entry). The beat fires
// on a zone trigger on the chain-arc approach (spawn far OUTSIDE the volume).
// UNIQUE + latched like every beat; lines are catalog keys only (RF-109) —
// the Spanish content lives in `core/i18n/es-AR.ts` (`story.n6.clara.*`).
// ---------------------------------------------------------------------------

/** Teatro zone trigger: box across the west lane toward the chain arc. */
export const LEVEL_06_TRIGGER_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  // x −17..−11, z −8..0: spans the west lane between the spawn corner and
  // the resonator arc (watcher alpha patrols z −4, the volume is wide enough
  // to be unavoidable on the approach); the spawn (−22, 10) stays outside.
  { id: 'zone.n6.teatro', position: [-14, 1.2, -4], size: [6, 3, 8] },
];

/** N6 story beats (SPEC 10 §3 — peso simbólico del Teatro). */
export const LEVEL_06_STORY_BEATS: StoryBeat[] = [
  {
    id: 'beat.n6.clara-teatro',
    levelId: LEVEL_06.id,
    channel: 'clara-tube',
    trigger: { kind: 'zone', volumeId: 'zone.n6.teatro' },
    lines: ['story.n6.clara.teatro.1', 'story.n6.clara.teatro.2'],
    unique: true,
  },
];
