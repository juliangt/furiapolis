import { describe, expect, it } from 'vitest';
import {
  cancelEcho,
  createEchoState,
  startEcho,
  tickEcho,
  type EchoState,
} from './resonatorEcho';

/** Build a state already echoing with the given remaining window. */
function echoing(remainingS: number, durationS = 20): EchoState {
  const state = createEchoState();
  startEcho(state, durationS);
  state.remainingS = remainingS;
  return state;
}

describe('resonatorEcho', () => {
  it('starts from idle and reports a fresh echo', () => {
    const state = createEchoState();
    expect(state.phase).toBe('idle');
    expect(startEcho(state, 20)).toBe(true);
    expect(state).toEqual({ phase: 'echoing', remainingS: 20, durationS: 20 });
  });

  it('restart while echoing refreshes the window without a new start', () => {
    const state = echoing(3);
    expect(startEcho(state, 20)).toBe(false);
    expect(state.remainingS).toBe(20);
    expect(state.durationS).toBe(20);
  });

  it('ticks down and normalizes the remaining fraction', () => {
    const state = echoing(20);
    const result = tickEcho(state, 5);
    expect(result).toEqual({ active: true, remaining01: 0.75, expired: false });
    expect(state.remainingS).toBe(15);
  });

  it('reports expired exactly on the crossing step and goes idle', () => {
    const state = echoing(1);
    const result = tickEcho(state, 1.5);
    expect(result.expired).toBe(true);
    expect(result.active).toBe(false);
    expect(result.remaining01).toBe(0);
    expect(state.phase).toBe('idle');
    // Subsequent ticks are no-ops.
    expect(tickEcho(state, 2)).toEqual({ active: false, remaining01: null, expired: false });
  });

  it('idle ticks never expire or allocate fractions', () => {
    const state = createEchoState();
    expect(tickEcho(state, 100)).toEqual({ active: false, remaining01: null, expired: false });
  });

  it('cancel only affects an active echo', () => {
    const idle = createEchoState();
    expect(cancelEcho(idle)).toBe(false);
    const state = echoing(10);
    expect(cancelEcho(state)).toBe(true);
    expect(state.phase).toBe('idle');
    expect(tickEcho(state, 5).expired).toBe(false);
  });

  it('a cancelled echo can be started again as a fresh start', () => {
    const state = echoing(10);
    cancelEcho(state);
    expect(startEcho(state, 20)).toBe(true);
    expect(state.remainingS).toBe(20);
  });
});
