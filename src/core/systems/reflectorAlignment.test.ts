import { describe, expect, it } from 'vitest';
import {
  angularDistanceRad,
  reflectorIsAligned,
  reflectorYawFromDirection,
} from './reflectorAlignment';
import { reflectorAimDirection } from './reflectorFocus';

/**
 * PUZ-05-A pure rules (SPEC 09 §N5, E13 part 4): wrapped yaw comparisons,
 * the focus-direction → yaw inverse, and the tolerance boundary.
 */
describe('reflectorAlignment — PUZ-05-A rules', () => {
  it('measures angular distance wrapped into [0, π]', () => {
    expect(angularDistanceRad(0, 0)).toBe(0);
    expect(angularDistanceRad(Math.PI / 2, 0)).toBeCloseTo(Math.PI / 2, 12);
    // The ±π seam: a rotor at −π+ε vs a target at π−ε are the SAME angle.
    expect(angularDistanceRad(-Math.PI + 0.01, Math.PI - 0.01)).toBeCloseTo(0.02, 12);
    expect(angularDistanceRad(-3, 3)).toBeCloseTo(2 * Math.PI - 6, 12);
  });

  it('inverts reflectorAimDirection exactly (roundtrip over the wrap seam)', () => {
    for (const yaw of [0, 0.4, Math.PI / 2, Math.PI, -Math.PI / 2, -3]) {
      const direction = reflectorAimDirection(yaw, Math.PI / 5);
      expect(reflectorYawFromDirection(direction)).toBeCloseTo(
        ((yaw + Math.PI) % (2 * Math.PI)) - Math.PI === -Math.PI
          ? Math.PI
          : (((yaw + Math.PI) % (2 * Math.PI)) - Math.PI),
        12,
      );
    }
  });

  it('aligns only within tolerance (±90° off the parked aim = the shadow yaw)', () => {
    const tol = 0.12;
    // Parked across (π), shadow along (−π/2): 90° off → NOT aligned.
    expect(reflectorIsAligned(Math.PI, -Math.PI / 2, tol)).toBe(false);
    // Parking ON the shadow yaw → aligned.
    expect(reflectorIsAligned(-Math.PI / 2, -Math.PI / 2, tol)).toBe(true);
    // Boundary: just inside tolerance → aligned (the parking window).
    expect(reflectorIsAligned(-Math.PI / 2 + 0.119, -Math.PI / 2, tol)).toBe(true);
    expect(reflectorIsAligned(-Math.PI / 2 + 0.121, -Math.PI / 2, tol)).toBe(false);
    // Wrap seam: yaw π−0.05 vs target −π+0.05 → aligned (same angle).
    expect(reflectorIsAligned(Math.PI - 0.05, -Math.PI + 0.05, tol)).toBe(true);
  });
});
