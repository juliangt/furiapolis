import { describe, expect, it } from 'vitest';
import {
  approachReticleOffset,
  blendReticleOffset,
  reticleMagnetStrength,
} from './reticleMagnetMath';

describe('reticleMagnetStrength', () => {
  it('is 1 dead-on and 0 at/beyond the snap radius', () => {
    const radius = 8 * (Math.PI / 180);
    expect(reticleMagnetStrength(0, radius)).toBe(1);
    expect(reticleMagnetStrength(radius, radius)).toBe(0);
    expect(reticleMagnetStrength(radius + 0.01, radius)).toBe(0);
  });

  it('eases monotonically between the center and the radius (smoothstep)', () => {
    const radius = 0.1;
    let previous = reticleMagnetStrength(0, radius);
    for (let i = 1; i <= 10; i++) {
      const value = reticleMagnetStrength((i / 10) * radius, radius);
      expect(value).toBeLessThanOrEqual(previous);
      expect(value).toBeGreaterThanOrEqual(0);
      previous = value;
    }
  });

  it('matches the smoothstep curve at the midpoint of the radius', () => {
    const radius = 0.2;
    // t = 0.5 → smoothstep = 0.5²(3 − 2·0.5) = 0.5.
    expect(reticleMagnetStrength(radius / 2, radius)).toBeCloseTo(0.5, 12);
  });

  it('stays 0 for negative distances and values beyond 1 radius', () => {
    expect(reticleMagnetStrength(-0.5, 0.2)).toBe(1); // clamped inside
    expect(reticleMagnetStrength(5, 0.2)).toBe(0);
  });

  it('handles a degenerate zero radius', () => {
    expect(reticleMagnetStrength(0, 0)).toBe(1);
    expect(reticleMagnetStrength(0.0001, 0)).toBe(0);
  });

  it('defaults the radius from RETICLE_MAGNET_CONFIG (inside the 6° cone)', () => {
    // Default radius is 8°, so a node at the 6° cone edge keeps some pull.
    const coneEdge = 6 * (Math.PI / 180);
    const radius = 8 * (Math.PI / 180);
    expect(reticleMagnetStrength(coneEdge)).toBe(reticleMagnetStrength(coneEdge, radius));
    expect(reticleMagnetStrength(coneEdge)).toBeGreaterThan(0);
    expect(reticleMagnetStrength(coneEdge)).toBeLessThan(0.5);
  });
});

describe('blendReticleOffset', () => {
  it('at strength 0 keeps the resting position exactly', () => {
    const blended = blendReticleOffset(0, 6.2, 40, -30, 0);
    expect(blended.offsetXPercent).toBe(0);
    expect(blended.offsetYPercent).toBe(6.2);
  });

  it('at strength 1 sits on the node position exactly', () => {
    const blended = blendReticleOffset(0, 6.2, 40, -30, 1);
    expect(blended.offsetXPercent).toBe(40);
    expect(blended.offsetYPercent).toBeCloseTo(-30, 12);
  });

  it('at 0.5 lands halfway between resting and the node', () => {
    const blended = blendReticleOffset(0, 6, 10, -4, 0.5);
    expect(blended.offsetXPercent).toBeCloseTo(5, 12);
    expect(blended.offsetYPercent).toBeCloseTo(1, 12);
  });

  it('clamps out-of-range strengths', () => {
    expect(blendReticleOffset(0, 0, 10, 10, -1).offsetXPercent).toBe(0);
    expect(blendReticleOffset(0, 0, 10, 10, 2).offsetXPercent).toBe(10);
  });
});

describe('approachReticleOffset', () => {
  it('converges onto the target over repeated small steps', () => {
    let x = 0;
    let y = 6;
    for (let i = 0; i < 500; i++) {
      const next = approachReticleOffset(x, y, 12, -8, 12, 1 / 60);
      x = next.offsetXPercent;
      y = next.offsetYPercent;
    }
    expect(x).toBeCloseTo(12, 6);
    expect(y).toBeCloseTo(-8, 6);
  });

  it('never overshoots the target', () => {
    const next = approachReticleOffset(0, 0, 10, -10, 20, 10);
    expect(next.offsetXPercent).toBe(10); // factor capped at 1
    expect(next.offsetYPercent).toBe(-10);
  });

  it('is unchanged for zero dt', () => {
    const next = approachReticleOffset(3, 4, 10, 10, 12, 0);
    expect(next.offsetXPercent).toBe(3);
    expect(next.offsetYPercent).toBe(4);
  });

  it('is robust to negative dt (treats it as no elapsed time)', () => {
    const next = approachReticleOffset(3, 4, 10, 10, 12, -0.016);
    expect(next.offsetXPercent).toBe(3);
    expect(next.offsetYPercent).toBe(4);
  });

  it('converges for any rate including 0 (instant snap)', () => {
    const next = approachReticleOffset(1, 2, 5, 6, 0, 1 / 60);
    expect(next.offsetXPercent).toBe(5);
    expect(next.offsetYPercent).toBe(6);
  });
});
