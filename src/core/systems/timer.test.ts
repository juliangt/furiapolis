import { describe, expect, it } from 'vitest';
import {
  advanceCycleTimer,
  cycleTimerProgress,
  idleCycleTimer,
  startCycleTimer,
} from './timer';

describe('cycleTimer (pure countdown model, RF-137)', () => {
  it('idle state neither runs nor reports progress', () => {
    const state = idleCycleTimer();
    expect(state.running).toBe(false);
    expect(state.expired).toBe(false);
    expect(cycleTimerProgress(state)).toBe(0);
    // Advancing an idle timer is a no-op.
    const next = advanceCycleTimer(state, 5);
    expect(next.running).toBe(false);
    expect(next.expired).toBe(false);
    expect(cycleTimerProgress(next)).toBe(0);
  });

  it('counts down over the configured duration', () => {
    let state = startCycleTimer(90);
    expect(state.running).toBe(true);
    expect(state.remainingS).toBe(90);
    state = advanceCycleTimer(state, 30);
    expect(state.remainingS).toBeCloseTo(60);
    expect(state.running).toBe(true);
    expect(state.expired).toBe(false);
    expect(cycleTimerProgress(state)).toBeCloseTo(1 / 3);
  });

  it('latches expiry exactly when remaining hits zero', () => {
    const near = advanceCycleTimer(startCycleTimer(90), 89);
    expect(near.expired).toBe(false);
    const expired = advanceCycleTimer(near, 1.5); // overshoot clamps at 0
    expect(expired.remainingS).toBe(0);
    expect(expired.running).toBe(false);
    expect(expired.expired).toBe(true);
    expect(cycleTimerProgress(expired)).toBe(1);
    // Expiry latches: further ticks change nothing.
    const later = advanceCycleTimer(expired, 10);
    expect(later.expired).toBe(true);
    expect(later.remainingS).toBe(0);
  });

  it('restart resets the countdown with the new duration', () => {
    const drained = advanceCycleTimer(startCycleTimer(90), 80);
    const state = startCycleTimer(10);
    expect(drained.remainingS).toBe(10);
    expect(state.remainingS).toBe(10);
    expect(state.running).toBe(true);
    expect(state.expired).toBe(false);
    expect(cycleTimerProgress(state)).toBe(0);
  });

  it('clamps non-positive durations to a tiny positive cycle', () => {
    const state = startCycleTimer(0);
    expect(state.durationS).toBeGreaterThan(0);
    expect(advanceCycleTimer(state, 0.01).expired).toBe(true);
  });

  it('never mutates its input state', () => {
    const state = startCycleTimer(90);
    const snapshot = { ...state };
    advanceCycleTimer(state, 10);
    expect(state).toEqual(snapshot);
  });
});
