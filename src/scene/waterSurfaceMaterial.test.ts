import { describe, expect, it } from 'vitest';
import { makeWaterSurfaceMaterial } from './waterSurfaceMaterial';
import { WATER_SURFACE } from './waterSurfaceMath';

describe('makeWaterSurfaceMaterial (issue #197)', () => {
  it('exposes the wave/tint/foam uniforms derived from the params', () => {
    const mat = makeWaterSurfaceMaterial('#3e7f96', WATER_SURFACE);
    const u = mat.uniforms;
    expect(u.uRippleAmp.value).toBe(WATER_SURFACE.rippleAmpM);
    expect(u.uRippleK.value).toBeCloseTo((2 * Math.PI) / WATER_SURFACE.rippleLengthM, 12);
    expect(u.uSpeedA.value).toBe(WATER_SURFACE.scrollSpeedAMps);
    expect(u.uSpeedB.value).toBe(WATER_SURFACE.scrollSpeedBMps);
    expect(u.uFoamStrength.value).toBe(WATER_SURFACE.foamStrength);
    expect(u.uFresnelPower.value).toBe(WATER_SURFACE.fresnelPower);
    expect(u.uTime.value).toBe(0);
    // Foam width clamped into usable UV range.
    expect(u.uFoamWidthU.value).toBeLessThanOrEqual(0.45);
    expect(u.uFoamWidthU.value).toBeGreaterThan(0);
    mat.dispose();
  });

  it('is transparent and fog-aware (surface must blend with the chamber)', () => {
    const mat = makeWaterSurfaceMaterial('#123456');
    expect(mat.transparent).toBe(true);
    expect(mat.fog).toBe(true);
    expect(mat.vertexShader).toContain('uRippleAmp');
    expect(mat.fragmentShader).toContain('uFoamWidthU');
    mat.dispose();
  });
});
