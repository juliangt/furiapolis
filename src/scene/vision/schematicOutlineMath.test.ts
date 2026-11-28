import { describe, expect, it } from 'vitest';
import {
  farDistanceAttenuation,
  normalEdge,
  perspectiveDepthToViewZ,
  robertsCrossDepthEdge,
  smoothstep,
} from './schematicOutlineMath';

describe('perspectiveDepthToViewZ', () => {
  it('maps depth 0 to -near and depth 1 to -far', () => {
    expect(perspectiveDepthToViewZ(0, 0.1, 100)).toBeCloseTo(-0.1, 8);
    expect(perspectiveDepthToViewZ(1, 0.1, 100)).toBeCloseTo(-100, 6);
  });

  it('is the inverse of three.js viewZToPerspectiveDepth', () => {
    // three: depth = ((near + viewZ) * far) / ((far - near) * viewZ)
    const near = 0.1;
    const far = 500;
    for (const viewZ of [-1, -5, -42.7, -300]) {
      const depth = ((near + viewZ) * far) / ((far - near) * viewZ);
      expect(perspectiveDepthToViewZ(depth, near, far)).toBeCloseTo(viewZ, 6);
    }
  });

  it('is monotonic: larger depth = farther distance', () => {
    expect(perspectiveDepthToViewZ(0.9, 0.1, 100)).toBeLessThan(
      perspectiveDepthToViewZ(0.3, 0.1, 100),
    );
  });
});

describe('robertsCrossDepthEdge', () => {
  it('is 0 on flat surfaces (all samples equal)', () => {
    expect(robertsCrossDepthEdge(10, 10, 10, 10, 10, 0.02, 0.5)).toBe(0);
  });

  it('is 1 above the threshold (beyond the AA ramp)', () => {
    // diff 1 m over a 10 m fragment: metric 0.1 >> threshold 0.02.
    expect(robertsCrossDepthEdge(11, 10, 10, 10, 10, 0.02, 0.5)).toBe(1);
    expect(robertsCrossDepthEdge(10, 11, 10, 10, 10, 0.02, 0.5)).toBe(1);
  });

  it('is ~0.5 at the threshold center (AA ramp midpoint)', () => {
    const edge = robertsCrossDepthEdge(10.2, 10, 10, 10, 10, 0.02, 0.5);
    expect(edge).toBeCloseTo(0.5, 5);
  });

  it('takes the max of the two cross differences', () => {
    // d1 = |z1 - z3| = 0, d2 = |z2 - z4| = 1 m → fires like the 1 m case.
    expect(robertsCrossDepthEdge(10, 11, 10, 10, 10, 0.02, 0.5)).toBe(1);
  });

  it('is relative: the same ratio fires at any distance', () => {
    // 2% discontinuity at 10 m and at 100 m both sit at the threshold.
    const near = robertsCrossDepthEdge(10.2, 10, 10, 10, 10, 0.02, 0.5);
    const far = robertsCrossDepthEdge(102, 100, 100, 100, 100, 0.02, 0.5);
    expect(far).toBeCloseTo(near, 5);
  });

  it('does not divide by zero for a fragment at the camera plane', () => {
    expect(robertsCrossDepthEdge(0, 1, 0, 1, 0, 0.02, 0.5)).toBe(1);
  });
});

describe('normalEdge', () => {
  it('is 0 below and 1 above the ramp', () => {
    expect(normalEdge(0, 0.25, 0.5)).toBe(0);
    expect(normalEdge(0.5, 0.25, 0.5)).toBe(1);
  });

  it('is ~0.5 at the threshold center', () => {
    expect(normalEdge(0.25, 0.25, 0.5)).toBeCloseTo(0.5, 5);
  });
});

describe('farDistanceAttenuation', () => {
  it('is 1 before the fade start', () => {
    expect(farDistanceAttenuation(5, 40, 80)).toBe(1);
    expect(farDistanceAttenuation(40, 40, 80)).toBe(1);
  });

  it('is 0 at and past the fade end', () => {
    expect(farDistanceAttenuation(80, 40, 80)).toBe(0);
    expect(farDistanceAttenuation(120, 40, 80)).toBe(0);
  });

  it('ramps monotonically between start and end', () => {
    const a = farDistanceAttenuation(50, 40, 80);
    const b = farDistanceAttenuation(70, 40, 80);
    expect(a).toBeGreaterThan(b);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(0);
  });
});

describe('smoothstep', () => {
  it('clamps outside the ramp', () => {
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
  });

  it('matches the canonical curve at t = 0.5', () => {
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep(0, 1, 0.25)).toBeCloseTo(0.15625, 12);
  });
});
