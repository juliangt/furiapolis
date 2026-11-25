import { beforeEach, describe, expect, it } from 'vitest';
import { gameEvents } from '@/core/events';
import { useDebugStore } from './debugStore';

/**
 * Enemy FSM mirror (RNF-012, issue #20 part 6): the debug store subscribes
 * to `enemy:fsm-changed` at module load and mirrors the latest FSM state per
 * enemy id; `entity:removed` drops the entry. The extended DebugPanel reads
 * this map read-only — ui/ never imports from entities/ (dependency
 * invariant); the bus edge is the only feed.
 */

describe('debugStore enemy FSM mirror (RNF-012)', () => {
  beforeEach(() => {
    useDebugStore.setState({ enemyFsmStates: {} });
  });

  it('starts with an empty mirror', () => {
    expect(useDebugStore.getState().enemyFsmStates).toEqual({});
  });

  it('mirrors entries emitted on the bus', () => {
    gameEvents.emit('enemy:fsm-changed', { id: 'watcher-1', kind: 'watcher', state: 'patrol' });
    gameEvents.emit('enemy:fsm-changed', { id: 'hound-2', kind: 'railhound', state: 'braking' });
    expect(useDebugStore.getState().enemyFsmStates).toEqual({
      'watcher-1': { kind: 'watcher', state: 'patrol' },
      'hound-2': { kind: 'railhound', state: 'braking' },
    });
  });

  it('updates an entry when the same id transitions again', () => {
    gameEvents.emit('enemy:fsm-changed', { id: 'watcher-1', kind: 'watcher', state: 'patrol' });
    gameEvents.emit('enemy:fsm-changed', { id: 'watcher-1', kind: 'watcher', state: 'alert' });
    expect(useDebugStore.getState().enemyFsmStates['watcher-1']).toEqual({
      kind: 'watcher',
      state: 'alert',
    });
  });

  it('drops the entry when the owning entity is removed', () => {
    gameEvents.emit('enemy:fsm-changed', { id: 'turret-3', kind: 'turret', state: 'sweep' });
    gameEvents.emit('entity:removed', { id: 'turret-3' });
    expect(useDebugStore.getState().enemyFsmStates).toEqual({});
  });

  it('ignores removals of entities it never saw', () => {
    gameEvents.emit('entity:removed', { id: 'ghost-1' });
    expect(useDebugStore.getState().enemyFsmStates).toEqual({});
  });
});
