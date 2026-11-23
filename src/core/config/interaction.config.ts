/**
 * Central interaction prompt tunables (RF-007 / RF-102, SPEC 06 §4, E07b
 * phase 5): ONE system decides which interactable shows the "press E"
 * prompt and owns the single `E` press edge, replacing the Calibration
 * Station's private radius check.
 *
 * All numbers are gameplay values — they live in core/config, not in the
 * systems that consume them.
 */
export const INTERACTION_CONFIG = {
  /**
   * Interaction radius in m, measured on the XZ ground plane (SPEC 06 §4
   * "en planta" — vertical offset does not count against the player).
   * Matches the previous Calibration Station value
   * (`HARMONY_CONFIG.calibration.interactRadiusM`).
   */
  radiusM: 2.5,
  /**
   * Front acceptance cone in degrees, half-angle around the player/camera
   * facing (SPEC 06 §4): a candidate behind the player never shows a
   * prompt, even inside the radius.
   */
  frontConeDeg: 45,
  /**
   * Hysteresis in s: a NEW winner must stay the best candidate this long
   * before the prompt switches (SPEC 06 §4 anti-flicker); during the grace
   * the previous prompt stays shown. Also applied to the prompt clearing.
   */
  hysteresisS: 0.2,
} as const;
