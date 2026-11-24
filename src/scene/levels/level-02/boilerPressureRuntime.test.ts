import { describe, expect, it } from 'vitest';
import { BoilerPressureRuntime } from './boilerPressureRuntime';

/** Mirrors LEVEL_02_BOILERS (level-02.data.ts). */
const CONFIG = {
  initial: [0.2, 0.8, 0.35, 0],
  stableMin: 0.45,
  stableMax: 0.65,
  injectStep: 0.2,
  leakPerSecond: 0.004,
  maxPressure: 1,
};

describe('BoilerPressureRuntime', () => {
  it('leaks every boiler toward ambient on tick', () => {
    const rt = new BoilerPressureRuntime(CONFIG);
    rt.tick(10);
    expect(rt.getBoilerPressure(0)).toBeCloseTo(0.16, 6);
    expect(rt.getBoilerPressure(3)).toBe(0); // never below ambient
  });

  it('raises with normal phase (+1) and lowers with inverted phase (−1)', () => {
    const rt = new BoilerPressureRuntime(CONFIG);
    expect(rt.applyInjection(0, 1)).toBe(false);
    expect(rt.getBoilerPressure(0)).toBeCloseTo(0.4, 6);
    rt.applyInjection(0, 1);
    expect(rt.getBoilerPressure(0)).toBeCloseTo(0.6, 6);
    expect(rt.isBoilerStable(0)).toBe(true);
    expect(rt.applyInjection(0, -1)).toBe(false);
    expect(rt.getBoilerPressure(0)).toBeCloseTo(0.4, 6);
    expect(rt.isBoilerStable(0)).toBe(false);
  });

  it('latches solved only when ALL boilers are stable simultaneously', () => {
    const rt = new BoilerPressureRuntime(CONFIG);
    // Boiler 1 (index 1) is over-pressured: one inverted injection fixes it.
    expect(rt.applyInjection(1, -1)).toBe(false);
    // Boiler 2: one normal. Boiler 1: two normals. Boiler 4: three normals.
    expect(rt.applyInjection(2, 1)).toBe(false);
    expect(rt.applyInjection(0, 1)).toBe(false);
    expect(rt.applyInjection(0, 1)).toBe(false);
    expect(rt.applyInjection(3, 1)).toBe(false);
    expect(rt.applyInjection(3, 1)).toBe(false);
    // Solving boiler 4 flips the latch exactly on this call.
    expect(rt.applyInjection(3, 1)).toBe(true);
    expect(rt.isSolved()).toBe(true);
  });

  it('pins gauges at band center once solved and ignores resets', () => {
    const rt = new BoilerPressureRuntime(CONFIG);
    rt.restoreSolved();
    expect(rt.getBoilerPressure(0)).toBeCloseTo(0.55, 10);
    expect(rt.isBoilerStable(3)).toBe(true);
    rt.tick(1000);
    rt.applyInjection(0, -1);
    rt.reset();
    expect(rt.isSolved()).toBe(true);
    expect(rt.getBoilerPressure(0)).toBeCloseTo(0.55, 10);
  });

  it('reset restores the initial layout only while unsolved', () => {
    const rt = new BoilerPressureRuntime(CONFIG);
    rt.applyInjection(0, 1);
    rt.applyInjection(0, 1);
    rt.reset();
    expect(rt.getBoilerPressure(0)).toBe(0.2);
  });
});
