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
} as const;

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
