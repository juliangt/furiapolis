import { describe, expect, it } from 'vitest';
import { angularGap, isCraneAligned, wrapAngle } from './craneAlignment';

describe('wrapAngle', () => {
  it('wraps into [0, 2π)', () => {
    expect(wrapAngle(0)).toBe(0);
    expect(wrapAngle(Math.PI * 2)).toBe(0);
    expect(wrapAngle(-Math.PI / 2)).toBeCloseTo((Math.PI * 3) / 2, 10);
    expect(wrapAngle(Math.PI * 5)).toBeCloseTo(Math.PI, 10);
  });
});

describe('angularGap', () => {
  it('measures the smallest arc, across the ±π boundary too', () => {
    expect(angularGap(0.1, 0.4)).toBeCloseTo(0.3, 10);
    expect(angularGap(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(0.2, 10);
    expect(angularGap(-3.1, 3.1)).toBeCloseTo(Math.PI * 2 - 6.2, 9);
    expect(angularGap(1, 1)).toBe(0);
  });
});

describe('isCraneAligned (PUZ-03-B)', () => {
  const tol = 0.2;

  it('accepts angles inside the tolerance window', () => {
    expect(isCraneAligned(-Math.PI / 2, -Math.PI / 2, tol)).toBe(true);
    expect(isCraneAligned(-Math.PI / 2 + 0.19, -Math.PI / 2, tol)).toBe(true);
    expect(isCraneAligned(-Math.PI / 2 - 0.19, -Math.PI / 2, tol)).toBe(true);
  });

  it('rejects angles outside the window', () => {
    expect(isCraneAligned(-Math.PI / 2 + 0.21, -Math.PI / 2, tol)).toBe(false);
    expect(isCraneAligned(0, -Math.PI / 2, tol)).toBe(false);
  });

  it('is wrap-aware across the ±π boundary', () => {
    expect(isCraneAligned(Math.PI - 0.05, -Math.PI - 0.05 + Math.PI * 2, tol)).toBe(true);
    expect(isCraneAligned(-3.1, 3.1, 0.1)).toBe(true);
    expect(isCraneAligned(-3.1, 3.1, 0.05)).toBe(false);
  });
});
