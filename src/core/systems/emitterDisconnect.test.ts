import { describe, expect, it } from 'vitest';
import {
  activeWatcherIds,
  attemptEmitterDisconnect,
  createEmitterDisconnectState,
  EMITTER_DISCONNECT_FLAG_PREFIX,
  emitterDisconnectFlag,
  restoreEmitterDisconnectFromLatches,
  type EmitterDisconnectStepDef,
} from './emitterDisconnect';

const STEPS: EmitterDisconnectStepDef[] = [
  { id: 'em.n7.lab.disconnect-1', position: [0, 0], watcherId: 'watcher.n7.lab.1' },
  { id: 'em.n7.lab.disconnect-2', position: [4, 0], watcherId: 'watcher.n7.lab.2' },
  { id: 'em.n7.lab.disconnect-3', position: [8, 0], watcherId: 'watcher.n7.lab.3' },
];

const make = () => createEmitterDisconnectState(STEPS);

describe('attemptEmitterDisconnect (PUZ-07-D)', () => {
  it('completes the 3 ordered steps, latching per-step flags', () => {
    const state = make();
    const a1 = attemptEmitterDisconnect(state, 'em.n7.lab.disconnect-1');
    expect(a1).toMatchObject({
      accepted: true,
      latchFlag: `${EMITTER_DISCONNECT_FLAG_PREFIX}1`,
      watcherId: 'watcher.n7.lab.1',
      finished: false,
    });
    const a2 = attemptEmitterDisconnect(state, 'em.n7.lab.disconnect-2');
    expect(a2).toMatchObject({ accepted: true, finished: false });
    const a3 = attemptEmitterDisconnect(state, 'em.n7.lab.disconnect-3');
    expect(a3).toMatchObject({ accepted: true, watcherId: 'watcher.n7.lab.3', finished: true });
    expect(state.completed).toHaveLength(3);
  });

  it('rejects an unknown step', () => {
    expect(attemptEmitterDisconnect(make(), 'em.nope')).toEqual({
      accepted: false,
      reason: 'unknown-step',
    });
  });

  it('rejects out-of-order attempts WITHOUT latching', () => {
    const state = make();
    expect(attemptEmitterDisconnect(state, 'em.n7.lab.disconnect-3')).toEqual({
      accepted: false,
      reason: 'out-of-order',
    });
    expect(state.completed).toHaveLength(0);
    // and the puzzle state is untouched: step 1 still works afterwards.
    expect(attemptEmitterDisconnect(state, 'em.n7.lab.disconnect-1').accepted).toBe(true);
  });

  it('rejects re-doing a completed step (latch idempotence)', () => {
    const state = make();
    attemptEmitterDisconnect(state, 'em.n7.lab.disconnect-1');
    expect(attemptEmitterDisconnect(state, 'em.n7.lab.disconnect-1')).toEqual({
      accepted: false,
      reason: 'already-done',
    });
  });

  it('flag helper: 1-based, declaration order, null for unknown', () => {
    expect(emitterDisconnectFlag(STEPS, 'em.n7.lab.disconnect-2')).toBe(
      `${EMITTER_DISCONNECT_FLAG_PREFIX}2`,
    );
    expect(emitterDisconnectFlag(STEPS, 'nope')).toBeNull();
  });
});

describe('restoreEmitterDisconnectFromLatches (RF-087)', () => {
  it('restores completed steps from persisted flags', () => {
    const state = make();
    restoreEmitterDisconnectFromLatches(state, [
      `${EMITTER_DISCONNECT_FLAG_PREFIX}1`,
      `${EMITTER_DISCONNECT_FLAG_PREFIX}2`,
    ]);
    expect(state.completed).toEqual([
      'em.n7.lab.disconnect-1',
      'em.n7.lab.disconnect-2',
    ]);
    // Next legal attempt is step 3; the first two never re-latch.
    expect(attemptEmitterDisconnect(state, 'em.n7.lab.disconnect-3')).toMatchObject({
      accepted: true,
      finished: true,
    });
  });

  it('ignores foreign flags and normalizes order', () => {
    const state = make();
    restoreEmitterDisconnectFromLatches(state, [
      'PUZ-01-A',
      `${EMITTER_DISCONNECT_FLAG_PREFIX}3`,
      `${EMITTER_DISCONNECT_FLAG_PREFIX}1`,
      `${EMITTER_DISCONNECT_FLAG_PREFIX}99`,
    ]);
    expect(state.completed).toEqual([
      'em.n7.lab.disconnect-1',
      'em.n7.lab.disconnect-3',
    ]);
  });

  it('exposes the setback watchers that must be active', () => {
    const state = make();
    attemptEmitterDisconnect(state, 'em.n7.lab.disconnect-1');
    expect(activeWatcherIds(state)).toEqual(['watcher.n7.lab.1']);
    attemptEmitterDisconnect(state, 'em.n7.lab.disconnect-2');
    expect(activeWatcherIds(state)).toEqual(['watcher.n7.lab.1', 'watcher.n7.lab.2']);
  });
});
