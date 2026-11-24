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
}
