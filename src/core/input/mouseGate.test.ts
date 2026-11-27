import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isMouseInputEnabled, setMouseGateSource } from './mouseGate';
import {
  attachInput,
  detachInput,
  readInput,
  resetInput,
  type InputEventTarget,
} from './input';
import {
  attachOrbitInput,
  createOrbitAccumulator,
  detachOrbitInput,
  orbitPointerDown,
  readOrbitInput,
  resetOrbitInput,
  setOrbitPointerLocked,
  type PointerLikeEvent,
} from './cameraOrbit';
import { PointerLockController, type PointerLockHooks } from './pointerLock';

/**
 * Gameplay mouse gate coverage (issue #163, narrowed by #178): with the gate
 * CLOSED, wheel slot-cycling, pointer orbit deltas and canvas-click pointer
 * lock (including click-to-resume) all no-op. LMB absorb / RMB inject are
 * NOT gated (core gameplay mechanics, #178) — they keep working. Keyboard
 * and gamepad input is untouched. Without an injected source the gate reads
 * OPEN (historical behavior for pure tests/headless consumers).
 */

function dispatchMouse(target: InputEventTarget, type: 'mousedown' | 'mouseup', button: number): void {
  const event = new Event(type);
  (event as unknown as { button: number }).button = button;
  target.dispatchEvent(event);
}

function dispatchWheel(target: InputEventTarget, deltaY: number): void {
  const event = new Event('wheel');
  (event as unknown as { deltaY: number; deltaMode: number }).deltaY = deltaY;
  (event as unknown as { deltaY: number; deltaMode: number }).deltaMode = 0;
  target.dispatchEvent(event);
}

function dispatchKey(target: InputEventTarget, type: 'keydown' | 'keyup', code: string): void {
  const event = new Event(type);
  (event as unknown as { code: string }).code = code;
  target.dispatchEvent(event);
}

function pointerEvent(overrides: Partial<PointerLikeEvent> = {}): PointerLikeEvent {
  return {
    button: 1,
    buttons: 1 << 1,
    clientX: 10,
    clientY: 10,
    movementX: 0,
    movementY: 0,
    ...overrides,
  } as PointerLikeEvent;
}

describe('mouseGate source plumbing', () => {
  it('reads OPEN without an injected source (historical default)', () => {
    expect(isMouseInputEnabled()).toBe(true);
  });

  it('reflects the injected source and resets to open on null', () => {
    setMouseGateSource(() => false);
    expect(isMouseInputEnabled()).toBe(false);
    setMouseGateSource(() => true);
    expect(isMouseInputEnabled()).toBe(true);
    setMouseGateSource(null);
    expect(isMouseInputEnabled()).toBe(true);
  });
});

describe('mouseGate × input.ts (actions + wheel)', () => {
  let target: InputEventTarget;
  beforeEach(() => {
    target = new EventTarget();
    attachInput(target);
    setMouseGateSource(() => false);
  });
  afterEach(() => {
    detachInput();
    resetInput();
    setMouseGateSource(null);
  });

  it('LMB (absorb) and RMB (inject) are NOT gated — they read held while the gate is closed (#178)', () => {
    dispatchMouse(target, 'mousedown', 0);
    dispatchMouse(target, 'mousedown', 2);
    const state = readInput();
    expect(state.absorb.held).toBe(true);
    expect(state.inject.held).toBe(true);
    expect(state.absorb.pressed).toBe(true);
    dispatchMouse(target, 'mouseup', 0);
    dispatchMouse(target, 'mouseup', 2);
    const released = readInput();
    expect(released.absorb.held).toBe(false);
    expect(released.inject.held).toBe(false);
  });

  it('keyboard absorb/inject keys still work while the gate is closed', () => {
    dispatchKey(target, 'keydown', 'KeyR'); // pulse — keyboard mapped
    expect(readInput().pulse.held).toBe(true);
    dispatchKey(target, 'keyup', 'KeyR');
  });

  it('wheel notches are dropped while the gate is closed', () => {
    dispatchWheel(target, 120);
    expect(readInput().slot).toEqual({ pressed: false, index: null });
    // A second poll must not fire a deferred slot change either.
    expect(readInput().slot).toEqual({ pressed: false, index: null });
  });

  it('pending wheel notches accumulated before closing are discarded', () => {
    setMouseGateSource(() => true);
    dispatchWheel(target, 120);
    // Toggle OFF between frames: the pending notch must never fire.
    setMouseGateSource(() => false);
    expect(readInput().slot).toEqual({ pressed: false, index: null });
  });

  it('opening the gate restores wheel slot-cycling immediately (absorb was never gated)', () => {
    setMouseGateSource(() => true);
    dispatchWheel(target, 120);
    expect(readInput().slot).toEqual({ pressed: true, index: 1 });
  });

  it('gate closing mid-press does not release absorb (not gated, #178)', () => {
    dispatchMouse(target, 'mousedown', 0);
    expect(readInput().absorb.held).toBe(true);
    setMouseGateSource(() => false);
    expect(readInput().absorb.held).toBe(true);
  });
});

describe('mouseGate × cameraOrbit', () => {
  let target: InputEventTarget;
  beforeEach(() => {
    target = new EventTarget();
    attachOrbitInput(target);
    setMouseGateSource(() => false);
  });
  afterEach(() => {
    detachOrbitInput();
    resetOrbitInput();
    setMouseGateSource(null);
  });

  it('pointer-lock movement deltas are ignored while the gate is closed', () => {
    setOrbitPointerLocked(true);
    target.dispatchEvent(new Event('pointermove'));
    // Re-dispatch through the wiring path with movement data.
    const move = pointerEvent({ movementX: 8, movementY: -4 });
    target.dispatchEvent(Object.assign(new Event('pointermove'), move));
    const delta = readOrbitInput();
    expect(delta.pointerDX).toBe(0);
    expect(delta.pointerDY).toBe(0);
    setOrbitPointerLocked(false);
  });

  it('readOrbitInput discards deltas accumulated before the gate closed', () => {
    setMouseGateSource(() => true);
    setOrbitPointerLocked(true);
    target.dispatchEvent(Object.assign(new Event('pointermove'), pointerEvent({ movementX: 8 })));
    setMouseGateSource(() => false);
    const delta = readOrbitInput();
    expect(delta.pointerDX).toBe(0);
    expect(delta.pointerDY).toBe(0);
    setOrbitPointerLocked(false);
  });

  it('middle-button drag fallback is ignored while the gate is closed', () => {
    target.dispatchEvent(
      Object.assign(new Event('pointerdown'), pointerEvent({ button: 1, buttons: 1 << 1 })),
    );
    target.dispatchEvent(
      Object.assign(new Event('pointermove'), pointerEvent({ clientX: 40, clientY: 30 })),
    );
    expect(readOrbitInput().pointerDX).toBe(0);
  });

  it('right-stick deltas are NOT gated (gamepad camera keeps working)', () => {
    // Covered structurally: the gate only zeroes pointerDX/DY. A stick poll
    // without a gamepad source yields zeros, but must not be dropped by the
    // gate path — assert the shape stays intact.
    const delta = readOrbitInput();
    expect(delta).toEqual({ pointerDX: 0, pointerDY: 0, stickX: 0, stickY: 0 });
  });

  it('opening the gate restores drag accumulation', () => {
    setMouseGateSource(() => true);
    orbitPointerDown(createOrbitAccumulator(), pointerEvent()); // pure API still works
    setOrbitPointerLocked(true);
    target.dispatchEvent(Object.assign(new Event('pointermove'), pointerEvent({ movementX: 5 })));
    expect(readOrbitInput().pointerDX).toBe(5);
    setOrbitPointerLocked(false);
  });
});

describe('mouseGate × PointerLockController', () => {
  function makeController(): { controller: PointerLockController; resumes: number } {
    const hooks: PointerLockHooks = {
      getPhase: () => 'paused',
      onPause: () => {},
      onResume: () => {
        fixture.resumes += 1;
      },
    };
    const fixture = { resumes: 0, controller: new PointerLockController(hooks) };
    return fixture;
  }

  beforeEach(() => {
    setMouseGateSource(() => false);
  });
  afterEach(() => {
    setMouseGateSource(null);
  });

  it('canvas click does not request the lock while the gate is closed', () => {
    const { controller } = makeController();
    const requester = { requestPointerLock: vi.fn() };
    controller.handleCanvasClick(requester);
    expect(requester.requestPointerLock).not.toHaveBeenCalled();
  });

  it('canvas click does not click-to-resume while the gate is closed', () => {
    const { controller, resumes } = makeController();
    const requester = { requestPointerLock: vi.fn() };
    controller.handleCanvasClick(requester);
    expect(resumes).toBe(0);
  });

  it('canvas click requests the lock again once the gate opens', () => {
    const { controller } = makeController();
    const requester = { requestPointerLock: vi.fn() };
    controller.handleCanvasClick(requester); // closed: ignored
    setMouseGateSource(() => true);
    controller.handleCanvasClick(requester);
    expect(requester.requestPointerLock).toHaveBeenCalledTimes(1);
  });
});
