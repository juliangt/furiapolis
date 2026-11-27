import { describe, expect, it } from 'vitest';
import {
  REFLECTOR_BEAM,
  SHAFT_BEAM,
  beamConeParams,
  endFade,
  fresnelFactor,
} from './volumetricBeamMath';

describe('fresnelFactor', () => {
  it('returns the base floor looking straight down the normal (face-on)', () => {
    expect(fresnelFactor(1, SHAFT_BEAM.fresnelPower, 0.35, 0.65)).toBeCloseTo(0.35);
    expect(fresnelFactor(-1, 2, 0.18, 0.82)).toBeCloseTo(0.18); // abs → same
  });

  it('returns base + gain at grazing angles (silhouette rim)', () => {
    expect(fresnelFactor(0, 1.6, 0.35, 0.65)).toBeCloseTo(1);
  });

  it('interpolates monotonically between face-on and rim', () => {
    const face = fresnelFactor(0.9, 2, 0.2, 0.8);
    const mid = fresnelFactor(0.5, 2, 0.2, 0.8);
    const rim = fresnelFactor(0, 2, 0.2, 0.8);
    expect(face).toBeLessThan(mid);
    expect(mid).toBeLessThan(rim);
    expect(rim).toBeCloseTo(1);
  });

  it('clamps out-of-range dot products', () => {
    expect(fresnelFactor(5, 2, 0.2, 0.8)).toBeCloseTo(0.2);
    expect(fresnelFactor(-5, 2, 0.2, 0.8)).toBeCloseTo(0.2);
  });

  it('is symmetric around zero (double-sided surfaces)', () => {
    expect(fresnelFactor(0.3, 1.5, 0.3, 0.7)).toBeCloseTo(fresnelFactor(-0.3, 1.5, 0.3, 0.7));
  });
});

describe('endFade', () => {
  it('fades to 0 exactly at both ends and stays 1 in the middle', () => {
    expect(endFade(0, 0.22)).toBe(0);
    expect(endFade(1, 0.22)).toBe(0);
    expect(endFade(0.5, 0.22)).toBe(1);
  });

  it('is 1 beyond the fade fraction (no mid-shaft attenuation)', () => {
    expect(endFade(0.25, 0.22)).toBe(1);
    expect(endFade(0.75, 0.22)).toBe(1);
  });

  it('rises monotonically inside the head fade', () => {
    const a = endFade(0.05, 0.22);
    const b = endFade(0.15, 0.22);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThan(1);
  });

  it('clamps fadeFraction to 0.5 (full-length fade)', () => {
    expect(endFade(0.5, 0.9)).toBe(1);
    // Full-length fade: smoothstep ramp reaches 0.5 at the quarter points.
    expect(endFade(0.25, 0.9)).toBeCloseTo(0.5, 5);
    expect(endFade(0.75, 0.9)).toBeCloseTo(0.5, 5);
    expect(endFade(0, 0.9)).toBe(0);
    expect(endFade(1, 0.9)).toBe(0);
  });

  it('zero fade fraction disables fading entirely', () => {
    expect(endFade(0, 0)).toBe(1);
    expect(endFade(1, 0)).toBe(1);
    expect(endFade(0.3, 0)).toBe(1);
  });
});

describe('beamConeParams', () => {
  it('derives the base radius from the half-angle tangent and reach', () => {
    const { baseRadius, length, mouthRadius } = beamConeParams(Math.PI / 6, 20);
    expect(length).toBe(20);
    expect(mouthRadius).toBe(0.08);
    expect(baseRadius).toBeCloseTo(Math.tan(Math.PI / 12) * 20);
  });

  it('never returns a radius smaller than the mouth radius', () => {
    const { baseRadius } = beamConeParams(0.0001, 1);
    expect(baseRadius).toBeGreaterThanOrEqual(0.08);
  });

  it('grows with the cone angle', () => {
    expect(beamConeParams(0.8, 10).baseRadius).toBeGreaterThan(
      beamConeParams(0.4, 10).baseRadius,
    );
  });
});

describe('tuned parameter sets', () => {
  it('shaft beam factors compose into [0, 1] peak alpha range', () => {
    const max = fresnelFactor(0, SHAFT_BEAM.fresnelPower, SHAFT_BEAM.fresnelBase, SHAFT_BEAM.fresnelGain);
    expect(max).toBeCloseTo(1);
    expect(SHAFT_BEAM.endFadeFraction).toBeGreaterThan(0);
    expect(SHAFT_BEAM.endFadeFraction).toBeLessThan(0.5);
  });

  it('reflector beam peak stays subtle (never opaque)', () => {
    expect(REFLECTOR_BEAM.peakOpacity).toBeLessThan(0.5);
    expect(
      REFLECTOR_BEAM.fresnelBase + REFLECTOR_BEAM.fresnelGain,
    ).toBeCloseTo(1);
  });
});
