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
