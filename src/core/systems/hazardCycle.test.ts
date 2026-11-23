import { describe, expect, it } from 'vitest';
import { isHazardActive, secondsToNextToggle, type HazardCycleConfig } from './hazardCycle';

/** Sample the wave every frame over `periods` full cycles. */
function sample(config: HazardCycleConfig, periods: number, dt = 1 / 60): boolean[] {
  const out: boolean[] = [];
  const steps = Math.round(config.periodS * periods / dt);
  for (let i = 0; i < steps; i++) {
    out.push(isHazardActive(config, i * dt));
  }
  return out;
}

describe('hazard cycle — isHazardActive (RF-133)', () => {
  it('is active during the first half of the default cycle and off during the second', () => {
    const config: HazardCycleConfig = { periodS: 4 };
    expect(isHazardActive(config, 0)).toBe(true);
    expect(isHazardActive(config, 1.9)).toBe(true);
    expect(isHazardActive(config, 2)).toBe(false);
    expect(isHazardActive(config, 3.99)).toBe(false);
  });

  it('repeats with EXACT period over many cycles (well within ±5 %)', () => {
    const config: HazardCycleConfig = { periodS: 3.5 };
    const periods = 12;
    const dt = 1 / 60;
    const samples = sample(config, periods, dt);
    // Expected square wave, generated analytically.
    const expected: boolean[] = [];
    const steps = Math.round(config.periodS * periods / dt);
    for (let i = 0; i < steps; i++) {
      const local = (i * dt) % config.periodS;
      expected.push(local < config.periodS / 2);
    }
    expect(samples).toEqual(expected);
    // Toggle times: every ON→OFF edge must land at k·period + period/2
    // within a single frame (±5 % of 3.5 s is 0.175 s; one frame is 17 ms).
    for (let k = 0; k < periods; k++) {
      const onTime = k * config.periodS;
      const offTime = onTime + config.periodS / 2;
      expect(isHazardActive(config, onTime - 1e-9 + dt)).toBe(true);
      expect(isHazardActive(config, offTime)).toBe(false);
      expect(Math.abs(secondsToNextToggle(config, onTime) - config.periodS / 2)).toBeLessThan(1e-9);
    }
  });

  it('honors a custom onDuration shorter than half the period', () => {
    const config: HazardCycleConfig = { periodS: 6, onDurationS: 1.5 };
    expect(isHazardActive(config, 0)).toBe(true);
    expect(isHazardActive(config, 1.49)).toBe(true);
    expect(isHazardActive(config, 1.5)).toBe(false);
    expect(isHazardActive(config, 5.99)).toBe(false);
    expect(isHazardActive(config, 6.01)).toBe(true);
  });

  it('honors onDuration longer than half the period (mostly-on hazard)', () => {
    const config: HazardCycleConfig = { periodS: 2, onDurationS: 1.75 };
    expect(isHazardActive(config, 0)).toBe(true);
    expect(isHazardActive(config, 1.7)).toBe(true);
    expect(isHazardActive(config, 1.8)).toBe(false);
    expect(isHazardActive(config, 1.95)).toBe(false);
    expect(isHazardActive(config, 2.05)).toBe(true);
  });

  it('shifts the whole wave with phaseS, wrapping negative times', () => {
    const config: HazardCycleConfig = { periodS: 4, phaseS: 3 };
    // ON windows: [3, 5), [7, 9), ... and BEFORE phase: [-1, 1) ≡ [3, 5) mod 4.
    expect(isHazardActive(config, 2.9)).toBe(false);
    expect(isHazardActive(config, 3)).toBe(true);
    expect(isHazardActive(config, 4.9)).toBe(true);
    expect(isHazardActive(config, 5)).toBe(false);
    expect(isHazardActive(config, -1)).toBe(true); // wraps into [3, 5) mod 4
    expect(isHazardActive(config, -1.1)).toBe(false);
  });

  it('negative phaseS wraps to the same samples as the shifted wave', () => {
    const base: HazardCycleConfig = { periodS: 5, onDurationS: 2 };
    const shifted: HazardCycleConfig = { periodS: 5, onDurationS: 2, phaseS: -7 };
    for (let t = 0; t < 20; t += 0.25) {
      expect(isHazardActive(shifted, t)).toBe(isHazardActive(base, t + 7));
    }
  });

  it('onDuration equal to the period is always on', () => {
    const config: HazardCycleConfig = { periodS: 2, onDurationS: 2 };
    for (let t = 0; t < 4; t += 0.1) {
      expect(isHazardActive(config, t)).toBe(true);
    }
  });

  it('is deterministic: identical queries return identical results', () => {
    const config: HazardCycleConfig = { periodS: 4.2, onDurationS: 1.3, phaseS: 0.7 };
    for (let t = 0; t < 25; t += 1 / 60) {
      expect(isHazardActive(config, t)).toBe(isHazardActive(config, t));
    }
  });

  it('secondsToNextToggle matches the actual toggle instant', () => {
    const config: HazardCycleConfig = { periodS: 4, onDurationS: 1, phaseS: 1 };
    expect(secondsToNextToggle(config, 1)).toBeCloseTo(1, 9); // ON→OFF at t=2
    expect(secondsToNextToggle(config, 1.5)).toBeCloseTo(0.5, 9);
    expect(secondsToNextToggle(config, 3)).toBeCloseTo(2, 9); // OFF→ON at t=5
  });
});
