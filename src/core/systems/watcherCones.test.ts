import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getWatcherConeRegistrations,
  registerWatcherCone,
  resetWatcherCones,
  subscribeWatcherCones,
  watcherConeCount,
  type WatcherConeRegistration,
} from './watcherCones';

function makeRegistration(id: string): WatcherConeRegistration {
  return {
    id,
    angle: 1,
    distance: 20,
    state: { eyeX: 0, eyeY: 2.2, eyeZ: 0, yaw: 0, state: 'patrol', suspicion: 0 },
  };
}

afterEach(() => resetWatcherCones());

describe('watcherCones registry', () => {
  it('registers and unregisters by id (effect cleanup pattern)', () => {
    const unregister = registerWatcherCone(makeRegistration('w1'));
    expect(watcherConeCount()).toBe(1);
    unregister();
    expect(watcherConeCount()).toBe(0);
  });

  it('re-registering the same id replaces the entry (no duplicates)', () => {
    const unregisterA = registerWatcherCone(makeRegistration('w1'));
    const unregisterB = registerWatcherCone(makeRegistration('w1'));
    expect(watcherConeCount()).toBe(1);
    unregisterA();
    expect(watcherConeCount()).toBe(1);
    unregisterB();
    expect(watcherConeCount()).toBe(0);
  });

  it('exposes the SAME mutable state object the entity writes (no copy)', () => {
    const registration = makeRegistration('w1');
    registerWatcherCone(registration);
    const [exposed] = getWatcherConeRegistrations();
    expect(exposed).toBe(registration);
    // Frame-side mutation is visible to the Vision layer without re-registering.
    registration.state.yaw = 1.5;
    registration.state.state = 'alert';
    expect(getWatcherConeRegistrations()[0].state.state).toBe('alert');
  });

  it('notifies listeners on registration changes only', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeWatcherCones(listener);
    expect(listener).not.toHaveBeenCalled();
    const unregister = registerWatcherCone(makeRegistration('w1'));
    expect(listener).toHaveBeenCalledTimes(1);
    unregister();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    resetWatcherCones();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('reset clears everything and notifies', () => {
    const listener = vi.fn();
    subscribeWatcherCones(listener);
    registerWatcherCone(makeRegistration('w1'));
    registerWatcherCone(makeRegistration('w2'));
    resetWatcherCones();
    expect(watcherConeCount()).toBe(0);
    expect(getWatcherConeRegistrations()).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(3);
  });
});
