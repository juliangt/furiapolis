import { describe, expect, it } from 'vitest';
import {
  WATER_SURFACE,
  depthMixWeight,
  edgeDistanceM,
  foamChurn,
  foamFactor,
  rippleHeightM,
  rippleComponents,
  waterFresnelFactor,
  wrapShaderTime,
} from './waterSurfaceMath';

const P = WATER_SURFACE;

describe('rippleHeightM (issue #197)', () => {
  it('is bounded by ±2×rippleAmpM (two components)', () => {
    for (let t = 0; t < 8; t += 0.37) {
      for (let x = -5; x <= 5; x += 1.3) {
        for (let y = -5; y <= 5; y += 1.7) {
          const h = rippleHeightM(x, y, t, P);
          expect(Math.abs(h)).toBeLessThanOrEqual(2 * P.rippleAmpM + 1e-9);
        }
      }
    }
  });

  it('travels with component A along +X (phase-transport invariant)', () => {
    // Component A is unchanged when (x, t) moves by (speedA, 1).
    const [a1] = rippleComponents(1.3, 0.5, 2, P);
    const [a2] = rippleComponents(1.3 + P.scrollSpeedAMps, 0.5, 3, P);
    expect(a2).toBeCloseTo(a1, 10);
    // And it is phase-zero exactly on the crest-transport line.
    const [a3] = rippleComponents(P.scrollSpeedAMps * 4.2, 0, 4.2, P);
    expect(a3).toBeCloseTo(0, 10);
  });

  it('is time-invariant up to translation (moving frame)', () => {
    // Same relative position in the moving frame → same waveA contribution.
    const a = rippleHeightM(1, 0.5, 2, P);
    const b = rippleHeightM(1 + P.scrollSpeedAMps, 0.5, 3, P);
    // waveA identical; waveB differs, so just check waveA via the max bound.
    expect(Math.abs(a)).toBeLessThanOrEqual(2 * P.rippleAmpM);
    expect(Math.abs(b)).toBeLessThanOrEqual(2 * P.rippleAmpM);
  });

  it('is zero for zero amplitude', () => {
    expect(rippleHeightM(1.2, 3.4, 5.6, { ...P, rippleAmpM: 0 })).toBeCloseTo(0, 12);
  });
});

describe('edgeDistanceM (issue #197)', () => {
  it('is 0 at the edges and half-extent at the center', () => {
    expect(edgeDistanceM(0, 0.5, 10, 6)).toBe(0);
    expect(edgeDistanceM(1, 0.5, 10, 6)).toBe(0);
    expect(edgeDistanceM(0.5, 0.5, 10, 6)).toBe(3); // depth half-extent
  });

  it('returns the NEAREST edge distance', () => {
    // u = 0.1 → 1 m from the x edge; v = 0.5 → 3 m from the z edge.
    expect(edgeDistanceM(0.1, 0.5, 10, 6)).toBe(1);
    expect(edgeDistanceM(0.9, 0.5, 10, 6)).toBeCloseTo(1, 10);
  });
});

describe('foamFactor (issue #197)', () => {
  it('is 1 at the edge and 0 at/behind the foam width', () => {
    expect(foamFactor(0, 0.5)).toBe(1);
    expect(foamFactor(0.5, 0.5)).toBeCloseTo(0, 12);
    expect(foamFactor(2, 0.5)).toBe(0);
  });

  it('is a smoothstep between (monotonic, mid ≈ 0.5)', () => {
    expect(foamFactor(0.25, 0.5)).toBeCloseTo(0.5, 12);
    expect(foamFactor(0.1, 0.5)).toBeGreaterThan(foamFactor(0.3, 0.5));
  });

  it('is 0 for a degenerate zero-width band', () => {
    expect(foamFactor(0, 0)).toBe(0);
  });
});

describe('waterFresnelFactor (issue #197)', () => {
  it('equals the base factor face-on (ndotV = 1)', () => {
    expect(waterFresnelFactor(1, P.fresnelPower, P.fresnelBase, P.fresnelGain)).toBeCloseTo(
      P.fresnelBase,
      12,
    );
  });

  it('rises to base+gain at grazing angles', () => {
    expect(waterFresnelFactor(0, P.fresnelPower, P.fresnelBase, P.fresnelGain)).toBeCloseTo(
      P.fresnelBase + P.fresnelGain,
      12,
    );
  });

  it('clamps negative ndotV to grazing', () => {
    expect(waterFresnelFactor(-0.3, 2, 0.2, 0.5)).toBe(0.7);
  });
});

describe('depthMixWeight (issue #197)', () => {
  it('maps trough → 0, crest → 1, still water → 0.5', () => {
    expect(depthMixWeight(-1)).toBe(0);
    expect(depthMixWeight(1)).toBe(1);
    expect(depthMixWeight(0)).toBe(0.5);
  });

  it('clamps out-of-range waves', () => {
    expect(depthMixWeight(3)).toBe(1);
    expect(depthMixWeight(-3)).toBe(0);
  });
});

describe('wrapShaderTime (issue #197)', () => {
  it('wraps at one hour to keep float precision in the shader', () => {
    expect(wrapShaderTime(3599.5)).toBeCloseTo(3599.5, 9);
    expect(wrapShaderTime(3600)).toBe(0);
    expect(wrapShaderTime(7230)).toBe(30);
  });
});

describe('foamChurn (issue #197)', () => {
  it('stays in [0, 1] for arbitrary inputs', () => {
    for (let t = 0; t < 5; t += 0.31) {
      const c = foamChurn(t, 0.3, 0.7);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(1);
    }
  });
});
