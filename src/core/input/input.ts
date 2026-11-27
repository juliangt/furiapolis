/**
 * core/input — poll-based semantic input module (SPEC 06 §3).
 *
 * Normalizes keyboard, mouse and gamepad (standard Xbox layout) into a
 * single `InputState` snapshot read once per frame via `readInput()`.
 * Nothing outside this module touches raw DOM/gamepad events.
 *
 * Pure TypeScript: no three.js, React or store dependencies.
 */
import {
  GAMEPAD_BUTTON_MAP,
  GAMEPAD_SLOT_BUTTONS,
  GAMEPAD_STICK,
  GAMEPAD_TRIGGER_THRESHOLD,
  INPUT_DEADZONE,
  KEYBOARD_MAP,
  KEYBOARD_MOVE_MAP,
  KEYBOARD_SLOT_KEYS,
  MOUSE_MAP,
  WHEEL_SLOT_THRESHOLD,
  clampAnalogAxis,
  type InputAction,
} from '../config';
import { isMouseInputEnabled } from './mouseGate';

/** Per-action button state in a frame snapshot. */
export interface ButtonState {
  /** True only on the frame the action transitioned from released to held. */
  pressed: boolean;
  /** True while the action is held this frame. */
  held: boolean;
}

/** Slot (tool) selection state for this frame. */
export interface SlotState {
  /** True if a slot selection happened this frame (keyboard or gamepad). */
  pressed: boolean;
  /** 0-based slot index selected this frame, or null when none. */
  index: 0 | 1 | 2 | null;
}

/** Full input snapshot returned by `readInput()`. */
export interface InputState {
  /** Movement vector, components in [-1, 1]; +y = forward, +x = right. */
  move: { x: number; y: number };
  run: ButtonState;
  jump: ButtonState;
  interact: ButtonState;
  /** Hold-to-absorb (LMB / LT). */
  absorb: ButtonState;
  inject: ButtonState;
  invertPhase: ButtonState;
  /** Discard the active slot's sample (RF-058: X / D-pad ↑). */
  discardSample: ButtonState;
  /** Resonance pulse (hold-to-channel). */
  pulse: ButtonState;
  /** Schematic vision toggle. */
  vision: ButtonState;
  pause: ButtonState;
  slot: SlotState;
}

/** Minimal event target contract so tests can attach to a bare `EventTarget`. */
export interface InputEventTarget {
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void;
  dispatchEvent(event: Event): boolean;
}

const ACTIONS: readonly InputAction[] = [
  'run',
  'jump',
  'interact',
  'absorb',
  'inject',
  'invertPhase',
  'discardSample',
  'pulse',
  'vision',
  'pause',
];

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------

const keysDown = new Set<string>();
const mouseDown = new Set<number>();
/** Previous merged held state per action, for edge detection. */
const prevHeld = new Map<InputAction, boolean>();
/** Previous keyboard slot key / gamepad slot button held state. */
const prevKbSlot = new Set<string>();
const prevGpSlot = { prev: false, next: false, cycle: false };
/** Last selected slot (0-based); gamepad cycling is relative to it. */
let lastSlot: 0 | 1 | 2 = 0;
/**
 * Accumulated wheel steps toward the next slot (positive = scroll down =
 * next, negative = scroll up = previous). Written by the `wheel` listener,
 * consumed one step per `readInput()` frame (SPEC 03 §2 / RF-018).
 */
let pendingWheelSteps = 0;

/**
 * Last REAL input device the player used (SPEC 11 §4 glyph selection):
 * keyboard/mouse map to the keyboard glyph family, gamepad to the pad
 * glyphs. Keyboard/mouse share `'keyboard'` (both render key glyphs);
 * gamepad is detected while polling (no DOM event exists for pads).
 * Defaults to `'keyboard'` until a pad is actually used.
 */
export type InputDeviceId = 'keyboard' | 'gamepad';
let lastInputDevice: InputDeviceId = 'keyboard';

/**
 * Last input device the player actually used (SPEC 11 §4): UI prompts pick
 * the glyph family from this. Pure getter over module state.
 */
export function getLastInputDevice(): InputDeviceId {
  return lastInputDevice;
}

type InputDeviceListener = (device: InputDeviceId) => void;
const deviceListeners = new Set<InputDeviceListener>();

/**
 * Subscribe to last-device CHANGES (SPEC 11 §6 glyph selection): lets the
 * UI re-render prompts when the player switches devices. Change-only —
 * no per-frame notifications. Returns an unsubscribe function.
 */
export function subscribeLastInputDevice(listener: InputDeviceListener): () => void {
  deviceListeners.add(listener);
  return () => {
    deviceListeners.delete(listener);
  };
}

function markInputDevice(device: InputDeviceId): void {
  if (lastInputDevice === device) return;
  lastInputDevice = device;
  for (const listener of deviceListeners) listener(device);
}

/**
 * Force the last-device state without any real input (dev bridge and
 * tests): `?device=gamepad` in development previews pad glyphs without
 * hardware. Notifies subscribers like a real switch.
 */
export function forceInputDevice(device: InputDeviceId): void {
  markInputDevice(device);
}

/**
 * Structural subset of the DOM `Gamepad` interface. A real `Gamepad`
 * satisfies it; tests pass lightweight fakes.
 */
export interface GamepadLike {
  index: number;
  readonly axes: readonly number[];
  readonly buttons: readonly { pressed: boolean; value: number }[];
}

type GamepadSource = () => readonly (GamepadLike | null)[];
let gamepadSource: GamepadSource | null = null;

let attachedTarget: InputEventTarget | null = null;

// ---------------------------------------------------------------------------
// Analog helpers (exported for reuse and testing)
// ---------------------------------------------------------------------------

/** Clamps a raw axis value to the signed [-1, 1] range. */
export function normalizeAxis(raw: number): number {
  return clampAnalogAxis(raw);
}

/**
 * Radial deadzone: any vector with magnitude <= `INPUT_DEADZONE` reads as
 * zero; above it the magnitude is remapped [deadzone, 1] -> [0, 1] so the
 * stick re-enters smoothly instead of jumping.
 */
export function applyRadialDeadzone(x: number, y: number, deadzone: number = INPUT_DEADZONE): { x: number; y: number } {
  const vx = clampAnalogAxis(x);
  const vy = clampAnalogAxis(y);
  const magnitude = Math.hypot(vx, vy);
  if (magnitude <= deadzone) return { x: 0, y: 0 };
  const scale = (magnitude - deadzone) / (1 - deadzone) / magnitude;
  const outX = vx * scale;
  const outY = vy * scale;
  // Clamped inputs can still exceed magnitude 1 (e.g. raw 1, 1); normalize.
  const outMagnitude = Math.hypot(outX, outY);
  if (outMagnitude > 1) {
    const normalize = 1 / outMagnitude;
    return { x: outX * normalize, y: outY * normalize };
  }
  return { x: outX, y: outY };
}

/** Override the gamepad provider (tests inject fake `Gamepad` objects). */
export function setGamepadSource(source: GamepadSource | null): void {
  gamepadSource = source;
}

/** Current gamepad list (respects the injected test source). Reused by sibling input modules. */
export function readGamepads(): readonly (GamepadLike | null)[] {
  const source = gamepadSource ?? defaultGamepadSource;
  return source();
}

/** Default provider: the standard Web Gamepad API. */
function defaultGamepadSource(): readonly (GamepadLike | null)[] {
  if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
    return navigator.getGamepads();
  }
  return [];
}

// ---------------------------------------------------------------------------
// Device readers
// ---------------------------------------------------------------------------

function readKeyboardActionHeld(action: InputAction): boolean {
  const codes = KEYBOARD_MAP[action];
  for (const code of codes) {
    if (keysDown.has(code)) return true;
  }
  return false;
}

function readMouseActionHeld(action: InputAction): boolean {
  // Gameplay mouse gate (issue #163, narrowed by #178): only camera/pointer
  // controls and wheel slot-cycling are gated. LMB absorb and RMB inject are
  // core gameplay mechanics and must keep working with the Mouse setting
  // off, so they bypass the gate. `mouseDown` still records raw presses.
  if ((action === 'absorb' || action === 'inject') && MOUSE_MAP[action] !== undefined) {
    return mouseDown.has(MOUSE_MAP[action]);
  }
  if (!isMouseInputEnabled()) return false;
  const button = MOUSE_MAP[action];
  return button !== undefined && mouseDown.has(button);
}

function isGamepadButtonHeld(pad: GamepadLike, action: InputAction): boolean {
  const indices = GAMEPAD_BUTTON_MAP[action];
  if (!indices) return false;
  for (const index of indices) {
    const btn = pad.buttons[index];
    if (!btn) continue;
    // Analog triggers (LT/RT) report value in 0..1; use the threshold there.
    if (btn.pressed || btn.value > GAMEPAD_TRIGGER_THRESHOLD) return true;
  }
  return false;
}

function readGamepadActionHeld(action: InputAction): boolean {
  const source = gamepadSource ?? defaultGamepadSource;
  for (const pad of source()) {
    if (pad && isGamepadButtonHeld(pad, action)) {
      // A real gamepad poll hit: remember the device (SPEC 11 §4 glyphs).
      markInputDevice('gamepad');
      return true;
    }
  }
  return false;
}

function readKeyboardMove(): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (const code of KEYBOARD_MOVE_MAP.forward) if (keysDown.has(code)) y += 1;
  for (const code of KEYBOARD_MOVE_MAP.back) if (keysDown.has(code)) y -= 1;
  for (const code of KEYBOARD_MOVE_MAP.right) if (keysDown.has(code)) x += 1;
  for (const code of KEYBOARD_MOVE_MAP.left) if (keysDown.has(code)) x -= 1;
  return { x, y };
}

function readGamepadMove(): { x: number; y: number } {
  const source = gamepadSource ?? defaultGamepadSource;
  for (const pad of source()) {
    if (!pad) continue;
    const rawX = pad.axes[GAMEPAD_STICK.xAxis] ?? 0;
    const rawY = pad.axes[GAMEPAD_STICK.yAxis] ?? 0;
    const deadzoned = applyRadialDeadzone(rawX, -rawY);
    if (deadzoned.x !== 0 || deadzoned.y !== 0) markInputDevice('gamepad');
    return deadzoned;
  }
  return { x: 0, y: 0 };
}

function readKeyboardSlotHeld(): { key: string | null; index: 0 | 1 | 2 | null } {
  for (let i = 0; i < KEYBOARD_SLOT_KEYS.length; i++) {
    const key = KEYBOARD_SLOT_KEYS[i];
    if (keysDown.has(key)) return { key, index: i as 0 | 1 | 2 };
  }
  return { key: null, index: null };
}

interface GamepadSlotRaw {
  prev: boolean;
  next: boolean;
  cycle: boolean;
}

function readGamepadSlotRaw(): GamepadSlotRaw {
  const result: GamepadSlotRaw = { prev: false, next: false, cycle: false };
  const source = gamepadSource ?? defaultGamepadSource;
  for (const pad of source()) {
    if (!pad) continue;
    const held = (index: number): boolean => {
      const btn = pad.buttons[index];
      return !!btn && (btn.pressed || btn.value > GAMEPAD_TRIGGER_THRESHOLD);
    };
    result.prev ||= held(GAMEPAD_SLOT_BUTTONS.prev);
    result.next ||= held(GAMEPAD_SLOT_BUTTONS.next);
    result.cycle ||= held(GAMEPAD_SLOT_BUTTONS.cycle);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

/** Empty snapshot with no movement and every button released. */
export function emptyInputState(): InputState {
  return {
    move: { x: 0, y: 0 },
    run: { pressed: false, held: false },
    jump: { pressed: false, held: false },
    interact: { pressed: false, held: false },
    absorb: { pressed: false, held: false },
    inject: { pressed: false, held: false },
    invertPhase: { pressed: false, held: false },
    discardSample: { pressed: false, held: false },
    pulse: { pressed: false, held: false },
    vision: { pressed: false, held: false },
    pause: { pressed: false, held: false },
    slot: { pressed: false, index: null },
  };
}

/**
 * Polls all devices and returns the current snapshot. Must be called once
 * per frame: edge-detected `pressed` flags are cleared by the next call.
 */
export function readInput(): InputState {
  const moveKb = readKeyboardMove();
  const moveGp = readGamepadMove();
  const moveX = clampAnalogAxis(moveKb.x + moveGp.x);
  const moveY = clampAnalogAxis(moveKb.y + moveGp.y);

  const slotKb = readKeyboardSlotHeld();
  const slotGpRaw = readGamepadSlotRaw();

  const state = emptyInputState();
  state.move = { x: moveX, y: moveY };

  for (const action of ACTIONS) {
    // `pause` is keyboard-only here (Esc): gamepad Start is owned by the
    // HUD's UI-intent poll (`useUiGamepadIntents`, 15 Hz), which carries the
    // modal-ownership guards (keymap overlay, Balanza, ending flow, pause
    // settings). Feeding Start to BOTH this frame-loop edge detector and the
    // intent poll double-toggled the phase — one physical press could pause
    // and instantly resume (found by scripted QA, issue #21 part 6).
    const gamepadHeld = action !== 'pause' && readGamepadActionHeld(action);
    const held = readKeyboardActionHeld(action) || readMouseActionHeld(action) || gamepadHeld;
    const wasHeld = prevHeld.get(action) ?? false;
    state[action] = { pressed: held && !wasHeld, held };
    prevHeld.set(action, held);
  }

  // Slot selection: direct keyboard picks are absolute; gamepad buttons are
  // edge-detected and cycle relative to the last known slot.
  let slotPressed = false;
  let slotIndex: 0 | 1 | 2 | null = null;
  if (slotKb.key !== null && !prevKbSlot.has(slotKb.key)) {
    slotPressed = true;
    slotIndex = slotKb.index;
  }
  if (slotKb.key !== null) prevKbSlot.add(slotKb.key);
  for (const key of prevKbSlot) {
    if (!keysDown.has(key)) prevKbSlot.delete(key);
  }

  if (slotGpRaw.prev && !prevGpSlot.prev) {
    slotPressed = true;
    slotIndex = ((lastSlot + 2) % 3) as 0 | 1 | 2;
  }
  if (slotGpRaw.next && !prevGpSlot.next) {
    slotPressed = true;
    slotIndex = ((lastSlot + 1) % 3) as 0 | 1 | 2;
  }
  if (slotGpRaw.cycle && !prevGpSlot.cycle) {
    slotPressed = true;
    slotIndex = ((lastSlot + 1) % 3) as 0 | 1 | 2;
  }
  prevGpSlot.prev = slotGpRaw.prev;
  prevGpSlot.next = slotGpRaw.next;
  prevGpSlot.cycle = slotGpRaw.cycle;

  // Wheel cycling (SPEC 03 §2 / RF-018): one accumulated notch per frame —
  // scroll down = next slot, scroll up = previous slot (wraps mod 3).
  // Gameplay mouse gate (issue #163): while disabled, pending notches are
  // dropped (a toggle mid-scroll can never fire a slot change).
  if (!isMouseInputEnabled()) {
    pendingWheelSteps = 0;
  }
  if (pendingWheelSteps !== 0) {
    slotPressed = true;
    const step = Math.sign(pendingWheelSteps);
    slotIndex = (((lastSlot + step) % 3 + 3) % 3) as 0 | 1 | 2;
    pendingWheelSteps -= step;
  }

  if (slotIndex !== null) lastSlot = slotIndex;
  state.slot = { pressed: slotPressed, index: slotIndex };

  return state;
}

/**
 * Poll the current held state of one action WITHOUT touching the edge
 * history: safe to call any number of times per frame (the `readInput()`
 * snapshot stays the single owner of `pressed` edges). Used by frame systems
 * that must not consume `readInput()` edges another system already read.
 */
export function isActionHeld(action: InputAction): boolean {
  return readKeyboardActionHeld(action) || readMouseActionHeld(action) || readGamepadActionHeld(action);
}

/**
 * Marks every currently-held action/slot control as already-held, so the
 * NEXT `readInput()` produces no `pressed` edges. Called when the game
 * resumes from pause: keys held through the pause must not re-fire their
 * press edges on the first resumed frame. Device state (`keysDown`,
 * `mouseDown`) is preserved — only the edge history is reconciled.
 */
export function suppressPressedEdges(): void {
  for (const action of ACTIONS) {
    const held =
      readKeyboardActionHeld(action) || readMouseActionHeld(action) || readGamepadActionHeld(action);
    prevHeld.set(action, held);
  }
  // Slot bookkeeping: keyboard picks are absolute (mark held keys as seen);
  // gamepad buttons are edge-detected (sync the previous-frame mirror).
  const slotKb = readKeyboardSlotHeld();
  if (slotKb.key !== null) prevKbSlot.add(slotKb.key);
  const slotGpRaw = readGamepadSlotRaw();
  prevGpSlot.prev = slotGpRaw.prev;
  prevGpSlot.next = slotGpRaw.next;
  prevGpSlot.cycle = slotGpRaw.cycle;
}

/**
 * Marks ONE action's press as consumed so the NEXT `readInput()` produces no
 * `pressed` edge for it (issue #98): a UI modal that consumes a key bound to
 * a semantic action (e.g. ESC closing the keymap overlay while `pause` is
 * also bound to ESC) calls this right after handling the key, so the global
 * frame-loop binding does not double-fire. Only `action`'s edge history is
 * touched — other held controls keep their pending press edges; device state
 * (`keysDown`, `mouseDown`) is preserved.
 *
 * The press is marked as already-accounted (`prevHeld = true`) regardless of
 * the current device state: DOM listener registration order on `window` (the
 * input module lives in the scene tree, modals in the UI tree) decides
 * whether the modal handler runs BEFORE the raw `keydown` was recorded, so
 * reconciling from `keysDown` would be racy. Forcing `true` is correct in
 * both orders — the physical key is still down (or about to be recorded),
 * the next poll just reports `held` with no edge — and a later `keyup` (or
 * a plain poll) clears the state naturally.
 */
export function suppressActionEdge(action: InputAction): void {
  prevHeld.set(action, true);
}

/** Clears all device state and edge history (tests, scene teardown). */
export function resetInput(): void {
  keysDown.clear();
  mouseDown.clear();
  prevHeld.clear();
  prevKbSlot.clear();
  prevGpSlot.prev = false;
  prevGpSlot.next = false;
  prevGpSlot.cycle = false;
  lastSlot = 0;
  pendingWheelSteps = 0;
  markInputDevice('keyboard');
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

function onKeyDown(event: Event): void {
  markInputDevice('keyboard');
  const code = (event as KeyboardEvent).code;
  if (code) keysDown.add(code);
}

function onKeyUp(event: Event): void {
  const code = (event as KeyboardEvent).code;
  if (code) keysDown.delete(code);
}

function onMouseDown(event: Event): void {
  // Mouse shares the keyboard glyph family (SPEC 11 §4).
  markInputDevice('keyboard');
  mouseDown.add((event as MouseEvent).button);
}

function onMouseUp(event: Event): void {
  mouseDown.delete((event as MouseEvent).button);
}

function onBlur(): void {
  // Avoid stuck keys when the window loses focus mid-press.
  keysDown.clear();
  mouseDown.clear();
}

function onWheel(event: Event): void {
  markInputDevice('keyboard');
  // Gameplay mouse gate (issue #163): wheel slot-cycling is gameplay input —
  // ignore notches while disabled (the glyph-device mark stays; cosmetic).
  if (!isMouseInputEnabled()) return;
  const wheel = event as WheelEvent;
  if (wheel.deltaMode !== 0) return; // only pixel-mode notches count
  if (wheel.deltaY >= WHEEL_SLOT_THRESHOLD) pendingWheelSteps += 1;
  else if (wheel.deltaY <= -WHEEL_SLOT_THRESHOLD) pendingWheelSteps -= 1;
}

/** Starts listening on `target` (typically `window`). Idempotent per target. */
export function attachInput(target: InputEventTarget): void {
  if (attachedTarget === target) return;
  if (attachedTarget) detachInput();
  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('mousedown', onMouseDown);
  target.addEventListener('mouseup', onMouseUp);
  target.addEventListener('wheel', onWheel, { passive: true });
  target.addEventListener('blur', onBlur);
  attachedTarget = target;
}

/** Stops listening and clears device state. */
export function detachInput(): void {
  if (!attachedTarget) return;
  attachedTarget.removeEventListener('keydown', onKeyDown);
  attachedTarget.removeEventListener('keyup', onKeyUp);
  attachedTarget.removeEventListener('mousedown', onMouseDown);
  attachedTarget.removeEventListener('mouseup', onMouseUp);
  attachedTarget.removeEventListener('wheel', onWheel);
  attachedTarget.removeEventListener('blur', onBlur);
  attachedTarget = null;
  resetInput();
}
