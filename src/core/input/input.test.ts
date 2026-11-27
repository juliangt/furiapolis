import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { INPUT_DEADZONE, KEYBOARD_MAP } from '../config';
import {
  applyRadialDeadzone,
  attachInput,
  detachInput,
  isActionHeld,
  normalizeAxis,
  readInput,
  resetInput,
  setGamepadSource,
  suppressActionEdge,
  type GamepadLike,
  type InputEventTarget,
} from './input';
import { setMouseGateSource } from './mouseGate';

/** Builds a fake standard-mapping Gamepad (never a real device). */
function fakeGamepad(
  axes: number[],
  buttons: (number | { pressed?: boolean; value?: number })[],
): GamepadLike {
  return {
    index: 0,
    axes,
    buttons: buttons.map((b) =>
      typeof b === 'number' ? { pressed: false, value: 0 } : { pressed: b.pressed ?? false, value: b.value ?? 0 },
    ),
  };
}

/** Dispatches a synthetic key event on a plain EventTarget. */
function dispatchKey(target: InputEventTarget, type: 'keydown' | 'keyup', code: string): void {
  const event = new Event(type);
  (event as unknown as { code: string }).code = code;
  target.dispatchEvent(event);
}

function dispatchMouse(target: InputEventTarget, type: 'mousedown' | 'mouseup', button: number): void {
  const event = new Event(type);
  (event as unknown as { button: number }).button = button;
  target.dispatchEvent(event);
}

describe('input analog helpers', () => {
  it('normalizes raw axis values into the signed [-1, 1] range', () => {
    expect(normalizeAxis(1.5)).toBe(1);
    expect(normalizeAxis(-3)).toBe(-1);
    expect(normalizeAxis(0.75)).toBe(0.75);
    expect(normalizeAxis(-0.25)).toBe(-0.25);
  });

  it('reads a deadzone stick as zero and clamps full deflection', () => {
    expect(applyRadialDeadzone(0.1, 0.1).x).toBe(0);
    expect(applyRadialDeadzone(0.1, 0.1).y).toBe(0);
    expect(applyRadialDeadzone(0, -1)).toEqual({ x: 0, y: -1 });
    // Out-of-range raw values are clamped: direction preserved, magnitude <= 1.
    const clamped = applyRadialDeadzone(2, -2);
    expect(clamped.y).toBeCloseTo(-Math.SQRT1_2);
    expect(Math.hypot(clamped.x, clamped.y)).toBeCloseTo(1);
  });

  it('re-enters smoothly just above the deadzone threshold', () => {
    const dz = INPUT_DEADZONE;
    const justAbove = applyRadialDeadzone(dz + 0.01, 0);
    expect(justAbove.x).toBeGreaterThan(0);
    expect(justAbove.x).toBeLessThan(0.05); // no step: near-zero output
    const full = applyRadialDeadzone(1, 0);
    expect(full.x).toBeCloseTo(1);
  });
});

describe('button edge detection', () => {
  beforeEach(() => {
    resetInput();
    setGamepadSource(() => []);
  });

  afterEach(() => {
    setGamepadSource(null);
  });

  it('reports pressed only on the first frame and held while down', () => {
    setGamepadSource(() => [fakeGamepad([], [{ pressed: true }])]); // button 0 = jump

    const first = readInput();
    expect(first.jump.pressed).toBe(true);
    expect(first.jump.held).toBe(true);

    const second = readInput();
    expect(second.jump.pressed).toBe(false);
    expect(second.jump.held).toBe(true);

    setGamepadSource(() => [fakeGamepad([], [])]);
    const released = readInput();
    expect(released.jump.pressed).toBe(false);
    expect(released.jump.held).toBe(false);
  });

  it('fires pressed again after release and re-press', () => {
    setGamepadSource(() => [fakeGamepad([], [0, 0, { pressed: true }])]); // button 2 = interact
    readInput();
    setGamepadSource(() => [fakeGamepad([], [])]);
    readInput();
    setGamepadSource(() => [fakeGamepad([], [0, 0, { pressed: true }])]);

    expect(readInput().interact.pressed).toBe(true);
  });

  it('treats an analog trigger above threshold as held (absorb via LT)', () => {
    setGamepadSource(() => [fakeGamepad([], [0, 0, 0, 0, 0, 0, { value: 0.9 }])]); // index 6 = LT
    const snapshot = readInput();
    expect(snapshot.absorb.held).toBe(true);
    expect(snapshot.absorb.pressed).toBe(true);
  });

  it('RT holds inject without triggering run (D-05)', () => {
    setGamepadSource(() => [fakeGamepad([], [0, 0, 0, 0, 0, 0, 0, { value: 1 }])]); // index 7 = RT
    const snapshot = readInput();
    expect(snapshot.inject.held).toBe(true);
    expect(snapshot.run.held).toBe(false);
    expect(snapshot.run.pressed).toBe(false);
  });

  it('B holds run (D-05)', () => {
    setGamepadSource(() => [fakeGamepad([], [0, { pressed: true }])]); // index 1 = B
    const snapshot = readInput();
    expect(snapshot.run.held).toBe(true);
    expect(snapshot.inject.held).toBe(false);
  });

  it('B and RT act independently when held together (D-05)', () => {
    setGamepadSource(() => [
      fakeGamepad([], [0, { pressed: true }, 0, 0, 0, 0, 0, { value: 1 }]),
    ]); // index 1 = B, index 7 = RT
    const snapshot = readInput();
    expect(snapshot.run.held).toBe(true);
    expect(snapshot.inject.held).toBe(true);
    expect(snapshot.jump.held).toBe(false);
  });
});

describe('keyboard and gamepad equivalence', () => {
  let target: InputEventTarget;

  beforeEach(() => {
    resetInput();
    setGamepadSource(() => []);
    target = new EventTarget() as InputEventTarget;
    attachInput(target);
  });

  afterEach(() => {
    detachInput();
    setGamepadSource(null);
  });

  it('Space and gamepad A produce identical jump states', () => {
    dispatchKey(target, 'keydown', 'Space');
    const kb = readInput();
    detachInput();
    resetInput();

    setGamepadSource(() => [fakeGamepad([], [{ pressed: true }])]);
    const gp = readInput();

    expect(kb.jump).toEqual(gp.jump);
    expect(kb.jump.pressed).toBe(true);
  });

  it('Shift and gamepad B produce identical run states (D-05)', () => {
    dispatchKey(target, 'keydown', 'ShiftLeft');
    const kb = readInput();
    detachInput();
    resetInput();

    setGamepadSource(() => [fakeGamepad([], [0, { pressed: true }])]); // index 1 = B
    const gp = readInput();

    expect(kb.run).toEqual(gp.run);
    expect(kb.run.held).toBe(true);
  });

  it('WASD keys and left stick forward produce the same move vector', () => {
    dispatchKey(target, 'keydown', 'KeyW');
    const kb = readInput();
    detachInput();
    resetInput();

    setGamepadSource(() => [fakeGamepad([0, -1], [])]); // stick pushed up
    const gp = readInput();

    expect(kb.move).toEqual(gp.move);
    expect(gp.move.y).toBe(1);
    expect(gp.move.x).toBe(0);
  });

  it('Escape triggers pause with edge semantics; gamepad Start is NOT a raw pause (owned by the HUD intent poll, issue #21)', () => {
    dispatchKey(target, 'keydown', 'Escape');
    const kb = readInput();
    expect(kb.pause.pressed).toBe(true);
    detachInput();
    resetInput();

    // Gamepad Start (index 9) must NOT surface as a raw `pause` edge: the
    // HUD's UI-intent poll owns gamepad pause (with modal-ownership guards).
    // Feeding it to both consumers double-toggled the phase on one press.
    setGamepadSource(() => [fakeGamepad([], [0, 0, 0, 0, 0, 0, 0, 0, 0, { pressed: true }])]); // index 9
    const gp = readInput();
    expect(gp.pause.pressed).toBe(false);
    expect(gp.pause.held).toBe(false);
    expect(readInput().pause.pressed).toBe(false);
  });

  it('mouse LMB and gamepad LT both hold absorb', () => {
    dispatchMouse(target, 'mousedown', 0);
    const kb = readInput();
    detachInput();
    resetInput();

    setGamepadSource(() => [fakeGamepad([], [0, 0, 0, 0, 0, 0, { value: 1 }])]);
    const gp = readInput();

    expect(kb.absorb).toEqual(gp.absorb);
    expect(kb.absorb.held).toBe(true);
  });

  it('clears keyboard state on blur so keys do not stick', () => {
    dispatchKey(target, 'keydown', 'KeyW');
    target.dispatchEvent(new Event('blur'));
    const snapshot = readInput();
    expect(snapshot.move).toEqual({ x: 0, y: 0 });
  });

  it('KeyX and D-pad ↑ both press discardSample with edge semantics (RF-058)', () => {
    attachInput(target);
    dispatchKey(target, 'keydown', 'KeyX');
    const kb = readInput();
    expect(kb.discardSample.pressed).toBe(true);
    expect(readInput().discardSample.pressed).toBe(false); // edge only
    dispatchKey(target, 'keyup', 'KeyX');
    detachInput();
    resetInput();

    // D-pad ↑ = button 12 (standard mapping, SPEC 06 §3).
    const pad = Array.from({ length: 12 }, () => 0 as const);
    setGamepadSource(() => [fakeGamepad([], [...pad, { pressed: true }])]);
    const gp = readInput();
    expect(gp.discardSample.pressed).toBe(true);
    expect(readInput().discardSample.pressed).toBe(false);
    detachInput();
    resetInput();
  });
});

/** Dispatches a synthetic wheel event on a plain EventTarget. */
function dispatchWheel(target: InputEventTarget, deltaY: number, deltaMode = 0): void {
  const event = new Event('wheel');
  (event as unknown as { deltaY: number; deltaMode: number }).deltaY = deltaY;
  (event as unknown as { deltaY: number; deltaMode: number }).deltaMode = deltaMode;
  target.dispatchEvent(event);
}

describe('keyboard slot picks (issue #70: Z / C / B, was 1/2/3)', () => {
  let target: InputEventTarget;
  beforeEach(() => {
    target = new EventTarget();
    attachInput(target);
  });
  afterEach(() => {
    detachInput();
    resetInput();
    setGamepadSource(null);
  });

  it('Digit1 / Digit2 / Digit3 select slots 0 / 1 / 2 with edge semantics', () => {
    dispatchKey(target, 'keydown', 'Digit1');
    expect(readInput().slot).toEqual({ pressed: true, index: 0 });
    dispatchKey(target, 'keyup', 'Digit1');
    expect(readInput().slot).toEqual({ pressed: false, index: null });

    dispatchKey(target, 'keydown', 'Digit2');
    expect(readInput().slot).toEqual({ pressed: true, index: 1 });
    dispatchKey(target, 'keyup', 'Digit2');

    dispatchKey(target, 'keydown', 'Digit3');
    expect(readInput().slot).toEqual({ pressed: true, index: 2 });
    dispatchKey(target, 'keyup', 'Digit3');
  });

  it('holding a slot key does not re-fire after the first poll', () => {
    dispatchKey(target, 'keydown', 'Digit1');
    expect(readInput().slot.pressed).toBe(true);
    expect(readInput().slot.pressed).toBe(false);
  });
});

describe('wheel slot cycling (SPEC 03 §2 / RF-018)', () => {
  let target: InputEventTarget;
  beforeEach(() => {
    target = new EventTarget();
    attachInput(target);
  });
  afterEach(() => {
    detachInput();
    resetInput();
    setGamepadSource(null);
  });

  it('scroll down advances the active slot (wraps mod 3)', () => {
    dispatchWheel(target, 120);
    expect(readInput().slot).toEqual({ pressed: true, index: 1 });
    dispatchWheel(target, 120);
    expect(readInput().slot).toEqual({ pressed: true, index: 2 });
    dispatchWheel(target, 120);
    expect(readInput().slot).toEqual({ pressed: true, index: 0 });
  });

  it('scroll up goes to the previous slot (wraps to 2 from 0)', () => {
    dispatchWheel(target, -120);
    expect(readInput().slot).toEqual({ pressed: true, index: 2 });
  });

  it('one notch per frame: two wheel events cycle one step per frame', () => {
    // Real browsers fire one `wheel` event per notch, even for fast scrolls.
    dispatchWheel(target, 120);
    dispatchWheel(target, 120);
    expect(readInput().slot.index).toBe(1);
    // The second accumulated notch fires on the next poll.
    expect(readInput().slot.index).toBe(2);
    expect(readInput().slot.pressed).toBe(false);
  });

  it('sub-threshold wheel deltas do not cycle', () => {
    dispatchWheel(target, 0);
    expect(readInput().slot).toEqual({ pressed: false, index: null });
  });

  it('non-pixel deltaMode wheel events are ignored', () => {
    dispatchWheel(target, 120, 1);
    expect(readInput().slot).toEqual({ pressed: false, index: null });
  });
});

describe('suppressActionEdge (issue #98: modal consumes ESC)', () => {
  const target: InputEventTarget = new EventTarget();

  beforeEach(() => {
    resetInput();
    setGamepadSource(() => []);
    attachInput(target);
  });

  afterEach(() => {
    detachInput();
    setGamepadSource(null);
  });

  it('swallows the pending pause edge so a modal ESC does not also pause', () => {
    dispatchKey(target, 'keydown', 'Escape');
    // The modal layer consumes the key before the next frame poll.
    suppressActionEdge('pause');
    expect(readInput().pause.pressed).toBe(false);
    expect(readInput().pause.held).toBe(true); // still held, no edge
    // Releasing and pressing again works normally afterwards.
    dispatchKey(target, 'keyup', 'Escape');
    readInput();
    dispatchKey(target, 'keydown', 'Escape');
    expect(readInput().pause.pressed).toBe(true);
  });

  it('does not affect other actions with pending press edges', () => {
    dispatchKey(target, 'keydown', 'Escape');
    dispatchKey(target, 'keydown', 'KeyQ');
    suppressActionEdge('pause');
    const snapshot = readInput();
    expect(snapshot.pause.pressed).toBe(false);
    expect(snapshot.invertPhase.pressed).toBe(true);
  });

  it('without suppression the ESC keydown still produces the pause edge', () => {
    dispatchKey(target, 'keydown', 'Escape');
    expect(readInput().pause.pressed).toBe(true);
  });

  // Regression (#98 review): DOM listener registration order on `window`
  // decides whether the modal handler runs BEFORE the raw `keydown` was
  // recorded in `keysDown`. Suppression must work in that order too.
  it('swallows the edge even when called before the keydown is recorded', () => {
    // Modal handler runs first (raw key not yet in `keysDown`).
    suppressActionEdge('pause');
    dispatchKey(target, 'keydown', 'Escape');
    const snapshot = readInput();
    expect(snapshot.pause.pressed).toBe(false);
    expect(snapshot.pause.held).toBe(true); // key recorded, but no edge
    // The stale `prevHeld = true` clears naturally on keyup.
    dispatchKey(target, 'keyup', 'Escape');
    readInput();
    dispatchKey(target, 'keydown', 'Escape');
    expect(readInput().pause.pressed).toBe(true);
  });
});

describe('absorb/inject keyboard alternates (issue #178)', () => {
  let target: InputEventTarget;

  beforeEach(() => {
    resetInput();
    setGamepadSource(() => []);
    setMouseGateSource(() => false); // mouse gameplay input disabled
    target = new EventTarget() as InputEventTarget;
    attachInput(target);
  });

  afterEach(() => {
    detachInput();
    setGamepadSource(null);
    setMouseGateSource(null);
  });

  it('KeyZ holds absorb in the readInput() snapshot with edge semantics', () => {
    dispatchKey(target, 'keydown', 'KeyZ');
    const first = readInput();
    expect(first.absorb.held).toBe(true);
    expect(first.absorb.pressed).toBe(true);

    const second = readInput();
    expect(second.absorb.held).toBe(true);
    expect(second.absorb.pressed).toBe(false);

    dispatchKey(target, 'keyup', 'KeyZ');
    const released = readInput();
    expect(released.absorb.held).toBe(false);
    expect(released.absorb.pressed).toBe(false);
  });

  it('KeyC holds inject in the readInput() snapshot with edge semantics', () => {
    dispatchKey(target, 'keydown', 'KeyC');
    const first = readInput();
    expect(first.inject.held).toBe(true);
    expect(first.inject.pressed).toBe(true);

    const second = readInput();
    expect(second.inject.held).toBe(true);
    expect(second.inject.pressed).toBe(false);

    dispatchKey(target, 'keyup', 'KeyC');
    expect(readInput().inject.held).toBe(false);
  });

  it('works while the gameplay mouse gate is disabled (independent channel)', () => {
    dispatchKey(target, 'keydown', 'KeyZ');
    dispatchKey(target, 'keydown', 'KeyC');
    const snapshot = readInput();
    expect(snapshot.absorb.held).toBe(true);
    expect(snapshot.inject.held).toBe(true);
    expect(isActionHeld('absorb')).toBe(true);
    expect(isActionHeld('inject')).toBe(true);
  });

  it('isActionHeld sees the keys without consuming readInput() edges', () => {
    dispatchKey(target, 'keydown', 'KeyZ');
    expect(isActionHeld('absorb')).toBe(true);
    // Edge history untouched: the first readInput() still reports pressed.
    expect(readInput().absorb.pressed).toBe(true);

    dispatchKey(target, 'keydown', 'KeyC');
    expect(isActionHeld('inject')).toBe(true);
    expect(readInput().inject.pressed).toBe(true);
  });

  it('Z / C do not collide with any other keyboard action binding', () => {
    const taken = new Map<string, string>();
    for (const [action, codes] of Object.entries(KEYBOARD_MAP)) {
      for (const code of codes) taken.set(code, action);
    }
    expect(taken.get('KeyZ')).toBe('absorb');
    expect(taken.get('KeyC')).toBe('inject');
  });

  it('Z / C are not slot keys and do not fire slot selection', () => {
    dispatchKey(target, 'keydown', 'KeyZ');
    dispatchKey(target, 'keydown', 'KeyC');
    const snapshot = readInput();
    expect(snapshot.slot).toEqual({ pressed: false, index: null });
  });
});
