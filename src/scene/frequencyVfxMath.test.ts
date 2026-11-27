import { describe, expect, it } from 'vitest';
import {
  nodeProximityScale,
  ringOpacity,
  ringRadiusM,
  tetherRadiusM,
  tetherWavePhase,
  vfxProgress,
} from './frequencyVfxMath';

describe('vfxProgress', () => {
  it('ramps 0→1 and clamps outside the window', () => {
    expect(vfxProgress(0, 0.4)).toBe(0);
    expect(vfxProgress(0.2, 0.4)).toBe(0.5);
    expect(vfxProgress(0.4, 0.4)).toBe(1);
    expect(vfxProgress(-1, 0.4)).toBe(0);
    expect(vfxProgress(9, 0.4)).toBe(1);
    expect(vfxProgress(1, 0)).toBe(1);
  });
});

describe('ringRadiusM / ringOpacity (pulse shockwave, issue #195)', () => {
  it('blooms fast and settles at the payload radius (ease-out)', () => {
    const r = (t: number) => ringRadiusM(t, 0.5, 8);
    // Over half the visual distance covered in the first 25% of the window.
    expect(r(0.125)).toBeGreaterThan(4);
    // Half the window → ease-out at progress 0.5: 1 - (1-0.5)^3 = 0.875.
    expect(r(0.25)).toBeCloseTo(8 * 0.875, 6);
    expect(r(0.25)).toBeLessThan(8);
    expect(r(5)).toBe(8);
  });

  it('starts opaque and fades to 0', () => {
    expect(ringOpacity(0, 0.5)).toBe(1);
    expect(ringOpacity(0.25, 0.5)).toBe(0.5);
    expect(ringOpacity(0.5, 0.5)).toBe(0);
  });
});

describe('nodeProximityScale (issue #195 regression)', () => {
  const inner = 1.2;
  const outer = 2.5;
  const floor = 0.35;

  it('never reaches 0 near the camera — readable floor at close range', () => {
    // Regression: the old formula clamped to scale 0 within 1.2 m, so the
    // node indicator vanished when the player stood on it.
    expect(nodeProximityScale(0.5, inner, outer, floor)).toBe(floor);
    expect(nodeProximityScale(1.2, inner, outer, floor)).toBe(floor);
  });

  it('is full size beyond the outer distance', () => {
    expect(nodeProximityScale(2.5, inner, outer, floor)).toBe(1);
    expect(nodeProximityScale(6, inner, outer, floor)).toBe(1);
  });

  it('ramps linearly between inner and outer', () => {
    const mid = nodeProximityScale((inner + outer) / 2, inner, outer, floor);
    expect(mid).toBeCloseTo(floor + (1 - floor) / 2, 8);
  });
});

describe('tether helpers (issue #195)', () => {
  it('wave phase advances and wraps in [0, 1)', () => {
    expect(tetherWavePhase(0, 2)).toBe(0);
    expect(tetherWavePhase(0.25, 2)).toBeCloseTo(0.5, 8);
    const wrapped = tetherWavePhase(1.5, 2);
    expect(wrapped).toBeGreaterThanOrEqual(0);
    expect(wrapped).toBeLessThan(1);
  });

  it('tether thickens with channel progress', () => {
    expect(tetherRadiusM(0.03, 0)).toBeCloseTo(0.03, 10);
    expect(tetherRadiusM(0.03, 1)).toBeCloseTo(0.045, 10);
  });
});
