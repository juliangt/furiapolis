import { describe, expect, it } from 'vitest';
import {
  blendFov,
  gridTextureRepeat,
  hatchOverlayOpacity,
  planeSizeAtDistance,
} from './visionBackdropMath';

describe('planeSizeAtDistance', () => {
  it('matches the frustum cross-section: height = 2·d·tan(fov/2), width = height·aspect', () => {
    const s = planeSizeAtDistance(60, 16 / 9, 10);
    expect(s.height).toBeCloseTo(2 * 10 * Math.tan(Math.PI / 6), 10);
    expect(s.width).toBeCloseTo(s.height * (16 / 9), 10);
  });

  it('scales linearly with distance', () => {
    expect(planeSizeAtDistance(55, 1, 40).height).toBeCloseTo(
      planeSizeAtDistance(55, 1, 20).height * 2,
      10,
    );
  });

  it('grows with FOV', () => {
    expect(planeSizeAtDistance(90, 1, 10).height).toBeGreaterThan(
      planeSizeAtDistance(55, 1, 10).height,
    );
  });
});

describe('gridTextureRepeat', () => {
  it('divides the plane size by the cell size (2 m grid)', () => {
    expect(gridTextureRepeat(20, 10, 2)).toEqual({ width: 10, height: 5 });
  });

  it('returns zero repeat for a non-positive cell size (degenerate guard)', () => {
    expect(gridTextureRepeat(20, 10, 0)).toEqual({ width: 0, height: 0 });
    expect(gridTextureRepeat(20, 10, -1)).toEqual({ width: 0, height: 0 });
  });
});

describe('hatchOverlayOpacity', () => {
  const k = 12;
  const max = 0.4;

  it('is linear below saturation', () => {
    expect(hatchOverlayOpacity(0.05, k, max)).toBeCloseTo(0.05 * k * max, 10);
  });

  it('saturates at maxOpacity for dense fog', () => {
    expect(hatchOverlayOpacity(1, k, max)).toBeCloseTo(max, 10);
    expect(hatchOverlayOpacity(10, k, max)).toBeCloseTo(max, 10);
  });

  it('scales down with the pulse factor: a pulse-dissipated window reads clean', () => {
    // Unsaturated regime: opacity is proportional to density, so the pulse
    // residual factor (0.15) thins the hatch by the same proportion.
    const kUnsaturated = 5;
    const base = 0.12;
    const pulsed = base * 0.15;
    expect(hatchOverlayOpacity(pulsed, kUnsaturated, max)).toBeCloseTo(
      hatchOverlayOpacity(base, kUnsaturated, max) * 0.15,
      10,
    );
    expect(hatchOverlayOpacity(0, k, max)).toBe(0);
  });
});

describe('blendFov', () => {
  it('returns the base FOV at mix 0 and the Vision FOV at mix 1', () => {
    expect(blendFov(60, 55, 0)).toBe(60);
    expect(blendFov(60, 55, 1)).toBe(55);
  });

  it('interpolates linearly in between (smooth transition)', () => {
    expect(blendFov(60, 55, 0.5)).toBeCloseTo(57.5, 10);
    expect(blendFov(60, 55, 0.25)).toBeCloseTo(58.75, 10);
  });
});
