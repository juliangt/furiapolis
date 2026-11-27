/**
 * Enemy parameters (SPEC 07 §5 table — `enemies.config.ts` home, E09).
 *
 * Part 0 (issue #10) seeds ONLY the detection-model numbers the stealth
 * prototype needs (SPEC 07 §0.1, D-17). The FSM table, speeds, damage and
 * per-enemy entries arrive with the FSM part and will extend this file —
 * nothing here is tuned per level: level data overrides these maxima.
 */

/** Full cone angle in radians (spec: 60° horizontal). */
const deg2rad = Math.PI / 180;

export const WATCHER_DETECTION_CONFIG = {
  /** FULL cone angle (radians). SPEC 07 §1: 60°. */
  coneAngle: 60 * deg2rad,
  /** Cone reach in meters. SPEC 07 §1: 20 m. */
  coneDistance: 20,
  /**
   * Eye height above the watcher base (the named anchor node of the final
   * ENM-01 asset will replace this for the real entity).
   */
  eyeHeight: 2.2,
  /** Time the three conditions must hold continuously before confirming detection (s). SPEC 07 §1: 0.3 s. */
  hysteresisS: 0.3,
  /**
   * Release grace (s): once confirmed, detection holds this long after the
   * conditions first drop (E09 part 3 — edge-stable hysteresis: a single
   * frame grazing out of the cone border must not flicker `detected`).
   * Confirm is still the full 0.3 s; only RELEASE is smoothed.
   */
  hysteresisReleaseGraceS: 0.1,
  /**
   * Vertical sample offsets (m) from the player capsule CENTER for the
   * capsule-aware occlusion rays (E09 part 3, SPEC 07 §0.1 "rayo del ojo
   * del Vigía a la cápsula"): center (0) + head (+0.6 ≈ y 1.5 on the 1.8 m
   * capsule). Line of sight passes if ANY sample point is unobstructed —
   * a knee-high occluder cannot hide a standing Kael's head.
   */
  capsuleSampleOffsetsM: [0, 0.6] as const,
} as const;

/**
 * Normal-vision TELEGRAPH parameters (issue #186): the subtle lamp cone and
 * `LampHead` emissive ramp that make the 0.3 s suspicion grace window and the
 * FSM phase readable OUTSIDE Schematic Vision. Colors are the same language
 * as `VISION_CONFIG.watcherCone` (neutral yellow → warning orange) so the
 * normal-vision cue and the schematic cone read identically.
 */
export const WATCHER_TELEGRAPH_CONFIG = {
  /** Lamp-cone opacity while cruising (patrol, no suspicion buildup). */
  coneOpacityIdle: 0.07,
  /** Lamp-cone opacity at full alert (acquired phases — clearly visible). */
  coneOpacityMax: 0.22,
  /** Lamp-cone opacity at FULL suspicion just before the shriek. */
  coneOpacitySuspicious: 0.15,
  /** Neutral lamp tone (patrol / search / stunned, no suspicion). */
  colorIdle: '#d8b84a',
  /** Pre-confirm suspicion ramp target (buildup readable mid-grace). */
  colorSuspicious: '#e8a13a',
  /** Acquired threat tone (alert / chase). */
  colorAlert: '#e4572e',
  /** LampHead emissive intensity while cruising. */
  lampIntensityIdle: 0.6,
  /** LampHead emissive intensity at full alert. */
  lampIntensityMax: 2.4,
} as const;

/**
 * Level-data contract for a DETECTION OCCLUDER (E09 part 3, SPEC 07 §0.1
 * condition 2): a collider that legitimately blocks detection rays. Occluder
 * semantics — STATIC level geometry (fixed colliders: walls, kit placements)
 * occludes by default; DYNAMIC bodies (gates, maneuverable covers) occlude
 * ONLY when declared in level data via this def (`dynamic: true`) and
 * registered in the occluder registry (`core/systems/detectionOccluders.ts`).
 * Loose dynamic props (crates, debris) never jam a Watcher's vision.
 */
export interface DetectionOccluderDef {
  /** Unique id (level data; telemetry / dev bridges). */
  id: string;
  /** Center position, world space. */
  position: [number, number, number];
  /** FULL box dimensions (m). */
  size: [number, number, number];
  /**
   * true = gate/maneuverable cover: register its collider handle so it
   * blocks detection despite being non-fixed. Default false (static).
   */
  dynamic?: boolean;
}

/**
 * Zone light focus ("reflector") contract shared by every enemy's condition 3
 * (SPEC 07 §0.1): a focus is its own cone of light — Kael counts as
 * illuminated only inside a focus volume with clear line from the focus.
 */
export interface LightFocusParams {
  /** Focus emitter position, world space. */
  origin: [number, number, number];
  /** Cone opening direction (normalized internally). */
  direction: [number, number, number];
  /** FULL cone angle in radians. */
  angle: number;
  /** Slant length from apex to base rim (meters). */
  distance: number;
  /** Focus on/off (a turned-off focus protects nobody). */
  active: boolean;
}

/**
 * Watcher FSM timings and movement (SPEC 07 §1 table, E09 part 2). Numbers
 * are the SPEC maxima: level data may only lower/tighten them, never hardcode
 * new ones (same discipline as `WATCHER_DETECTION_CONFIG`).
 */
export const WATCHER_FSM_CONFIG = {
  /** `alert` phase length (s): turn + shriek before the chase starts. */
  alertDurationS: 0.6,
  /** Max continuous chase time (s) before degrading to `search`. */
  chaseDurationS: 8,
  /** Chase memory grace (s): continuous invisibility that cancels a chase. */
  loseVisionGraceS: 3,
  /** `search` length (s) before returning to `patrol`. */
  searchDurationS: 6,
  /** `stunned` length (s) after a resonance pulse (SPEC 07 §0). */
  stunDurationS: 5,
  /** Patrol speed (m/s). SPEC 07 §5 table. */
  patrolSpeedMps: 1.2,
  /** Chase speed (m/s). SPEC 07 §5 table. */
  chaseSpeedMps: 3.0,
  /** Max yaw turn rate (rad/s) — face movement / target smoothly. */
  turnRateRadS: 3,
  /** Half yaw amplitude of the look-around sweep while in `search` (rad). */
  searchYawAmplitudeRad: Math.PI / 3,
  /**
   * Search arrival radius (m): the sweep only starts once the watcher is
   * this close to `lastSeen` (issue #186 — sweeping while still walking
   * snapped the yaw every frame).
   */
  searchArrivalRadiusM: 0.5,
  /** Chase clamp radius (m) from the route anchor: "cannot leave its zone". */
  patrolZoneRadiusM: 25,
  /** Waypoint reach radius (m): closer than this counts as arrived. */
  waypointReachRadiusM: 0.4,
  /**
   * Chain-alert radius (m, E09 part 4 / SPEC 07 §1 "al detectar"): a
   * Watcher's shriek puts every OTHER Watcher within this XZ distance into
   * `alert` (no shriek of their own).
   */
  chainAlertRadiusM: 15,
} as const;

/**
 * Level-data contract for a Watcher spawn (E09 part 2; the stealth room of
 * part 6 consumes it — validator integration lands there too). Route
 * waypoints are an XZ LOOP the watcher patrols at `patrolSpeedMps`.
 */
export interface WatcherRouteDef {
  /** Unique spawn id (telemetry / dev bridges). */
  id: string;
  /** Patrol loop waypoints, XZ ground positions (world space). */
  waypoints: [number, number][];
  /** Ground height for the body mount (default 0). */
  groundY?: number;
  /** Initial facing yaw (rad, 0 = +Z; default: toward the first leg). */
  initialYaw?: number;
  /**
   * Optional per-route patrol speed override (m/s). The GLOBAL default is
   * `WATCHER_FSM_CONFIG.patrolSpeedMps` (1.2); intro levels (SPEC 09 §N4
   * "Vigías introductorios justos") set SLOWER routes in level data so the
   * tuning ships with the level, not in the shared FSM config.
   */
  patrolSpeedMps?: number;
}

// ---------------------------------------------------------------------------
// Rail Hound (ENM-02) — SPEC 07 §2, E11 part 8 (issue #12). A rail-bound
// drone: fixed route, no cones — a frontal LINE along its rail.
// ---------------------------------------------------------------------------

export const RAILHOUND_FSM_CONFIG = {
  /** Fresh patrol cruise (m/s). SPEC 07 §5 table: 8. */
  patrolSpeedMps: 8,
  /** Patrol speed after a stall ("reinicia a 2 m/s", SPEC 07 §2). */
  resumeSpeedMps: 2,
  /** `braking` deceleration phase length (s) — the `brake` clip. */
  brakeDurationS: 0.8,
  /** Hard stop after a 0 Hz brake (s). SPEC 07 §2: 12. */
  stallDurationS: 12,
  /** Frontal detection LINE length along the rail (m). SPEC 07 §2: 30. */
  detectionAheadM: 30,
  /** Half-width of the frontal line corridor (m) — the track envelope. */
  detectionLateralM: 1.5,
  /** Contact radius (m): within this, the hound discharges (30, 1 s cd). */
  contactRadiusM: 1.4,
  /** Max yaw turn rate (rad/s) — facing along the rail. */
  turnRateRadS: 4,
  /** Waypoint reach radius (m). */
  waypointReachRadiusM: 0.4,
  /**
   * How long a 0 Hz injection keeps the braking section armed (s): the trap
   * is place-and-wait (arm it, the hound trips it on its next pass); it
   * expires so a mistimed arm can be retried without leaving a permanent
   * hazard field.
   */
  brakeArmTimeoutS: 30,
} as const;

/**
 * Level-data contract for a Rail Hound spawn (E11 part 8). The MAIN route is
 * a ping-pong patrol over `waypoints` (vaivén de vigilancia at the ends);
 * the DIVERTED route (dead track) replaces it when the switch flips.
 */
export interface RailHoundDef {
  /** Unique spawn id (telemetry / dev bridges). */
  id: string;
  /** Rail-top height for the body mount (bogies sit on it). */
  railY: number;
  /** Main-rail ping-pong waypoints, XZ (world space). */
  waypoints: [number, number][];
  /**
   * Dead-track route the switch diversion sends it to (ping-pong too).
   * Optional: a 0 Hz-consolidation hound (SPEC 09 §N4, interior) has NO
   * switch — the brake section is the only treatment.
   */
  divertedWaypoints?: [number, number][];
  /** Receiver accepting ONLY 0 Hz — arming it trips the brake section. */
  brakeReceiverId: string;
  /** Braking section: segment of the MAIN rail it covers ([x0, x1]). */
  brakeSection: { axis: 'x' | 'z'; from: number; to: number };
  /** Media receiver driving the rail switch (aguja). Optional without a switch. */
  switchReceiverId?: string;
  /** Initial facing yaw (rad, 0 = +Z; default: toward the first leg). */
  initialYaw?: number;
}

/**
 * Searchlight Turret FSM parameters (SPEC 07 §3, E13 part 1, issue #14).
 * The spec fixes the sweep SPEED (15°/s) and the drain (25/s via the
 * `turret-beam` harmony source); arc, pitch and range are level-data shape
 * (the spec's "barre un arco" leaves the arc to the placement) — this config
 * carries only the spec-normative numbers plus the beam defaults.
 */
export const TURRET_FSM_CONFIG = {
  /** Yaw sweep speed (rad/s). SPEC 07 §5 table: 15°/s. */
  sweepSpeedRadS: 15 * deg2rad,
  /**
   * Beam reach (m). SPEC 07 §3: "se detiene en la primera geometría" — the
   * raycast caps it; the default is the midpoint of the SPEC 05 §1.1
   * `turret-beam` tunable range (15–35).
   */
  beamRangeM: 25,
  /**
   * Beam hit radius (m) around the beam SEGMENT: the player counts as
   * touched when the capsule center sits closer than this to the ray (the
   * lens is a searchlight, not a laser — the cone widens with distance, and
   * a constant radius keeps the drain legible and dodgeable-by-design).
   */
  beamHitRadiusM: 0.7,
  /**
   * Player capsule radius approximation (m) added to the segment test —
   * the spec says the beam damages "mientras intersecta la cápsula".
   */
  capsuleRadiusM: 0.45,
  /** Motor emitter frequency (Hz). SPEC 07 §3: media, ~48 Hz. */
  motorFrequencyHz: 48,
  /**
   * LOCK-tracking yaw rate (rad/s): SPEC 07 §3 has no tracking speed — the
   * lock HOLDS the yaw at which the beam caught the player (the FSM
   * `sweep → lock` freezes the rotor; the player escapes by leaving the
   * beam line, and the turret resumes sweeping where it stopped).
   */
  lockTrackRadS: 0,
  /**
   * Persistence latch prefix: a frozen turret writes
   * `turret.frozen.<def.id>` into `saveStore.puzzlesSolved` (RF-063 — the
   * freeze is permanent "hasta nueva inyección"; the flag restores it
   * across sessions like the PUZ latches).
   */
  frozenFlagPrefix: 'turret.frozen.',
  /**
   * Transient pulse-stun length (s). SPEC 07 §5 table: "Aturdible por
   * Pulso: sí (congela 8 s)". DISTINCT from the permanent motor-absorb
   * freeze (`frozen`): a pulse-stunned rotor holds its angle for this long
   * and then RESUMES sweeping — no save latch is written.
   */
  pulseStunDurationS: 8,
} as const;

/**
 * Level-data contract for a Searchlight Turret mount (E13 part 1). The N4
 * support data (`LEVEL_04_TURRET_MOUNTS`, E12) predates this def: the full
 * behavior mounts from THIS contract (E13 part 2 retrofits N4).
 */
export interface TurretDef {
  /** Unique spawn id (telemetry / dev bridges / save latch suffix). */
  id: string;
  /** Mount base position, world space (wall plate center). */
  position: [number, number, number];
  /** Facing yaw (rad, 0 = +Z): the wall normal direction. */
  yaw: number;
  /** Sweep arc HALF-amplitude around the facing yaw (rad). */
  sweepHalfArcRad: number;
  /** Fixed pitch of the beam below horizontal (rad, positive = aiming down). */
  pitchDownRad: number;
  /** Beam reach override (m; default `TURRET_FSM_CONFIG.beamRangeM`). */
  beamRangeM?: number;
  /**
   * Emitter id for the absorbable motor (media ~48 Hz). Defaults to
   * `turret.motor.<id>` — override only to wire a specific puzzle path.
   */
  motorEmitterId?: string;
  /**
   * Initial facing offset within the arc at mount (rad, relative to the
   * facing yaw): a RESTORED frozen turret starts here (the freeze angle
   * itself is not saved — RF-063 keeps the latch, the level keeps the arc).
   */
  initialYawOffset?: number;
}

// ---------------------------------------------------------------------------
// Spark Swarm (ENM-04) — SPEC 07 §4, E15 part 3 (issue #16). A floating
// plasma anomaly: no patrol, no player detection — it hunts HIGH-frequency
// sources (active alta emitters AND the player's filled alta slots).
// ---------------------------------------------------------------------------

export const SPARK_SWARM_CONFIG = {
  /** Seek speed (m/s). SPEC 07 §5 table: 4.5 ("esquivable corriendo"). */
  seekSpeedMps: 4.5,
  /** Wander drift speed (m/s): slow, directionless. */
  wanderSpeedMps: 1.2,
  /** Acceleration toward the cruise speed (m/s²) — "aceleración lenta". */
  accelerationMps2: 3,
  /** High-source detection radius (m). SPEC 07 §5 table: 18. */
  detectionRangeM: 18,
  /** Contact radius (m): within this of the target, the swarm discharges. */
  contactRadiusM: 1.1,
  /**
   * Contact discharge damage. SPEC 07 §5 table: 30 per contact; the 1 s
   * re-application cooldown is owned by the harmony store's electric clock
   * (same path as the E05 coils — volumes add nothing).
   */
  dischargeDamage: 30,
  /**
   * Discharge recoil hold (s): after touching a source the swarm reels back
   * for this long before seeking again (the spec's "recarga de 1 s").
   */
  dischargeRecoilS: 1,
  /**
   * Lightning-rod dissipation radius (m). SPEC 07 §4: "a menos de 2 m del
   * pararrayos activo se descarga y desaparece" — measured HORIZONTALLY
   * from the rod base (the swarm hovers ~1.2 m; the catch ring sits at 4 m,
   * out of 3D reach at hover height).
   */
  rodDissipateRadiusM: 2,
  /** Hover height above the ground the swarm floats at (m). */
  hoverHeightM: 1.2,
  /** Hover bob amplitude (m) / bob rate (rad/s) — idle drift legibility. */
  bobAmplitudeM: 0.12,
  bobRateRadS: 2.4,
  /**
   * Pulse-stun length (s). SPEC 07 §5 table: "Aturdible por Pulso: sí
   * (5 s)" — no seeking, no discharge while stunned; the stun expires back
   * to `wander`.
   */
  pulseStunDurationS: 5,
} as const;
