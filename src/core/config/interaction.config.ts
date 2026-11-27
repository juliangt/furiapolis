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

/**
 * Interaction "magnet" auto-alignment (issue #163): when the interaction
 * system has a selected candidate and the player is idle, grounded and not
 * movement-locked, the character smoothly turns its body toward the object
 * and micro-slides into a well-aligned stand-off position in front of it —
 * like a magnet snapping into place. Pure presentation-feel tuning: it
 * never moves the camera (body yaw only) and always yields to player input.
 */
export const MAGNET_CONFIG = {
  /** Master switch (kept out of the settings screen: pure game feel). */
  enabled: true,
  /** Magnet envelope in m (XZ): beyond this distance from the candidate the magnet never acts. */
  maxRadiusM: 2.5,
  /**
   * Max body/target misalignment in degrees (half-angle) for the magnet to
   * act: a candidate roughly behind the player never spins them around.
   */
  snapAngleDeg: 120,
  /** Body yaw approach rate in rad/s (rate-limited, no snapping/jitter). */
  yawRateRadS: 6,
  /** Distance in m the character keeps between its center and the object. */
  standOffM: 1.0,
  /** XZ offset from the stand-off point beyond which no slide happens (m). */
  positionSnapRadiusM: 1.2,
  /** Exponential approach rate for the slide (1/s of the remaining offset). */
  positionSnapRate: 6,
  /** Hard cap on the slide velocity bias (m/s) — always a micro-adjustment. */
  maxBiasMps: 1.2,
  /** Player speed above this (m/s) suspends the magnet (actively moving). */
  idleSpeedMps: 0.8,
  /** Move-input magnitude above this (0..1) suspends the magnet. */
  idleInputThreshold: 0.15,
} as const;

/**
 * Persistent on-screen interaction markers (issue #91 phase 1, AC1): the
 * player can find interactables again after walking away from the fleeting
 * proximity prompt. Consumed by `scene/InteractionMarkers` (projection) and
 * `ui/InteractionMarkers` (render); shared limits live here in core/config.
 */
export const MARKER_CONFIG = {
  /** Max simultaneous markers — nearest by XZ distance win. */
  maxMarkers: 4,
  /** Hide markers beyond this XZ distance (m) to keep the HUD quiet. */
  maxDistanceM: 30,
  /** Inset (px) the edge-clamped indicators keep from the viewport border. */
  edgeMarginPx: 48,
  /** Approximate marker label width in px (issue #190 label-side flip). */
  labelWidthPx: 150,
  /** Top-left HUD strip width (PAUSA / CONTROLES buttons) kept clear (px). */
  topLeftSafeWidthPx: 220,
  /** Top-left HUD strip height kept clear (px). */
  topLeftSafeHeightPx: 56,
  /** Bottom slot-bar height kept clear for edge-clamped markers (px). */
  bottomSafePx: 96,
  /** UI poll cadence (ms) — marker positions refresh at ~12 Hz, not frame rate. */
  uiPollMs: 80,
} as const;
