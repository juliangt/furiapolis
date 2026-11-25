import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '@/core/events';
import { selectEntityCount, useGameStore } from './gameStore';

// The store is a global singleton: reset it before every test.
beforeEach(() => {
  useGameStore.setState({ phase: 'loading', entities: {} });
});

describe('gameStore', () => {
  it('boots at the main menu (E19 part 3, issue #20)', () => {
    // The app entry loads the save and composes the level BEFORE React
    // mounts, but the game only enters through the menu.
    expect(useGameStore.getInitialState().phase).toBe('menu');
  });

  it('setPhase transitions the phase and emits game:phase-changed', () => {
    const handler = vi.fn();
    gameEvents.on('game:phase-changed', handler);

    useGameStore.getState().setPhase('playing');

    expect(useGameStore.getState().phase).toBe('playing');
    expect(handler).toHaveBeenCalledExactlyOnceWith({ previous: 'loading', next: 'playing' });
    gameEvents.off('game:phase-changed', handler);
  });

  it('setPhase is a no-op (no event emitted) when the phase does not change', () => {
    const handler = vi.fn();
    gameEvents.on('game:phase-changed', handler);

    useGameStore.getState().setPhase('loading');

    expect(handler).not.toHaveBeenCalled();
    gameEvents.off('game:phase-changed', handler);
  });

  it('enterGame performs the canonical loading → playing transition', () => {
    useGameStore.getState().enterGame();
    expect(useGameStore.getState().phase).toBe('playing');
  });

  it('register/unregister keeps the entity map consistent', () => {
    const { registerEntity, unregisterEntity } = useGameStore.getState();

    registerEntity('node-1', 'interactive');
    registerEntity('actor-1', 'actor');
    expect(useGameStore.getState().entities).toEqual({
      'node-1': 'interactive',
      'actor-1': 'actor',
    });
    expect(selectEntityCount(useGameStore.getState())).toBe(2);

    unregisterEntity('node-1');
    expect(useGameStore.getState().entities).toEqual({ 'actor-1': 'actor' });

    // Unregistering an unknown id must not throw nor mutate.
    unregisterEntity('ghost');
    expect(selectEntityCount(useGameStore.getState())).toBe(1);
  });

  it('registerEntity is idempotent for identical (id, kind) pairs', () => {
    const { registerEntity } = useGameStore.getState();

    registerEntity('node-1', 'interactive');
    registerEntity('node-1', 'interactive');

    expect(selectEntityCount(useGameStore.getState())).toBe(1);
  });
});
