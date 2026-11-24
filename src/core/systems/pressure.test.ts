import { describe, expect, it } from 'vitest';
import {
  applyPressureInjection,
  bandCenter,
  isPressureSolved,
  isPressureStable,
  leakPressure,
} from './pressure';

/** The PUZ-02-B tuning shipped in level-02.data.ts (kept in sync there). */
const CONFIG = {
  initial: [0.2, 0.8, 0.35, 0],
  stableMin: 0.45,
  stableMax: 0.65,
  injectStep: 0.2,
  leakPerSecond: 0.004,
  maxPressure: 1,
} as const;

describe('leakPressure', () => {
  it('drains toward ambient proportionally to dt', () => {
    expect(leakPressure(0.6, 1, 0.004)).toBeCloseTo(0.596, 10);
    expect(leakPressure(0.6, 10, 0.004)).toBeCloseTo(0.56, 10);
  });

  it('never goes below ambient (0) and stays put at 0', () => {
    expect(leakPressure(0.001, 10, 0.004)).toBe(0);
    expect(leakPressure(0, 5, 0.004)).toBe(0);
  });
});

describe('applyPressureInjection', () => {
  it('raises with a NORMAL-phase direction (+1)', () => {
    expect(applyPressureInjection(0.2, 1, 0.2, 1)).toBeCloseTo(0.4, 10);
  });

  it('lowers with an INVERTED-phase direction (−1)', () => {
    expect(applyPressureInjection(0.8, -1, 0.2, 1)).toBeCloseTo(0.6, 10);
  });

  it('clamps to [0, maxPressure]', () => {
    expect(applyPressureInjection(0.9, 1, 0.2, 1)).toBe(1);
    expect(applyPressureInjection(0.05, -1, 0.2, 1)).toBe(0);
  });
});

describe('isPressureStable / isPressureSolved', () => {
  it('band edges are inclusive', () => {
    expect(isPressureStable(0.45, 0.45, 0.65)).toBe(true);
    expect(isPressureStable(0.65, 0.45, 0.65)).toBe(true);
    expect(isPressureStable(0.449, 0.45, 0.65)).toBe(false);
    expect(isPressureStable(0.651, 0.45, 0.65)).toBe(false);
  });

  it('solved only when ALL boilers are stable simultaneously', () => {
    expect(isPressureSolved([0.5, 0.6, 0.55, 0.45], 0.45, 0.65)).toBe(true);
    expect(isPressureSolved([0.5, 0.6, 0.55, 0.7], 0.45, 0.65)).toBe(false);
    expect(isPressureSolved([], 0.45, 0.65)).toBe(true);
  });

  it('shipped layout is NOT solved at spawn', () => {
    expect(isPressureSolved(CONFIG.initial, CONFIG.stableMin, CONFIG.stableMax)).toBe(false);
  });
});

describe('PUZ-02-B shipped tuning', () => {
  it('each boiler is solvable with 1-3 injections of the right phase', () => {
    const ops: Array<{ from: number; direction: 1 | -1; count: number }> = [
      { from: 0.2, direction: 1, count: 2 }, // low → two normal injections
      { from: 0.8, direction: -1, count: 1 }, // over-pressured → one inverted
      { from: 0.35, direction: 1, count: 1 }, // slightly low → one normal
      { from: 0, direction: 1, count: 3 }, // fully vented → three normal
    ];
    for (const op of ops) {
      let p = op.from;
      for (let i = 0; i < op.count; i += 1) {
        p = applyPressureInjection(p, op.direction, CONFIG.injectStep, CONFIG.maxPressure);
      }
      expect(isPressureStable(p, CONFIG.stableMin, CONFIG.stableMax), `${op.from}`).toBe(true);
    }
  });

  it('the leak is slow enough to finish the tour but fast enough to matter', () => {
    // ~50 s to drain one full step from band center: the player can tune the
    // remaining boilers, but cannot idle indefinitely (all-4-simultaneous).
    const stepDrainS = CONFIG.injectStep / CONFIG.leakPerSecond;
    expect(stepDrainS).toBeGreaterThan(30);
    expect(stepDrainS).toBeLessThan(120);
  });

  it('bandCenter pins a solved puzzle mid-band', () => {
    expect(bandCenter(CONFIG.stableMin, CONFIG.stableMax)).toBeCloseTo(0.55, 10);
  });
});
