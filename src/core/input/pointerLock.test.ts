import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  POINTER_LOCK_RETRY_COOLDOWN_MS,
  PointerLockController,
  attachPointerLock,
  type PointerLockHooks,
  type PointerLockPhase,
} from './pointerLock';

// `isActionHeld('pause')` dedupe branch: controllable via this holder
// (default false mirrors the real keyboard state in a unit test).
const heldActions = new Set<string>();
vi.mock('./input', () => ({
  isActionHeld: (action: string) => heldActions.has(action),
}));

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

describe('pointer lock controller — remaining branches', () => {
  beforeEach(() => {
    heldActions.clear();
  });

  it('a synchronous throw from requestPointerLock starts the cooldown', () => {
    const fixture = makeFixture('playing');
    const requester = {
      requestPointerLock(): void {
        throw new Error('boom');
      },
    };
    fixture.controller.handleCanvasClick(requester);
    expect(fixture.controller.lastFailureMs).toBe(fixture.now);
    expect(fixture.lockChanges).toEqual([false]);
    // Inside the cooldown the retry is skipped.
    const second = makeRequester();
    fixture.controller.handleCanvasClick(second.requester);
    expect(second.count).toBe(0);
  });

  it('a resolved promise does not mark an error and waits for the change event', async () => {
    const fixture = makeFixture('playing');
    const req = makeRequester();
    fixture.controller.handleCanvasClick(req.requester);
    req.settle(false);
    await flushMicrotasks();
    expect(fixture.controller.lastFailureMs).toBe(-Infinity);
    expect(fixture.lockChanges).toEqual([]);
    expect(fixture.controller.locked).toBe(false);
  });

  it('losing the lock while playing does not pause when pause is already held (Esc dedupe)', () => {
    heldActions.add('pause');
    const fixture = makeFixture('playing');
    fixture.controller.handleLockChange(true);
    fixture.controller.handleLockChange(false);
    expect(fixture.pauses).toBe(0);
    expect(fixture.phase).toBe('playing');
  });
});

describe('attachPointerLock (DOM wiring)', () => {
  beforeEach(() => {
    heldActions.clear();
  });

  /** Records listeners; dispatches by re-invoking the stored listener. */
  function makeEventTarget() {
    const listeners = new Map<string, EventListenerOrEventListenerObject>();
    const removed = new Set<string>();
    return {
      listeners,
      removed,
      addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
        listeners.set(type, listener);
      },
      removeEventListener(type: string) {
        removed.add(type);
        listeners.delete(type);
      },
      fire(type: string): void {
        const listener = listeners.get(type);
        if (typeof listener === 'function') listener(new Event(type));
        else listener?.handleEvent(new Event(type));
      },
    };
  }

  function makeHarness({ locked = false }: { locked?: boolean } = {}) {
    const canvas = Object.assign(makeEventTarget(), {
      requestPointerLock: vi.fn(),
    });
    const doc = Object.assign(makeEventTarget(), {
      exitPointerLock: vi.fn(),
      pointerLockElement: locked ? ({} as Element) : null,
    });
    const fixture = makeFixture('playing');
    const disposable = attachPointerLock(
      canvas as never,
      {
        getPhase: () => fixture.phase,
        onPause: () => fixture.pauses++,
        onResume: () => fixture.resumes++,
        onLockChanged: (locked: boolean) => fixture.lockChanges.push(locked),
      },
      doc as never,
    );
    return { canvas, doc, fixture, disposable };
  }

  it('canvas click issues a lock request while playing', () => {
    const { canvas } = makeHarness();
    canvas.fire('click');
    expect(canvas.requestPointerLock).toHaveBeenCalledTimes(1);
  });

  it('contextmenu is prevented (RMB is Inject)', () => {
    const { canvas } = makeHarness();
    let defaultPrevented = false;
    const fake = { preventDefault: () => (defaultPrevented = true) } as unknown as Event;
    const listener = canvas.listeners.get('contextmenu') as (e: Event) => void;
    listener(fake);
    expect(defaultPrevented).toBe(true);
  });

  it('pointerlockchange reads the document lock state and drives the controller', () => {
    const { canvas, doc, fixture } = makeHarness();
    doc.pointerLockElement = {} as Element;
    doc.fire('pointerlockchange');
    expect(fixture.lockChanges).toEqual([true]);
    expect(fixture.pauses).toBe(0);

    doc.pointerLockElement = null;
    doc.fire('pointerlockchange');
    // Esc gesture: unlock while playing pauses.
    expect(fixture.lockChanges).toEqual([true, false]);
    expect(fixture.pauses).toBe(1);
    // The cooldown was cleared by the success, so a click re-locks.
    canvas.fire('click');
    expect(canvas.requestPointerLock).toHaveBeenCalledTimes(1);
  });

  it('pointerlockerror starts the retry cooldown (clicks are skipped inside it)', () => {
    const { canvas, doc, fixture } = makeHarness();
    doc.fire('pointerlockerror');
    expect(fixture.lockChanges).toEqual([false]);
    canvas.fire('click');
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
  });

  it('dispose detaches listeners, exits an active lock and clears the orbit source', () => {
    const { canvas, doc, disposable } = makeHarness({ locked: true });
    // Acquire the lock through the change event, then dispose.
    doc.pointerLockElement = {} as Element;
    doc.fire('pointerlockchange');
    expect(doc.exitPointerLock).not.toHaveBeenCalled();

    disposable.dispose();

    expect(doc.exitPointerLock).toHaveBeenCalledTimes(1);
    for (const type of ['click', 'contextmenu']) {
      expect(canvas.removed.has(type)).toBe(true);
      expect(canvas.listeners.has(type)).toBe(false);
    }
    for (const type of ['pointerlockchange', 'pointerlockerror']) {
      expect(doc.removed.has(type)).toBe(true);
      expect(doc.listeners.has(type)).toBe(false);
    }
    // Events after dispose are inert.
    expect(() => {
      canvas.fire('click');
      doc.fire('pointerlockchange');
      doc.fire('pointerlockerror');
    }).not.toThrow();
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
  });

  it('dispose without an active lock does not call exitPointerLock', () => {
    const { doc, disposable } = makeHarness();
    disposable.dispose();
    expect(doc.exitPointerLock).not.toHaveBeenCalled();
  });
});
