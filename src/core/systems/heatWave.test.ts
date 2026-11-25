import { describe, expect, it } from 'vitest';
import {
  createHeatWave,
  heatWaveBandHalfWidth,
  heatWaveBandWidth,
  isHeatWaveActive,
  isHeatWaveHit,
  isHeatWaveJumpable,
  tickHeatWave,
  type HeatWaveConfig,
} from './heatWave';

/** SPEC 08 §6 rule 5 example: 0.6 m band at 2.4 m/s → 0.25 s window. */
const CFG: HeatWaveConfig = {
  startRadiusM: 6,
  maxRadiusM: 34,
  speedMPerS: 2.4,
  jumpWindowS: 0.25,
  minWidthM: 0.6,
  heightM: 0.4,
};

describe('heat wave band width (jump-window contract)', () => {
  it('grows with speed x window when that exceeds the floor', () => {
    expect(heatWaveBandWidth(CFG)).toBeCloseTo(0.6, 9); // 2.4 * 0.25 = 0.6
  });

  it('honors the width floor when speed x window is narrower', () => {
    expect(
      heatWaveBandWidth({ ...CFG, speedMPerS: 1.5, minWidthM: 0.8 }),
    ).toBe(0.8);
  });

  it('isHeatWaveJumpable asserts the contract, not the arithmetic', () => {
    expect(isHeatWaveJumpable(CFG)).toBe(true);
    // Guaranteed by construction: the band is max(floor, speed x window).
    expect(isHeatWaveJumpable({ ...CFG, minWidthM: 0.1, jumpWindowS: 0.4 })).toBe(true);
  });

  it('half width feeds the hit test tolerance', () => {
    expect(heatWaveBandHalfWidth(CFG)).toBeCloseTo(0.3, 9);
  });
});

describe('tickHeatWave', () => {
  it('expands from the spawn radius by speed x delta', () => {
    const wave = { ...createHeatWave(CFG) };
    tickHeatWave(wave, CFG, 1);
    expect(wave.radiusM).toBeCloseTo(CFG.startRadiusM + CFG.speedMPerS, 9);
    expect(wave.finished).toBe(false);
  });

  it('finishes and clamps at maxRadius', () => {
    const wave = { ...createHeatWave(CFG), radiusM: CFG.maxRadiusM - 0.1 };
    tickHeatWave(wave, CFG, 1);
    expect(wave.radiusM).toBe(CFG.maxRadiusM);
    expect(wave.finished).toBe(true);
  });

  it('is inert once finished', () => {
    const wave = { radiusM: CFG.maxRadiusM, finished: true };
    tickHeatWave(wave, CFG, 1);
    expect(wave.radiusM).toBe(CFG.maxRadiusM);
  });

  it('band transit time equals the jump window (fairness bound)', () => {
    // The wave crosses a standing player's radius in width / speed seconds;
    // that MUST be >= jumpWindowS for the window contract to hold.
    const transitS = heatWaveBandWidth(CFG) / CFG.speedMPerS;
    expect(transitS).toBeGreaterThanOrEqual(CFG.jumpWindowS);
  });
});

describe('isHeatWaveHit', () => {
  const wave = { ...createHeatWave(CFG), radiusM: 20 };

  it('hits a grounded player inside the band', () => {
    expect(isHeatWaveHit(wave, CFG, 20, 0)).toBe(true);
    expect(isHeatWaveHit(wave, CFG, 20.29, 0)).toBe(true); // just inside +half
  });

  it('misses a player outside the band', () => {
    expect(isHeatWaveHit(wave, CFG, 20.5, 0)).toBe(false);
    expect(isHeatWaveHit(wave, CFG, 10, 0)).toBe(false);
  });

  it('misses a player whose feet cleared the wave height (the jump)', () => {
    expect(isHeatWaveHit(wave, CFG, 20, 0.4)).toBe(false);
    expect(isHeatWaveHit(wave, CFG, 20, 1.2)).toBe(false);
  });

  it('never hits before the wave leaves the spawn radius', () => {
    const fresh = createHeatWave(CFG); // radius = startRadius → inactive
    expect(isHeatWaveActive(fresh, CFG)).toBe(false);
    expect(isHeatWaveHit(fresh, CFG, CFG.startRadiusM, 0)).toBe(false);
  });

  it('never hits a finished wave', () => {
    const done = { radiusM: CFG.maxRadiusM, finished: true };
    expect(isHeatWaveHit(done, CFG, 30, 0)).toBe(false);
  });
});
