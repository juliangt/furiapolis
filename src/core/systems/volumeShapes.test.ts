import { describe, expect, it } from 'vitest';
import {
  isInsideBeam,
  isInsideOrientedBox,
  isInsideSphere,
  type HalfExtents,
  type Vec3Like,
} from './volumeShapes';

const ORIGIN: Vec3Like = { x: 0, y: 0, z: 0 };
const BOX: HalfExtents = { hx: 1, hy: 2, hz: 0.5 };

describe('isInsideOrientedBox', () => {
  it('behaves like an AABB at yaw 0', () => {
    expect(isInsideOrientedBox({ x: 0.9, y: 1.9, z: 0.4 }, ORIGIN, BOX, 0)).toBe(true);
    expect(isInsideOrientedBox({ x: 1.1, y: 0, z: 0 }, ORIGIN, BOX, 0)).toBe(false);
    expect(isInsideOrientedBox({ x: 0, y: -2.1, z: 0 }, ORIGIN, BOX, 0)).toBe(false);
  });

  it('boundary counts as inside', () => {
    expect(isInsideOrientedBox({ x: 1, y: 2, z: 0.5 }, ORIGIN, BOX, 0)).toBe(true);
  });

  it('yaw π/2 swaps the x and z axes', () => {
    // After a 90° rotation the world-z extent behaves like local-x (hx = 1),
    // and world-x like local-z (hz = 0.5).
    expect(isInsideOrientedBox({ x: 0, y: 0, z: 0.9 }, ORIGIN, BOX, Math.PI / 2)).toBe(true);
    expect(isInsideOrientedBox({ x: 0, y: 0, z: 1.1 }, ORIGIN, BOX, Math.PI / 2)).toBe(false);
    expect(isInsideOrientedBox({ x: 0.4, y: 0, z: 0 }, ORIGIN, BOX, Math.PI / 2)).toBe(true);
    expect(isInsideOrientedBox({ x: 0.6, y: 0, z: 0 }, ORIGIN, BOX, Math.PI / 2)).toBe(false);
  });

  it('yaw π/4 diagonal: local axes rotate into the xz diagonal', () => {
    const dir = Math.SQRT1_2;
    // Local +x tip (hx = 1) rotates to world (cos45, 0, −sin45): boundary in.
    expect(isInsideOrientedBox({ x: dir, y: 0, z: -dir }, ORIGIN, BOX, Math.PI / 4)).toBe(true);
    // A point just inside the rotated local corner (lx ≈ 0.81 ≤ hx, lz ≈ 0.46 ≤ hz).
    expect(isInsideOrientedBox({ x: 0.9, y: 0, z: -0.25 }, ORIGIN, BOX, Math.PI / 4)).toBe(true);
    // Just past the rotated hx wall (lx ≈ 1.13 > hx).
    expect(isInsideOrientedBox({ x: 1.2, y: 0, z: -0.4 }, ORIGIN, BOX, Math.PI / 4)).toBe(false);
    // The z constraint bites along world x at z = 0: hz·√2 ≈ 0.707.
    expect(isInsideOrientedBox({ x: 0.75, y: 0, z: 0 }, ORIGIN, BOX, Math.PI / 4)).toBe(false);
    expect(isInsideOrientedBox({ x: 0.7, y: 0, z: 0 }, ORIGIN, BOX, Math.PI / 4)).toBe(true);
  });

  it('offset center shifts the whole box', () => {
    const center: Vec3Like = { x: 10, y: 5, z: -3 };
    expect(isInsideOrientedBox({ x: 10.5, y: 5, z: -3.2 }, center, BOX, 0)).toBe(true);
    expect(isInsideOrientedBox({ x: 11.2, y: 5, z: -3 }, center, BOX, 0)).toBe(false);
    expect(isInsideOrientedBox({ x: 10, y: 2.9, z: -3 }, center, BOX, 0)).toBe(false);
  });

  it('negative yaw behaves symmetrically', () => {
    expect(isInsideOrientedBox({ x: 0, y: 0, z: 0.9 }, ORIGIN, BOX, -Math.PI / 2)).toBe(true);
    expect(isInsideOrientedBox({ x: 0, y: 0, z: 1.1 }, ORIGIN, BOX, -Math.PI / 2)).toBe(false);
  });
});

describe('isInsideSphere', () => {
  const center: Vec3Like = { x: 2, y: 3, z: 4 };

  it('contains interior and boundary points only', () => {
    expect(isInsideSphere(center, center, 1.5)).toBe(true);
    expect(isInsideSphere({ x: 2, y: 4.5, z: 4 }, center, 1.5)).toBe(true); // boundary
    expect(isInsideSphere({ x: 2, y: 4.6, z: 4 }, center, 1.5)).toBe(false);
  });

  it('is distance-based (boundary exactly on the surface is inside)', () => {
    expect(isInsideSphere({ x: 3, y: 3, z: 4 }, center, 1)).toBe(true); // exactly r away
    expect(isInsideSphere({ x: 3, y: 3, z: 4 }, center, 0.9)).toBe(false);
    expect(isInsideSphere({ x: 2.5, y: 3.3, z: 4.3 }, center, 0.7)).toBe(true); // d² ≈ 0.43 < 0.49
  });
});

describe('isInsideBeam (capsule segment)', () => {
  const base: Vec3Like = { x: 0, y: 1, z: 0 };
  const alongX = { x: 1, y: 0, z: 0 };
  const LENGTH = 6;
  const RADIUS = 0.4;

  it('contains points inside the shaft', () => {
    expect(isInsideBeam({ x: 3, y: 1.2, z: 0.3 }, base, alongX, LENGTH, RADIUS)).toBe(true);
    expect(isInsideBeam({ x: 3, y: 1.5, z: 0 }, base, alongX, LENGTH, RADIUS)).toBe(false);
  });

  it('normalizes unnormalized level-data directions', () => {
    expect(isInsideBeam({ x: 3, y: 1.2, z: 0.3 }, base, { x: 9, y: 0, z: 0 }, LENGTH, RADIUS)).toBe(true);
  });

  it('includes the base cap (before the base clamps to the sphere)', () => {
    expect(isInsideBeam({ x: -0.3, y: 1, z: 0 }, base, alongX, LENGTH, RADIUS)).toBe(true);
    expect(isInsideBeam({ x: -0.45, y: 1, z: 0 }, base, alongX, LENGTH, RADIUS)).toBe(false);
  });

  it('includes the tip cap (past the end clamps to the tip sphere)', () => {
    expect(isInsideBeam({ x: 6.3, y: 1, z: 0 }, base, alongX, LENGTH, RADIUS)).toBe(true);
    expect(isInsideBeam({ x: 6.45, y: 1, z: 0 }, base, alongX, LENGTH, RADIUS)).toBe(false);
    // Sideways past the tip is OUT (cap is a sphere, not a disc).
    expect(isInsideBeam({ x: 7, y: 1.3, z: 0 }, base, alongX, LENGTH, RADIUS)).toBe(false);
  });

  it('boundary counts as inside', () => {
    expect(isInsideBeam({ x: 3, y: 1.4, z: 0 }, base, alongX, LENGTH, RADIUS)).toBe(true);
    expect(isInsideBeam({ x: 6, y: 1, z: 0 }, base, alongX, LENGTH, RADIUS)).toBe(true);
  });

  it('works along an arbitrary diagonal direction', () => {
    const dir = { x: 0, y: 1, z: 1 }; // 45° up from base
    // Axis points are (0, 1 + s, s); s = 3 is 3 m along the beam (≤ length 5).
    expect(isInsideBeam({ x: 0, y: 4, z: 3 }, base, dir, 5, 0.4)).toBe(true); // on the axis
    expect(isInsideBeam({ x: 0.3, y: 4, z: 3 }, base, dir, 5, 0.4)).toBe(true); // 0.3 off-axis
    expect(isInsideBeam({ x: 0.5, y: 4, z: 3 }, base, dir, 5, 0.4)).toBe(false); // 0.5 off-axis
    expect(isInsideBeam({ x: 0, y: 5.5, z: 4.5 }, base, dir, 5, 0.4)).toBe(false); // past the tip
  });
});
