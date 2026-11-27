import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ORBIT_DRAG_MIDDLE_BUTTON,
  attachOrbitInput,
  createOrbitAccumulator,
  detachOrbitInput,
  isOrbitDragActive,
  orbitConsumeDelta,
  orbitPointerDown,
  orbitPointerMove,
  orbitPointerUp,
  readOrbitInput,
  resetOrbitInput,
  aimPointerMove,
  readAimPointerDelta,
  resetAimPointerDelta,
  setOrbitPointerLocked,
  type OrbitAccumulator,
  type PointerLikeEvent,
} from './cameraOrbit';
import { setMouseGateSource } from './mouseGate';
import { setGamepadSource } from './input';

/** Builds a synthetic pointer event (no DOM required). */
function pointerEvent(overrides: Partial<PointerLikeEvent> = {}): PointerLikeEvent {
  return {
    button: 0,
    buttons: 0,
    clientX: 0,
    clientY: 0,
    movementX: 0,
    movementY: 0,
    ...overrides,
  } as PointerLikeEvent;
}

describe('orbit accumulator — pure logic', () => {
  it('locked mode accumulates movement deltas regardless of buttons', () => {
    const acc = createOrbitAccumulator();
    acc.locked = true;
    orbitPointerMove(acc, pointerEvent({ movementX: 5, movementY: -3 }));
    orbitPointerMove(acc, pointerEvent({ movementX: 2, movementY: 1 }));
    expect(orbitConsumeDelta(acc)).toEqual({ dx: 7, dy: -2 });
    // Consuming resets the accumulator.
    expect(orbitConsumeDelta(acc)).toEqual({ dx: 0, dy: 0 });
  });

  it('locked mode ignores buttons entirely (absorb/inject never orbit)', () => {
    const acc = createOrbitAccumulator();
    acc.locked = true;
    orbitPointerDown(acc, pointerEvent({ button: 0 }));
    orbitPointerMove(acc, pointerEvent({ buttons: 1, movementX: 10, movementY: 10 }));
    expect(acc.pendingDX).toBe(10);
  });

  it('unlocked mode ignores LMB and RMB drags', () => {
    const acc = createOrbitAccumulator();
    for (const button of [0, 2]) {
      orbitPointerDown(acc, pointerEvent({ button, buttons: 1 << button }));
      orbitPointerMove(acc, pointerEvent({ movementX: 10, movementY: 10 }));
      expect(acc.pendingDX).toBe(0);
      expect(acc.pendingDY).toBe(0);
      orbitPointerUp(acc, pointerEvent({ button, buttons: 0 }));
    }
  });

  it('unlocked mode orbits only on middle-button drag', () => {
    const acc = createOrbitAccumulator();
    orbitPointerDown(acc, pointerEvent({ button: 1, buttons: ORBIT_DRAG_MIDDLE_BUTTON }));
    orbitPointerMove(acc, pointerEvent({ movementX: 4, movementY: -6 }));
    expect(orbitConsumeDelta(acc)).toEqual({ dx: 4, dy: -6 });
    orbitPointerUp(acc, pointerEvent({ button: 1, buttons: 0 }));
    orbitPointerMove(acc, pointerEvent({ movementX: 9, movementY: 9 }));
    expect(orbitConsumeDelta(acc)).toEqual({ dx: 0, dy: 0 });
  });

  it('middle drag stops orbiting while an absorb button is also held', () => {
    const acc = createOrbitAccumulator();
    orbitPointerDown(acc, pointerEvent({ button: 0 }));
    orbitPointerDown(acc, pointerEvent({ button: 1 }));
    orbitPointerMove(acc, pointerEvent({ movementX: 5, movementY: 5 }));
    expect(orbitConsumeDelta(acc)).toEqual({ dx: 0, dy: 0 });
  });

  it('falls back to client-coordinate deltas for synthetic events', () => {
    const acc = createOrbitAccumulator();
    orbitPointerDown(acc, pointerEvent({ button: 1, clientX: 100, clientY: 100 }));
    orbitPointerMove(acc, pointerEvent({ clientX: 110, clientY: 90 }));
    expect(orbitConsumeDelta(acc)).toEqual({ dx: 10, dy: -10 });
  });

  it('locked mode does not use client-coordinate fallback', () => {
    const acc = createOrbitAccumulator();
    acc.locked = true;
    orbitPointerDown(acc, pointerEvent({ button: 1, clientX: 100, clientY: 100 }));
    orbitPointerMove(acc, pointerEvent({ clientX: 110, clientY: 90 }));
    expect(orbitConsumeDelta(acc)).toEqual({ dx: 0, dy: 0 });
  });

  it('isOrbitDragActive switches source with the lock', () => {
    const acc: Pick<OrbitAccumulator, 'locked' | 'buttons'> = { locked: false, buttons: 0 };
    expect(isOrbitDragActive(acc)).toBe(false);
    acc.buttons = ORBIT_DRAG_MIDDLE_BUTTON;
    expect(isOrbitDragActive(acc)).toBe(true);
    acc.locked = true;
    acc.buttons = 0;
    expect(isOrbitDragActive(acc)).toBe(true);
  });
});

describe('orbit input DOM wiring', () => {
  let target: EventTarget;

  beforeEach(() => {
    target = new EventTarget();
    setGamepadSource(() => []);
    attachOrbitInput(target as never);
    resetOrbitInput();
  });

  afterEach(() => {
    detachOrbitInput();
    setGamepadSource(null);
  });

  function dispatch(type: string, init: Record<string, number>): void {
    const event = new Event(type);
    Object.assign(event, init);
    target.dispatchEvent(event);
  }

  it('readOrbitInput returns pointer deltas and zeroes the accumulator', () => {
    setOrbitPointerLocked(true);
    dispatch('pointermove', { movementX: 6, movementY: -2 });
    const delta = readOrbitInput();
    expect(delta.pointerDX).toBe(6);
    expect(delta.pointerDY).toBe(-2);
    expect(delta.stickX).toBe(0);
    expect(readOrbitInput().pointerDX).toBe(0);
  });

  it('mode switch clears stale drag deltas', () => {
    dispatch('pointerdown', { button: 1, buttons: 2, clientX: 0, clientY: 0 });
    dispatch('pointermove', { movementX: 3, movementY: 3 });
    setOrbitPointerLocked(true);
    expect(readOrbitInput().pointerDX).toBe(0);
  });

  it('blur clears held buttons', () => {
    dispatch('pointerdown', { button: 1, buttons: 2, clientX: 0, clientY: 0 });
    dispatch('blur', {});
    dispatch('pointermove', { movementX: 5, movementY: 5 });
    expect(readOrbitInput().pointerDX).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Raw aim pointer reader (issue #178)
// ---------------------------------------------------------------------------

describe('aim pointer reader — raw deltas, not gated', () => {
  let target: EventTarget;

  beforeEach(() => {
    target = new EventTarget();
    setGamepadSource(() => []);
    attachOrbitInput(target as never);
    resetOrbitInput();
    resetAimPointerDelta();
  });

  afterEach(() => {
    detachOrbitInput();
    setGamepadSource(null);
    setMouseGateSource(null);
  });

  function dispatch(type: string, init: Record<string, number>): void {
    const event = new Event(type);
    Object.assign(event, init);
    target.dispatchEvent(event);
  }

  it('accumulates raw movement deltas and resets after reading', () => {
    setMouseGateSource(() => true);
    dispatch('pointermove', { movementX: 4, movementY: 8 });
    expect(readAimPointerDelta()).toEqual({ dx: 4, dy: 8 });
    expect(readAimPointerDelta()).toEqual({ dx: 0, dy: 0 });
  });

  it('still accumulates while the mouse gameplay gate is CLOSED', () => {
    setMouseGateSource(() => false);
    dispatch('pointermove', { movementX: 0, movementY: 12 });
    // Orbit deltas stay gated to zero…
    expect(readOrbitInput().pointerDY).toBe(0);
    // …but the raw aim reader delivers the deltas (scene decides).
    expect(readAimPointerDelta()).toEqual({ dx: 0, dy: 12 });
  });

  it('falls back to client-coordinate deltas for synthetic events', () => {
    dispatch('pointermove', { clientX: 100, clientY: 200 });
    dispatch('pointermove', { clientX: 90, clientY: 230 });
    expect(readAimPointerDelta()).toEqual({ dx: -10, dy: 30 });
  });

  it('accumulates across events until read', () => {
    setMouseGateSource(() => false);
    dispatch('pointermove', { movementX: 1, movementY: 2 });
    dispatch('pointermove', { movementX: 3, movementY: 4 });
    expect(readAimPointerDelta()).toEqual({ dx: 4, dy: 6 });
  });
});

describe('aim pointer move — pure accumulation', () => {
  it('updates the client anchor on every move', () => {
    const acc = {
      pendingDX: 0,
      pendingDY: 0,
      lastClientX: 0,
      lastClientY: 0,
      hasLastClient: false,
    };
    aimPointerMove(acc, pointerEvent({ clientX: 10, clientY: 20 }));
    aimPointerMove(acc, pointerEvent({ clientX: 13, clientY: 15 })); // no movement fields
    expect(acc.pendingDX).toBe(3);
    expect(acc.pendingDY).toBe(-5);
    expect(acc.lastClientX).toBe(13);
    expect(acc.hasLastClient).toBe(true);
  });
});
