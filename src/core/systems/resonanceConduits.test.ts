import { describe, expect, it } from 'vitest';
import {
  conduitGlowLevels,
  createResonanceConduits,
  noteConduitFail,
  noteConduitProgress,
  noteConduitSuccess,
  resetResonanceConduits,
} from './resonanceConduits';

describe('resonanceConduits', () => {
  it('rejects a segment count below 1', () => {
    expect(() => createResonanceConduits(0)).toThrow();
  });

  it('starts dark with nothing lit', () => {
    const conduits = createResonanceConduits(2);
    expect(conduits.phase).toBe('dark');
    expect(conduitGlowLevels(conduits)).toEqual([0, 0]);
  });

  it('lights segments up to each correct-order echo, in order', () => {
    const conduits = createResonanceConduits(2);
    // First resonator: engaged, no segment confirmed yet.
    noteConduitProgress(conduits, 0);
    expect(conduits.phase).toBe('flowing');
    expect(conduitGlowLevels(conduits)).toEqual([0, 0]);
    // Second resonator: segment 0 (into position 1) lights.
    noteConduitProgress(conduits, 1);
    expect(conduitGlowLevels(conduits)).toEqual([1, 0]);
    // Third resonator: the whole run up to the last is lit pre-success.
    noteConduitProgress(conduits, 2);
    expect(conduitGlowLevels(conduits)).toEqual([1, 1]);
  });

  it('success opens the full run and latches', () => {
    const conduits = createResonanceConduits(3);
    noteConduitProgress(conduits, 0);
    noteConduitSuccess(conduits);
    expect(conduits.phase).toBe('open');
    expect(conduitGlowLevels(conduits)).toEqual([1, 1, 1]);
    // Latched: later progress / fails cannot change an open run (RF-087).
    noteConduitProgress(conduits, 0);
    noteConduitFail(conduits, 'wrong-order');
    resetResonanceConduits(conduits);
    expect(conduits.phase).toBe('open');
    expect(conduitGlowLevels(conduits)).toEqual([1, 1, 1]);
  });

  it('a fail dims everything and reports the failed phase', () => {
    const conduits = createResonanceConduits(2);
    noteConduitProgress(conduits, 0);
    noteConduitProgress(conduits, 1);
    noteConduitFail(conduits, 'timeout');
    expect(conduits.phase).toBe('failed');
    expect(conduitGlowLevels(conduits)).toEqual([0, 0]);
    // Re-arm after the reset feedback settles.
    resetResonanceConduits(conduits);
    expect(conduits.phase).toBe('dark');
  });

  it('progress is monotonic: an echoed refresh never un-lights the run', () => {
    const conduits = createResonanceConduits(2);
    noteConduitProgress(conduits, 1);
    noteConduitProgress(conduits, 0);
    expect(conduitGlowLevels(conduits)).toEqual([1, 0]);
    expect(conduits.phase).toBe('flowing');
  });
});
