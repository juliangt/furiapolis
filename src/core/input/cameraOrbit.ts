/**
 * core/input — camera orbit input (SPEC 06 §2).
 *
 * Collects per-frame orbit deltas for the orbital third-person camera:
 * - Mouse drag deltas in pixels (sensitivity is applied by the camera, not here).
 * - Right-stick axes in [-1, 1] (camera converts to rad/s).
 *
 * Like `input.ts`, raw DOM/gamepad access stays inside `core/input`; consumers
 * poll `readOrbitInput()` once per frame.
 */
import { GAMEPAD_RIGHT_STICK } from '../config';
import { applyRadialDeadzone, readGamepads, type InputEventTarget } from './input';

/** Per-frame orbit deltas returned by `readOrbitInput()`. */
export interface OrbitDelta {
  /** Pointer drag delta on x, in px (0 when not dragging). */
  pointerDX: number;
  /** Pointer drag delta on y, in px (0 when not dragging). */
  pointerDY: number;
  /** Right-stick x axis in [-1, 1] (radial deadzone applied). */
  stickX: number;
  /** Right-stick y axis in [-1, 1] (positive = stick down). */
  stickY: number;
}

/** Structural subset of `PointerEvent` so tests can pass plain objects. */
export interface PointerLikeEvent extends Event {
  button: number;
  clientX: number;
  clientY: number;
  movementX: number;
  movementY: number;
}

// Module state --------------------------------------------------------------

let attachedTarget: InputEventTarget | null = null;
/** Buttons currently held on the pointer; deltas only count while non-empty. */
let pointerButtons = 0;
/** Accumulated drag deltas since the last `readOrbitInput()` call. */
let pendingDX = 0;
let pendingDY = 0;
/** Fallback position when `movementX/Y` is unavailable. */
let lastClientX = 0;
let lastClientY = 0;
let hasLastClient = false;

// Device readers ------------------------------------------------------------

function onPointerDown(event: Event): void {
  const e = event as PointerLikeEvent;
  pointerButtons |= 1 << e.button;
  lastClientX = e.clientX;
  lastClientY = e.clientY;
  hasLastClient = true;
}

function onPointerUp(event: Event): void {
  const e = event as PointerLikeEvent;
  pointerButtons &= ~(1 << e.button);
  hasLastClient = false;
}

function onPointerMove(event: Event): void {
  if (pointerButtons === 0) return;
  const e = event as PointerLikeEvent;
  // `movementX/Y` is the standard path; fall back to client-coordinate deltas
  // for synthetic events (tests) or browsers without the fields.
  const dx = e.movementX ?? 0;
  const dy = e.movementY ?? 0;
  if (dx !== 0 || dy !== 0) {
    pendingDX += dx;
    pendingDY += dy;
  } else if (hasLastClient) {
    pendingDX += e.clientX - lastClientX;
    pendingDY += e.clientY - lastClientY;
  }
  lastClientX = e.clientX;
  lastClientY = e.clientY;
  hasLastClient = true;
}

function onOrbitBlur(): void {
  pointerButtons = 0;
  hasLastClient = false;
}

function readRightStick(): { x: number; y: number } {
  for (const pad of readGamepads()) {
    if (!pad) continue;
    const rawX = pad.axes[GAMEPAD_RIGHT_STICK.xAxis] ?? 0;
    const rawY = pad.axes[GAMEPAD_RIGHT_STICK.yAxis] ?? 0;
    // Same deadzone/remap as the movement stick for consistent feel.
    return applyRadialDeadzone(rawX, -rawY);
  }
  return { x: 0, y: 0 };
}

// Snapshot ------------------------------------------------------------------

/** Polls drag + right-stick deltas; resets the accumulator. Once per frame. */
export function readOrbitInput(): OrbitDelta {
  const stick = readRightStick();
  const delta: OrbitDelta = {
    pointerDX: pendingDX,
    pointerDY: pendingDY,
    stickX: stick.x,
    stickY: stick.y,
  };
  pendingDX = 0;
  pendingDY = 0;
  return delta;
}

/** Clears drag state and accumulators (tests, scene teardown). */
export function resetOrbitInput(): void {
  pointerButtons = 0;
  pendingDX = 0;
  pendingDY = 0;
  hasLastClient = false;
}

/** Starts listening on `target` (typically `window`). Idempotent per target. */
export function attachOrbitInput(target: InputEventTarget): void {
  if (attachedTarget === target) return;
  if (attachedTarget) detachOrbitInput();
  target.addEventListener('pointerdown', onPointerDown);
  target.addEventListener('pointermove', onPointerMove);
  target.addEventListener('pointerup', onPointerUp);
  target.addEventListener('blur', onOrbitBlur);
  attachedTarget = target;
}

/** Stops listening and clears drag state. */
export function detachOrbitInput(): void {
  if (!attachedTarget) return;
  attachedTarget.removeEventListener('pointerdown', onPointerDown);
  attachedTarget.removeEventListener('pointermove', onPointerMove);
  attachedTarget.removeEventListener('pointerup', onPointerUp);
  attachedTarget.removeEventListener('blur', onOrbitBlur);
  attachedTarget = null;
  resetOrbitInput();
}
