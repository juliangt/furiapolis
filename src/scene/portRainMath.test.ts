import { describe, expect, it } from 'vitest';
import {
  crossedStripSpec,
  crossedStripTriCount,
  rainTiltRad,
  rainWorldY,
} from './portRainMath';
import { PORT_RAIN_CONFIG } from '@/core/config';

describe('rainTiltRad (issue #193)', () => {
  it('is 0 for vertical rain (no drift)', () => {
    expect(rainTiltRad(0, 9)).toBe(0);
  });

  it('aligns the streak with the wind velocity for PORT_RAIN_CONFIG values', () => {
    const tilt = rainTiltRad(PORT_RAIN_CONFIG.driftX, PORT_RAIN_CONFIG.fallSpeedMps);
    expect(tilt).toBe(Math.atan2(1.2, 9));
    expect(tilt).toBeGreaterThan(0); // drift along +X tilts toward +X
    expect(tilt).toBeLessThan(Math.PI / 4);
  });

  it('keeps the streak axis colinear with the fall velocity vector', () => {
    const drift = 1.2;
    const fall = 9;
    const phi = rainTiltRad(drift, fall);
    // Streak axis after rotation: (-sinφ, cosφ), colinear with (-drift, +fall).
    const v = Math.hypot(drift, fall);
    expect(-Math.sin(phi)).toBeCloseTo(-drift / v, 8);
    expect(Math.cos(phi)).toBeCloseTo(fall / v, 8);
  });
});

describe('rainWorldY (issue #193 regression)', () => {
  it('places the drop at player height + drop height (downward fall)', () => {
    // Regression: the old `py + hy - drop.y` on a DECREASING drop.y moved
    // the rain upward from py to py + 2·hy. The fix is a plain sum.
    expect(rainWorldY(10, 5)).toBe(15);
    expect(rainWorldY(10, -11)).toBe(-1); // below the anchor after falling
  });
});

describe('crossedStripSpec (issue #193)', () => {
  it('is 2 quads: 8 vertices, 4 triangles', () => {
    const spec = crossedStripSpec();
    expect(spec.positions).toHaveLength(8 * 3);
    expect(spec.indices).toHaveLength(4 * 3);
    expect(crossedStripTriCount()).toBe(4);
  });

  it('has both strips sharing the Y axis (crossed planes)', () => {
    const spec = crossedStripSpec();
    // Quad A: z = 0 for all 4 verts; quad B: x = 0 for all 4 verts.
    for (let i = 0; i < 4; i++) expect(spec.positions[i * 3 + 2]).toBe(0);
    for (let i = 4; i < 8; i++) expect(spec.positions[i * 3 + 0]).toBe(0);
  });
});
