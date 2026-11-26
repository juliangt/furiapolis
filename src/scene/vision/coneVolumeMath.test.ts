import { describe, expect, it } from 'vitest';
import { isInsideCone } from '@/core/systems/detection';
import { WATCHER_DETECTION_CONFIG } from '@/core/config';
import { rimCirclePoints, sphericalCapParams, slantDistance } from './coneVolumeMath';

/**
 * Regression test for issue #117: the DRAWN cone must be the detection
 * volume (SPEC 04 §6 AC 3: drawn cone = real detection cone ±5%). The old
 * flat cone of axial depth `distance` had a rim whose slant distance
 * exceeded the real reach by `1/cos(halfAngle) − 1` ≈ 15% (Watcher defaults
 * 60° × 20 m) — points on the drawn surface were NOT inside `isInsideCone`.
 */

const ORIGIN = { x: 0, y: 0, z: 0 };
const FORWARD = { x: 0, y: 0, z: 1 };
const { coneAngle, coneDistance } = WATCHER_DETECTION_CONFIG;

describe('sphericalCapParams', () => {
  it('derives the cap that matches the detection test parameters', () => {
    const params = sphericalCapParams(20, Math.PI / 3);
    expect(params.radius).toBe(20);
    expect(params.thetaLength).toBeCloseTo(Math.PI / 6);
    expect(params.rimRadius).toBeCloseTo(20 * Math.sin(Math.PI / 6));
    expect(params.rimDepth).toBeCloseTo(20 * Math.cos(Math.PI / 6));
  });

  it('degenerates to a point rim at zero angle and a full cap at π', () => {
    expect(sphericalCapParams(10, 0).rimRadius).toBe(0);
    expect(sphericalCapParams(10, 0).rimDepth).toBe(10);
    expect(sphericalCapParams(10, Math.PI).rimRadius).toBeCloseTo(10);
    expect(sphericalCapParams(10, Math.PI).rimDepth).toBeCloseTo(0, 6);
  });
});

describe('drawn rim vs detection (issue #117 regression)', () => {
  it('every drawn rim point is inside isInsideCone (flat cone failed: 15% over)', () => {
    const rim = rimCirclePoints(coneDistance, coneAngle, 64);
    expect(rim.length).toBe(64);
    for (const point of rim) {
      // Nudge 0.1% inward: the drawn surface is the exact boundary and
      // `isInsideCone` is a closed test, so exact float equality on the rim
      // can round either way (the ±5% AC tolerance dwarfs this).
      const inner = { x: point.x * 0.999, y: point.y * 0.999, z: point.z * 0.999 };
      expect(isInsideCone(ORIGIN, FORWARD, inner, coneAngle, coneDistance)).toBe(true);
    }
  });

  it('every drawn rim point stays within ±5% of the detection slant reach', () => {
    for (const point of rimCirclePoints(coneDistance, coneAngle, 64)) {
      const slant = slantDistance(ORIGIN, point);
      expect(slant).toBeLessThanOrEqual(coneDistance * 1.05);
      expect(slant).toBeGreaterThanOrEqual(coneDistance * 0.95);
    }
  });

  it('the whole drawn surface (rim + inner parallels) is inside detection', () => {
    // Sample parallels of the spherical cap from the pole (axis) to the rim:
    // these are exactly the points the drawn mesh passes through.
    for (let k = 0; k <= 8; k += 1) {
      const theta = (k / 8) * (coneAngle / 2);
      for (let i = 0; i < 16; i += 1) {
        const phi = (i / 16) * Math.PI * 2;
        const point = {
          x: Math.sin(theta) * Math.cos(phi) * coneDistance * 0.999,
          y: Math.sin(theta) * Math.sin(phi) * coneDistance * 0.999,
          z: Math.cos(theta) * coneDistance * 0.999,
        };
        expect(isInsideCone(ORIGIN, FORWARD, point, coneAngle, coneDistance)).toBe(true);
      }
    }
  });

  it('interior points are inside detection and 6% beyond the drawn rim are outside', () => {
    const { rimRadius, rimDepth } = sphericalCapParams(coneDistance, coneAngle);
    // Interior: 94% of the drawn surface radius, same axial depth.
    const inside = { x: rimRadius * 0.94, y: 0, z: rimDepth };
    expect(isInsideCone(ORIGIN, FORWARD, inside, coneAngle, coneDistance)).toBe(true);
    // Just outside the drawn surface along the rim plane: the old flat cone's
    // rim slant was ~15% past the reach; 6% overshoot must NOT be detected.
    const outside = { x: rimRadius * 1.06, y: 0, z: rimDepth };
    expect(isInsideCone(ORIGIN, FORWARD, outside, coneAngle, coneDistance)).toBe(false);
  });

  it('rim points are evenly spaced around the axis', () => {
    const rim = rimCirclePoints(coneDistance, coneAngle, 8);
    const expected = coneDistance * Math.sin(coneAngle / 2);
    expect(rim[0].x).toBeCloseTo(expected, 6); // theta 0 → +X
    expect(rim[0].y).toBeCloseTo(0, 6);
    expect(rim[2].x).toBeCloseTo(0, 6); // theta π/2 → +Y
    expect(rim[2].y).toBeCloseTo(expected, 6);
    expect(rim.every((p) => Math.abs(p.z - rim[0].z) < 1e-9)).toBe(true);
  });
});
