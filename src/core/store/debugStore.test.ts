import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '@/core/events';
import { EMPTY_PHYSICS_STATS, useDebugStore } from './debugStore';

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

describe('debugStore panel / grid / stats actions', () => {
  beforeEach(() => {
    useDebugStore.setState({
      panelVisible: false,
      physicsDebugVisible: false,
      gridVisible: true,
      stats: {
        fps: 0,
        frameMs: 0,
        drawCalls: 0,
        visionActive: false,
        frameMsVisionOn: 0,
        frameMsVisionOff: 0,
        drawCallsVisionOn: 0,
        drawCallsVisionOff: 0,
      },
      physicsStats: { ...EMPTY_PHYSICS_STATS },
      enemyFsmStates: {},
    });
  });

  it('togglePanel flips visibility and emits on the bus', () => {
    const listener = vi.fn();
    gameEvents.on('debug:panel-toggled', listener);

    useDebugStore.getState().togglePanel();
    expect(useDebugStore.getState().panelVisible).toBe(true);
    expect(listener).toHaveBeenCalledWith({ enabled: true });

    useDebugStore.getState().togglePanel();
    expect(useDebugStore.getState().panelVisible).toBe(false);
    expect(listener).toHaveBeenLastCalledWith({ enabled: false });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('setPanelVisible sets an explicit value', () => {
    useDebugStore.getState().setPanelVisible(true);
    expect(useDebugStore.getState().panelVisible).toBe(true);
    useDebugStore.getState().setPanelVisible(false);
    expect(useDebugStore.getState().panelVisible).toBe(false);
  });

  it('setPhysicsDebugVisible sets an explicit value', () => {
    useDebugStore.getState().setPhysicsDebugVisible(true);
    expect(useDebugStore.getState().physicsDebugVisible).toBe(true);
  });

  it('toggleGrid flips the grid visibility', () => {
    expect(useDebugStore.getState().gridVisible).toBe(true);
    useDebugStore.getState().toggleGrid();
    expect(useDebugStore.getState().gridVisible).toBe(false);
    useDebugStore.getState().toggleGrid();
    expect(useDebugStore.getState().gridVisible).toBe(true);
  });

  it('reportStats stores a new sample', () => {
    const sample = {
      fps: 60,
      frameMs: 16.6,
      drawCalls: 120,
      visionActive: false,
      frameMsVisionOn: 0,
      frameMsVisionOff: 16.6,
      drawCallsVisionOn: 0,
      drawCallsVisionOff: 120,
    };
    useDebugStore.getState().reportStats(sample);
    expect(useDebugStore.getState().stats).toEqual(sample);
  });

  it('reportStats ignores an identical sample (no re-render)', () => {
    const sample = {
      fps: 60,
      frameMs: 16.6,
      drawCalls: 120,
      visionActive: true,
      frameMsVisionOn: 18,
      frameMsVisionOff: 16.6,
      drawCallsVisionOn: 140,
      drawCallsVisionOff: 120,
    };
    useDebugStore.getState().reportStats(sample);
    const listener = vi.fn();
    useDebugStore.subscribe(listener);
    useDebugStore.getState().reportStats({ ...sample });
    expect(listener).not.toHaveBeenCalled();
  });

  it('reportStats stores a sample that differs in one field', () => {
    const sample = {
      fps: 60,
      frameMs: 16.6,
      drawCalls: 120,
      visionActive: false,
      frameMsVisionOn: 0,
      frameMsVisionOff: 16.6,
      drawCallsVisionOn: 0,
      drawCallsVisionOff: 120,
    };
    useDebugStore.getState().reportStats(sample);
    useDebugStore.getState().reportStats({ ...sample, fps: 30 });
    expect(useDebugStore.getState().stats.fps).toBe(30);
  });

  it('reportPhysicsStats stores a new sample', () => {
    const sample = {
      colliders: 10,
      collidersFixed: 6,
      collidersKinematic: 2,
      collidersDynamic: 2,
      kinematicBodies: 2,
      raycastsPerFrame: 3,
      physicsMs: 1.2,
    };
    useDebugStore.getState().reportPhysicsStats(sample);
    expect(useDebugStore.getState().physicsStats).toEqual(sample);
  });

  it('reportPhysicsStats ignores an identical sample', () => {
    const sample = {
      colliders: 10,
      collidersFixed: 6,
      collidersKinematic: 2,
      collidersDynamic: 2,
      kinematicBodies: 2,
      raycastsPerFrame: 3,
      physicsMs: 1.2,
    };
    useDebugStore.getState().reportPhysicsStats(sample);
    const listener = vi.fn();
    useDebugStore.subscribe(listener);
    useDebugStore.getState().reportPhysicsStats({ ...sample });
    expect(listener).not.toHaveBeenCalled();
    useDebugStore.getState().reportPhysicsStats({ ...sample, physicsMs: 2 });
    expect(useDebugStore.getState().physicsStats.physicsMs).toBe(2);
  });
});

describe('debugStore enemy FSM mirror — dedupe', () => {
  beforeEach(() => {
    useDebugStore.setState({ enemyFsmStates: {} });
  });

  it('re-emitting the identical id/kind/state does not replace the map entry', () => {
    const payload = { id: 'watcher-1', kind: 'watcher', state: 'patrol' };
    gameEvents.emit('enemy:fsm-changed', payload);
    const first = useDebugStore.getState().enemyFsmStates['watcher-1'];
    gameEvents.emit('enemy:fsm-changed', { ...payload });
    const second = useDebugStore.getState().enemyFsmStates['watcher-1'];
    expect(second).toBe(first); // same reference: no setState happened
  });
});
