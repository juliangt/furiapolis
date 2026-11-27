/**
 * Input configuration (SPEC 06 §3): keyboard/mouse binding map and
 * gamepad (standard Xbox layout) mapping, plus analog tuning.
 * Pure constants; no three.js / React / DOM dependencies.
 */

/** Semantic actions the rest of the game consumes (see `core/input`). */
export type InputAction =
  | 'run'
  | 'jump'
  | 'interact'
  | 'absorb'
  | 'inject'
  | 'invertPhase'
  | 'discardSample'
  | 'pulse'
  | 'vision'
  | 'pause';

/** Keyboard `event.code` values per action (SPEC 06 §3). */
export const KEYBOARD_MAP: Record<InputAction, readonly string[]> = {
  run: ['ShiftLeft', 'ShiftRight'],
  jump: ['Space'],
  interact: ['KeyE'],
  // Issue #178: Z / C are alternate keyboard bindings alongside LMB / RMB
  // (MOUSE_MAP). They work regardless of the gameplay mouse gate.
  absorb: ['KeyZ'],
  inject: ['KeyC'],
  invertPhase: ['KeyQ'],
  discardSample: ['KeyX'], // RF-058: discard the active slot's sample
  pulse: ['KeyR'],
  // Issue #70: Tab is browser-hostile (focus traversal swallows it, unreliable
  // under pointer lock) — V is the sole binding (SPEC 06 §3).
  vision: ['KeyV'],
  pause: ['Escape'],
};

/**
 * Movement keys, handled separately because they produce a vector, not a
 * boolean. Convention: +y = forward (screen up).
 */
export const KEYBOARD_MOVE_MAP = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
} as const;

/** Mouse `MouseEvent.button` indices per action. */
export const MOUSE_MAP: Partial<Record<InputAction, number>> = {
  absorb: 0, // LMB (hold)
  inject: 2, // RMB
};

/**
 * Gamepad button indices using the W3C "standard gamepad" mapping
 * (Xbox layout). Actions absent from this record have no gamepad binding.
 */
export const GAMEPAD_BUTTON_MAP: Partial<Record<InputAction, readonly number[]>> = {
  // D-05 (SPEC 06 §3 v1.1): B is the Run hold; RT is Inject-only (the old
  // `run: [7]` made RT trigger Run and Inject simultaneously), and L3 stays
  // the Schematic Vision toggle.
  run: [1], // B (hold)
  jump: [0], // A
  interact: [2], // X
  absorb: [6], // LT (hold, analog)
  inject: [7], // RT (hold) — Inject only per D-05
  invertPhase: [4], // LB
  discardSample: [12], // D-pad ↑ (RF-058)
  pulse: [5], // RB (hold)
  vision: [10], // L3 click
  pause: [9], // Start
};

/** Gamepad movement source: left stick axes [xIndex, yIndex]. */
export const GAMEPAD_STICK = { xAxis: 0, yAxis: 1 } as const;

/** Gamepad camera orbit source: right stick axes (SPEC 06 §2). */
export const GAMEPAD_RIGHT_STICK = { xAxis: 2, yAxis: 3 } as const;

/** Right-stick orbit speed: rad/s at full deflection (SPEC 06 §2 tuning). */
export const ORBIT_STICK_SPEED = 3;

/** D-pad slots cycling (SPEC 06: active tool slot). */
export const GAMEPAD_SLOT_BUTTONS = { prev: 14, next: 15, cycle: 3 } as const; // dpad left/right, Y

/**
 * Keyboard slot selection keys (SPEC 06 §3, issue #74): direct digit picks
 * 1 / 2 / 3 (slots 0 / 1 / 2). Reverted from the letter picks Z / C / B of
 * issue #70. Wheel cycling stays the primary slot mechanism.
 */
export const KEYBOARD_SLOT_KEYS = ['Digit1', 'Digit2', 'Digit3'] as const;

/**
 * UI-only binding (issue #70): toggles the full keymap overlay ("ayuda
 * memoria"). Consumed directly by the UI layer via `keydown` (it must work
 * while `paused`, where the per-frame `readInput()` poll is not the owner),
 * not by the semantic input snapshot. Free letter — no conflicts.
 */
export const KEYBOARD_KEYMAP_TOGGLE: readonly string[] = ['KeyH'];

/**
 * Wheel slot cycling (SPEC 03 §2 / RF-018 P0): one wheel notch
 * (|deltaY| >= this threshold, `deltaMode` 0 = pixels) advances the active
 * slot one step — scroll down = next, scroll up = previous.
 */
export const WHEEL_SLOT_THRESHOLD = 1;

/** Gamepad trigger buttons whose analog `value` (0–1) counts as held above this threshold. */
export const GAMEPAD_TRIGGER_THRESHOLD = 0.5;

/** Analog radial deadzone: |vector| below this reads as zero. */
export const INPUT_DEADZONE = 0.15;

/**
 * Smooth re-entry factor: after the deadzone, magnitude is remapped from
 * [deadzone, 1] → [0, 1] to avoid a step when the stick crosses the threshold.
 */
export const clampAnalogAxis = (value: number): number => Math.max(-1, Math.min(1, value));
