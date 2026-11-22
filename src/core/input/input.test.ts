import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { INPUT_DEADZONE } from '../config';
import {
  applyRadialDeadzone,
  attachInput,
  detachInput,
  normalizeAxis,
  readInput,
  resetInput,
  setGamepadSource,
  type GamepadLike,
  type InputEventTarget,
} from './input';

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

  it('Shift and gamepad RT produce identical run states', () => {
    dispatchKey(target, 'keydown', 'ShiftLeft');
    const kb = readInput();
    detachInput();
    resetInput();

    setGamepadSource(() => [fakeGamepad([], [0, 0, 0, 0, 0, 0, 0, { value: 1 }])]); // index 7 = RT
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

  it('Escape and Start both trigger pause with edge semantics', () => {
    dispatchKey(target, 'keydown', 'Escape');
    const kb = readInput();
    expect(kb.pause.pressed).toBe(true);
    detachInput();
    resetInput();

    setGamepadSource(() => [fakeGamepad([], [0, 0, 0, 0, 0, 0, 0, 0, 0, { pressed: true }])]); // index 9
    const gp = readInput();
    expect(gp.pause.pressed).toBe(true);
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
});
