import { describe, expect, it } from 'vitest';
import {
  POINTER_LOCK_RETRY_COOLDOWN_MS,
  PointerLockController,
  type PointerLockHooks,
  type PointerLockPhase,
} from './pointerLock';

interface Fixture {
  controller: PointerLockController;
  phase: PointerLockPhase;
  setPhase(phase: PointerLockPhase): void;
  pauses: number;
  resumes: number;
  lockChanges: boolean[];
  now: number;
}

function makeFixture(initialPhase: PointerLockPhase = 'playing'): Fixture {
  const fixture: Fixture = {
    controller: null as unknown as PointerLockController,
    phase: initialPhase,
    setPhase(phase) {
      fixture.phase = phase;
    },
    pauses: 0,
    resumes: 0,
    lockChanges: [],
    now: 1000,
  };
  const hooks: PointerLockHooks = {
    getPhase: () => fixture.phase,
    onPause: () => {
      fixture.pauses += 1;
      fixture.setPhase('paused');
    },
    onResume: () => {
      fixture.resumes += 1;
      fixture.setPhase('playing');
    },
    nowMs: () => fixture.now,
    onLockChanged: (locked) => fixture.lockChanges.push(locked),
  };
  fixture.controller = new PointerLockController(hooks);
  return fixture;
}

interface RequesterFixture {
  requester: { requestPointerLock(): Promise<void> };
  readonly count: number;
  settle(fail: boolean): void;
}

/** Requester stub whose promise can be resolved or rejected manually. */
function makeRequester(): RequesterFixture {
  const calls = { count: 0 };
  let settleFn: ((fail: boolean) => void) | null = null;
  const requester = {
    requestPointerLock(): Promise<void> {
      calls.count += 1;
      return new Promise<void>((resolve, reject) => {
        settleFn = (fail) => (fail ? reject(new Error('locked')) : resolve());
      });
    },
  };
  return {
    requester,
    settle: (fail) => settleFn?.(fail),
    get count() {
      return calls.count;
    },
  };
}

/** Flushes the promise-rejection microtask queue. */
async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('pointer lock controller', () => {
  it('click while playing issues a lock request and tracks the acquired lock', () => {
    const fixture = makeFixture('playing');
    const req = makeRequester();
    fixture.controller.handleCanvasClick(req.requester);
    expect(req.count).toBe(1);
    fixture.controller.handleLockChange(true);
    expect(fixture.controller.locked).toBe(true);
    expect(fixture.lockChanges).toEqual([true]);
    expect(fixture.pauses).toBe(0);
  });

  it('losing the lock while playing requests a pause (Esc gesture)', () => {
    const fixture = makeFixture('playing');
    fixture.controller.handleLockChange(true);
    fixture.controller.handleLockChange(false);
    expect(fixture.pauses).toBe(1);
    expect(fixture.phase).toBe('paused');
  });

  it('losing the lock while paused does not pause again', () => {
    const fixture = makeFixture('paused');
    fixture.controller.handleLockChange(true);
    fixture.controller.handleLockChange(false);
    expect(fixture.pauses).toBe(0);
  });

  it('click while paused resumes and re-locks (click-to-resume)', () => {
    const fixture = makeFixture('paused');
    const req = makeRequester();
    fixture.controller.handleCanvasClick(req.requester);
    expect(fixture.resumes).toBe(1);
    expect(fixture.phase).toBe('playing');
    expect(req.count).toBe(1);
  });

  it('click while locked does nothing', () => {
    const fixture = makeFixture('playing');
    fixture.controller.handleLockChange(true);
    const req = makeRequester();
    fixture.controller.handleCanvasClick(req.requester);
    expect(req.count).toBe(0);
    expect(fixture.resumes).toBe(0);
  });

  it('ignores clicks in non-game phases', () => {
    const fixture = makeFixture('loading');
    const req = makeRequester();
    fixture.controller.handleCanvasClick(req.requester);
    expect(req.count).toBe(0);
  });

  it('promise rejection starts the retry cooldown (graceful fallback)', async () => {
    const fixture = makeFixture('playing');
    const req = makeRequester();
    fixture.controller.handleCanvasClick(req.requester);
    req.settle(true);
    await flushMicrotasks();
    fixture.now += POINTER_LOCK_RETRY_COOLDOWN_MS - 1;
    const second = makeRequester();
    fixture.controller.handleCanvasClick(second.requester);
    expect(second.count).toBe(0);
    expect(fixture.phase).toBe('playing'); // stays playing in fallback mode
    fixture.now += 2;
    fixture.controller.handleCanvasClick(second.requester);
    expect(second.count).toBe(1);
  });

  it('acquiring the lock clears the cooldown', async () => {
    const fixture = makeFixture('playing');
    const req = makeRequester();
    fixture.controller.handleCanvasClick(req.requester);
    req.settle(true);
    await flushMicrotasks();
    fixture.now += POINTER_LOCK_RETRY_COOLDOWN_MS;
    const second = makeRequester();
    fixture.controller.handleCanvasClick(second.requester);
    fixture.controller.handleLockChange(true);
    fixture.controller.handleLockChange(false);
    // A fresh failure right after a success must start a new cooldown.
    const third = makeRequester();
    fixture.controller.handleCanvasClick(third.requester);
    expect(third.count).toBe(1);
    third.settle(true);
    await flushMicrotasks();
    fixture.now += 1;
    const fourth = makeRequester();
    fixture.controller.handleCanvasClick(fourth.requester);
    expect(fourth.count).toBe(0);
  });

  it('a void requestPointerLock (Safari) does not throw and relies on error events', () => {
    const fixture = makeFixture('playing');
    const requester = { requestPointerLock(): void {} };
    expect(() => fixture.controller.handleCanvasClick(requester)).not.toThrow();
    // Silent Safari failure arrives as pointerlockerror:
    fixture.controller.handleLockError();
    expect(fixture.lockChanges).toEqual([false]);
    const second = makeRequester();
    fixture.now += POINTER_LOCK_RETRY_COOLDOWN_MS;
    fixture.controller.handleCanvasClick(second.requester);
    expect(second.count).toBe(1);
  });

  it('handleLockError is idempotent for double notifications (error + rejection)', () => {
    const fixture = makeFixture('playing');
    fixture.controller.handleLockError();
    fixture.controller.handleLockError();
    expect(fixture.lockChanges).toEqual([false, false]);
    expect(fixture.pauses).toBe(0);
  });
});
