import { describe, expect, it } from 'vitest';
import {
  shadowFollowTransform,
  shadowLightBasis,
  shadowTexelWorldSizeM,
} from './shadowFollowMath';

/** Straight-down key light (N1-style: position [0, 40, 0]). */
const DOWN = { x: 0, y: -1, z: 0 };
describe('shadowTexelWorldSizeM', () => {
  it('is 2·extent / mapSize', () => {
    expect(shadowTexelWorldSizeM(32, 2048)).toBeCloseTo(64 / 2048, 10);
    expect(shadowTexelWorldSizeM(60, 1024)).toBeCloseTo(120 / 1024, 10);
  });

  it('guards against a zero map size', () => {
    expect(shadowTexelWorldSizeM(32, 0)).toBe(64);
  });
});

describe('shadowLightBasis', () => {
  it('builds orthonormal axes for a vertical light (falls back to +X right)', () => {
    const { right, lateralUp } = shadowLightBasis(DOWN);
    expect(right.x).toBeCloseTo(1);
    // lateralUp = cross(+X, down) = -Z.
    expect(lateralUp.z).toBeCloseTo(-1);
  });

  it('builds orthonormal axes for a slanted light', () => {
    const { right, lateralUp } = shadowLightBasis({ x: -1, y: -1, z: 0 });
    // Both axes unit length and perpendicular to the direction.
    const rl = Math.hypot(right.x, right.y, right.z);
    const ul = Math.hypot(lateralUp.x, lateralUp.y, lateralUp.z);
    expect(rl).toBeCloseTo(1, 6);
    expect(ul).toBeCloseTo(1, 6);
    const dotRU = right.x * lateralUp.x + right.y * lateralUp.y + right.z * lateralUp.z;
    expect(dotRU).toBeCloseTo(0, 6);
    const dotRDir = right.x * -1 + right.y * -1;
    expect(dotRDir).toBeCloseTo(0, 6);
  });
});

describe('shadowFollowTransform (issue #192)', () => {
  const MAP = 2048;
  const MAX = 32;

  it('centers the frustum on the player, preserving direction and distance', () => {
    // Straight-down light 40 m above: target on the player, light 40 m up.
    const t = shadowFollowTransform({ x: 210, y: 0, z: 18 }, DOWN, 40, 32, MAP, MAX);
    expect(t.targetX).toBeCloseTo(210, 5);
    expect(t.targetZ).toBeCloseTo(18, 5);
    expect(t.lightY - t.targetY).toBeCloseTo(40, 5);
    // Level 2 playable space (x≈203..231) now sits inside the frustum.
    expect(t.lightX).toBeCloseTo(t.targetX, 5);
    expect(t.lightZ).toBeCloseTo(t.targetZ, 5);
  });

  it('snaps the center to texel increments in light space (no swimming)', () => {
    const texel = shadowTexelWorldSizeM(32, MAP);
    const a = shadowFollowTransform({ x: 0.001, y: 0, z: 0 }, DOWN, 40, 32, MAP, MAX);
    const b = shadowFollowTransform({ x: texel / 4, y: 0, z: 0 }, DOWN, 40, 32, MAP, MAX);
    // Quarter-texel player movement must not move the snapped center.
    expect(a.targetX).toBeCloseTo(b.targetX, 8);
    expect(a.targetZ).toBeCloseTo(b.targetZ, 8);
    // A full-texel step moves the center exactly one texel.
    const c = shadowFollowTransform({ x: texel, y: 0, z: 0 }, DOWN, 40, 32, MAP, MAX);
    expect(c.targetX - a.targetX).toBeCloseTo(texel, 8);
  });

  it('clamps oversized extents to the max (texel density floor)', () => {
    // Level 7 uses extent 120: the transform must behave as if extent=32.
    const t = shadowFollowTransform({ x: 50, y: 0, z: 50 }, { x: 0, y: -2, z: 0 }, 120, 120, 1024, MAX);
    const texel32 = shadowTexelWorldSizeM(32, 1024);
    const snapped = Math.round(50 / texel32) * texel32;
    expect(t.targetX).toBeCloseTo(snapped, 8);
  });

  it('keeps a slanted level light vector (direction preserved)', () => {
    // N2-style key at [218, 34, 18]: dir = -position, distance = |position|.
    const pos = { x: 218, y: 34, z: 18 };
    const distance = Math.hypot(pos.x, pos.y, pos.z);
    const t = shadowFollowTransform({ x: 218, y: 9, z: 18 }, { x: -pos.x, y: -pos.y, z: -pos.z }, distance, 32, MAP, MAX);
    const vx = t.lightX - t.targetX;
    const vy = t.lightY - t.targetY;
    const vz = t.lightZ - t.targetZ;
    const scale = distance / Math.hypot(vx, vy, vz);
    expect(vx * scale).toBeCloseTo(pos.x, 5);
    expect(vy * scale).toBeCloseTo(pos.y, 5);
    expect(vz * scale).toBeCloseTo(pos.z, 5);
  });
});
