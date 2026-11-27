import { describe, expect, it } from 'vitest';
import { VISION_CONFIG } from '@/core/config';
import { luminance, twoTone } from './schematicShadingMath';

describe('luminance', () => {
  it('is the Rec. 709 dot product', () => {
    expect(luminance(1, 0, 0)).toBeCloseTo(0.2126, 10);
    expect(luminance(0, 1, 0)).toBeCloseTo(0.7152, 10);
    expect(luminance(0, 0, 1)).toBeCloseTo(0.0722, 10);
    expect(luminance(1, 1, 1)).toBeCloseTo(1, 10);
    expect(luminance(0, 0, 0)).toBe(0);
  });

  it('weights green most (perceptual brightness)', () => {
    expect(luminance(0, 1, 0)).toBeGreaterThan(luminance(1, 0, 0));
    expect(luminance(1, 0, 0)).toBeGreaterThan(luminance(0, 0, 1));
  });

  it('is equal for grays of any tint with the same luminance', () => {
    // Colored level lights tint the albedo but an orange and its gray
    // equivalent share luminance → the same quantized tone.
    const orange = luminance(1, 0.45, 0.1);
    const gray = luminance(orange, orange, orange);
    expect(gray).toBeCloseTo(orange, 10);
  });
});

describe('twoTone', () => {
  const P = { threshold: 0.5, darkLevel: 0.14, lightLevel: 0.92, weights: [0.2126, 0.7152, 0.0722] as const };

  it('emits the dark tone for dim lit colors (shadow side)', () => {
    expect(twoTone(0.05, 0.04, 0.03, P)).toEqual([0.14, 0.14, 0.14]);
  });

  it('emits the light tone for bright lit colors (lit side)', () => {
    expect(twoTone(0.9, 0.9, 0.9, P)).toEqual([0.92, 0.92, 0.92]);
  });

  it('is neutral: any tinted input quantizes to r = g = b (no light-color bleed)', () => {
    // Abysal orange spotlight and Portuary blue key light, both bright.
    const orange = twoTone(1.0, 0.45, 0.1, P);
    const blue = twoTone(0.3, 0.6, 1.0, P);
    expect(new Set(orange).size).toBe(1);
    expect(new Set(blue).size).toBe(1);
    expect(orange).toEqual([0.92, 0.92, 0.92]);
    expect(blue).toEqual([0.92, 0.92, 0.92]);
  });

  it('is a pure step at the threshold (exactly 2 output levels)', () => {
    const below = twoTone(0.5 - 1e-9, 0.5 - 1e-9, 0.5 - 1e-9, P);
    const above = twoTone(0.5 + 1e-9, 0.5 + 1e-9, 0.5 + 1e-9, P);
    expect(below).toEqual([0.14, 0.14, 0.14]);
    expect(above).toEqual([0.92, 0.92, 0.92]);
  });

  it('uses the default params when omitted', () => {
    expect(twoTone(1, 1, 1)).toEqual([0.92, 0.92, 0.92]);
    expect(twoTone(0, 0, 0)).toEqual([0.14, 0.14, 0.14]);
  });

  it('stays in sync with VISION_CONFIG.shading (GLSL mirrors these constants)', () => {
    expect(VISION_CONFIG.shading.threshold).toBe(P.threshold);
    expect(VISION_CONFIG.shading.darkLevel).toBe(P.darkLevel);
    expect(VISION_CONFIG.shading.lightLevel).toBe(P.lightLevel);
  });
});
