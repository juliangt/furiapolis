/**
 * core/input — camera orbit input (SPEC 06 §2.1, esquema D-04 implementado).
 *
 * Collects per-frame orbit deltas for the orbital third-person camera:
 * - Pointer-lock mode (primary): `movementX/Y` from plain mouse moves, no
 *   buttons involved. Absorb (LMB) / Inject (RMB) never move the camera.
 * - Fallback (no pointer lock): middle-button (wheel) drag only; buttons 0
 *   and 2 never orbit.
 * - Right-stick axes in [-1, 1] (camera converts to rad/s).
 *
 * The delta accumulation lives in the pure `OrbitAccumulator` below so the
 * button filter and sensitivity inputs are unit-testable without DOM; this
 * module only wires the accumulator to real events. Like `input.ts`, raw
 * DOM/gamepad access stays inside `core/input`; consumers poll
 * `readOrbitInput()` once per frame.
 */
import { GAMEPAD_RIGHT_STICK } from '../config';
import { isMouseInputEnabled } from './mouseGate';
import { applyRadialDeadzone, readGamepads, type InputEventTarget } from './input';

/** Per-frame orbit deltas returned by `readOrbitInput()`. */
export interface OrbitDelta {
  /** Pointer delta on x, in px (0 when idle). Sensitivity is applied by the camera. */
  pointerDX: number;
  /** Pointer delta on y, in px (0 when idle). */
  pointerDY: number;
  /** Right-stick x axis in [-1, 1] (radial deadzone applied). */
  stickX: number;
  /** Right-stick y axis in [-1, 1] (positive = stick down). */
  stickY: number;
}

/** Structural subset of `PointerEvent` so tests can pass plain objects. */
export interface PointerLikeEvent extends Event {
  button: number;
  buttons: number;
  clientX: number;
  clientY: number;
  movementX: number;
  movementY: number;
}

/**
 * Pure pointer-delta accumulator (no DOM). Button mask semantics:
 * bit 0 = primary (absorb), bit 1 = middle, bit 2 = secondary (inject).
 */
export interface OrbitAccumulator {
  /** Pointer-lock active: deltas come from `movementX/Y` on every move. */
  locked: boolean;
  /** Buttons currently held (bitmask); only read while unlocked. */
  buttons: number;
  pendingDX: number;
  pendingDY: number;
  /** Fallback position when `movementX/Y` is unavailable (synthetic events). */
  lastClientX: number;
  lastClientY: number;
  hasLastClient: boolean;
}

/** Middle button bit of a `buttons`/`button` mask (the drag fallback). */
export const ORBIT_DRAG_MIDDLE_BUTTON = 1 << 1;

export function createOrbitAccumulator(): OrbitAccumulator {
  return {
    locked: false,
    buttons: 0,
    pendingDX: 0,
    pendingDY: 0,
    lastClientX: 0,
    lastClientY: 0,
    hasLastClient: false,
  };
}

/**
 * Fallback drag gate: the middle button must be the ONLY game-relevant
 * button held. LMB (0) and RMB (2) are Absorb/Inject and must never orbit,
 * even while dragged.
 */
export function isOrbitDragActive(accumulator: Pick<OrbitAccumulator, 'locked' | 'buttons'>): boolean {
  if (accumulator.locked) return true;
  const hasMiddle = (accumulator.buttons & ORBIT_DRAG_MIDDLE_BUTTON) !== 0;
  // Only the Diapasón buttons (0/2) are forbidden; other auxiliary buttons
  // do not matter for orbit.
  const forbiddenMask = (1 << 0) | (1 << 2);
  const hasForbidden = (accumulator.buttons & forbiddenMask) !== 0;
  return hasMiddle && !hasForbidden;
}

export function orbitPointerDown(accumulator: OrbitAccumulator, event: PointerLikeEvent): void {
  accumulator.buttons |= 1 << event.button;
  accumulator.lastClientX = event.clientX;
  accumulator.lastClientY = event.clientY;
  accumulator.hasLastClient = true;
}

export function orbitPointerUp(accumulator: OrbitAccumulator, event: PointerLikeEvent): void {
  accumulator.buttons &= ~(1 << event.button);
  accumulator.hasLastClient = false;
}

export function orbitPointerMove(accumulator: OrbitAccumulator, event: PointerLikeEvent): void {
  if (!isOrbitDragActive(accumulator)) {
    // Keep the fallback anchor fresh so a later drag starts from here.
    accumulator.lastClientX = event.clientX;
    accumulator.lastClientY = event.clientY;
    accumulator.hasLastClient = true;
    return;
  }
  // `movementX/Y` is the standard path; fall back to client-coordinate deltas
  // for synthetic events (tests) or browsers without the fields. While
  // pointer-locked, `movementX/Y` is the only meaningful source.
  const dx = event.movementX ?? 0;
  const dy = event.movementY ?? 0;
  if (dx !== 0 || dy !== 0) {
    accumulator.pendingDX += dx;
    accumulator.pendingDY += dy;
  } else if (accumulator.hasLastClient && !accumulator.locked) {
    accumulator.pendingDX += event.clientX - accumulator.lastClientX;
    accumulator.pendingDY += event.clientY - accumulator.lastClientY;
  }
  accumulator.lastClientX = event.clientX;
  accumulator.lastClientY = event.clientY;
  accumulator.hasLastClient = true;
}

export function orbitConsumeDelta(accumulator: OrbitAccumulator): { dx: number; dy: number } {
  const delta = { dx: accumulator.pendingDX, dy: accumulator.pendingDY };
  accumulator.pendingDX = 0;
  accumulator.pendingDY = 0;
  return delta;
}

// Module state ---------------------------------------------------------------

const accumulator = createOrbitAccumulator();
let attachedTarget: InputEventTarget | null = null;

/**
 * Switches the orbit source between pointer-lock mouse-look and middle-drag
 * fallback. Called by the pointer-lock manager on lock change.
 */
export function setOrbitPointerLocked(locked: boolean): void {
  accumulator.locked = locked;
  // A mode switch must not inject a stale drag delta.
  accumulator.pendingDX = 0;
  accumulator.pendingDY = 0;
  accumulator.buttons = 0;
  accumulator.hasLastClient = false;
}

// Device readers -------------------------------------------------------------

// Gameplay mouse gate (issue #163): while disabled, pointer events are
// ignored outright (no button tracking, no drag fallback, no deltas) and the
// accumulator is dropped clean. The right stick below is NOT gated — the
// gate covers mouse input only.

function onPointerDown(event: Event): void {
  if (!isMouseInputEnabled()) return;
  orbitPointerDown(accumulator, event as PointerLikeEvent);
}

function onPointerUp(event: Event): void {
  if (!isMouseInputEnabled()) return;
  orbitPointerUp(accumulator, event as PointerLikeEvent);
}

function onPointerMove(event: Event): void {
  if (!isMouseInputEnabled()) return;
  orbitPointerMove(accumulator, event as PointerLikeEvent);
}

function onOrbitBlur(): void {
  accumulator.buttons = 0;
  accumulator.hasLastClient = false;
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

/** Polls pointer + right-stick deltas; resets the accumulator. Once per frame. */
export function readOrbitInput(): OrbitDelta {
  const stick = readRightStick();
  // Gameplay mouse gate (issue #163): pointer deltas read as zero while the
  // Mouse setting is off, discarding any stale accumulated drag (a toggle
  // mid-drag can never inject motion).
  if (!isMouseInputEnabled()) {
    accumulator.pendingDX = 0;
    accumulator.pendingDY = 0;
    return { pointerDX: 0, pointerDY: 0, stickX: stick.x, stickY: stick.y };
  }
  const delta = orbitConsumeDelta(accumulator);
  return {
    pointerDX: delta.dx,
    pointerDY: delta.dy,
    stickX: stick.x,
    stickY: stick.y,
  };
}

// Aim pointer reader — REMOVED (issue #178 deliverable 4): the mouse-driven
// reticle aim movement was reverted in favor of the reticle magnet mode
// (`core/systems/reticleMagnetMath`); the aim ray no longer depends on any
// pointer delta.

/** Clears drag state and accumulators (tests, scene teardown). */
export function resetOrbitInput(): void {
  accumulator.buttons = 0;
  accumulator.pendingDX = 0;
  accumulator.pendingDY = 0;
  accumulator.hasLastClient = false;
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
  setOrbitPointerLocked(false);
}
