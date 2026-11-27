import { describe, expect, it } from 'vitest';
import { AdditiveBlending } from 'three';
import { makeHeatWaveMaterial } from './heatWaveMaterial';
import {
  HEAT_WAVE_SURFACE,
  heatColorMix,
  heatFlicker,
  heatLeadingFactor,
  heatTrailingFactor,
  heatWaveAlpha,
} from './heatWaveVfxMath';

describe('heatLeadingFactor (issue #197)', () => {
  it('is 0 at/below the rim start and 1 at the outer rim (r = 2)', () => {
    expect(heatLeadingFactor(1, HEAT_WAVE_SURFACE.hotRimStart)).toBe(0);
    expect(heatLeadingFactor(HEAT_WAVE_SURFACE.hotRimStart, HEAT_WAVE_SURFACE.hotRimStart)).toBe(0);
    expect(heatLeadingFactor(2, HEAT_WAVE_SURFACE.hotRimStart)).toBe(1);
    expect(heatLeadingFactor(3, HEAT_WAVE_SURFACE.hotRimStart)).toBe(1); // clamped
  });

  it('is a smoothstep ramp (mid point ≈ 0.5, monotonic)', () => {
    const s = HEAT_WAVE_SURFACE.hotRimStart;
    expect(heatLeadingFactor((s + 2) / 2, s)).toBeCloseTo(0.5, 12);
    expect(heatLeadingFactor(s + 0.1, s)).toBeLessThan(heatLeadingFactor(s + 0.5, s));
  });
});

describe('heatTrailingFactor (issue #197)', () => {
  it('is 1 at the crest plane (r ≥ 1) and 0 at the inner rim (r = 0)', () => {
    expect(heatTrailingFactor(1, HEAT_WAVE_SURFACE.trailingWidth)).toBe(1);
    expect(heatTrailingFactor(1.5, HEAT_WAVE_SURFACE.trailingWidth)).toBe(1);
    expect(heatTrailingFactor(0, HEAT_WAVE_SURFACE.trailingWidth)).toBe(0);
  });

  it('decays smoothly across the trailing width (monotonic)', () => {
    const w = HEAT_WAVE_SURFACE.trailingWidth;
    expect(heatTrailingFactor(1 - w / 2, w)).toBeCloseTo(0.5, 12);
    expect(heatTrailingFactor(0.2, w)).toBeLessThan(heatTrailingFactor(0.7, w));
  });

  it('never divides by a zero width', () => {
    expect(heatTrailingFactor(0.9, 0)).toBe(0);
    expect(heatTrailingFactor(1, 0)).toBe(1);
  });
});

describe('heatFlicker (issue #197)', () => {
  it('stays in [0, 1] for arbitrary time/seeds', () => {
    for (let t = 0; t < 3; t += 0.17) {
      for (const seed of [0, 1.2, Math.PI / 3]) {
        const f = heatFlicker(t, seed, HEAT_WAVE_SURFACE.flickerSpeedRadS);
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThanOrEqual(1);
      }
    }
  });

  it('differs per seed (per-ring variation)', () => {
    expect(heatFlicker(1.3, 0, HEAT_WAVE_SURFACE.flickerSpeedRadS)).not.toBeCloseTo(
      heatFlicker(1.3, Math.PI / 3, HEAT_WAVE_SURFACE.flickerSpeedRadS),
      6,
    );
  });
});

describe('heatWaveAlpha (issue #197)', () => {
  it('is base × trailing × flicker × life, clamped to [0, 1]', () => {
    expect(heatWaveAlpha(0.75, 1, 1, 1)).toBeCloseTo(0.75, 12);
    expect(heatWaveAlpha(0.75, 0, 1, 1)).toBe(0);
    expect(heatWaveAlpha(2, 1, 1, 0.5)).toBe(1); // clamped
    expect(heatWaveAlpha(0.5, 0.5, 0.5, 0.5)).toBeCloseTo(0.0625, 12);
  });
});

describe('heatColorMix (issue #197)', () => {
  it('is dominated by the leading factor with a small flicker lift', () => {
    expect(heatColorMix(0, 0)).toBe(0);
    expect(heatColorMix(1, 1)).toBe(1);
    expect(heatColorMix(1, 0)).toBeCloseTo(0.85, 12);
    expect(heatColorMix(0, 1)).toBeCloseTo(0.15, 12);
    expect(heatColorMix(2, 0)).toBe(1); // clamped
  });
});

describe('makeHeatWaveMaterial (issue #197)', () => {
  it('exposes uniforms derived from HEAT_WAVE_SURFACE params + seed', () => {
    const mat = makeHeatWaveMaterial('#fff3d6', '#ff5a26', 1.047);
    const u = mat.uniforms;
    expect(u.uOpacity.value).toBe(HEAT_WAVE_SURFACE.opacity);
    expect(u.uHotRimStart.value).toBe(HEAT_WAVE_SURFACE.hotRimStart);
    expect(u.uTrailingWidth.value).toBe(HEAT_WAVE_SURFACE.trailingWidth);
    expect(u.uFlickerSpeed.value).toBe(HEAT_WAVE_SURFACE.flickerSpeedRadS);
    expect(u.uTime.value).toBe(0);
    expect(u.uLifeFade.value).toBe(1);
    expect(u.uSeed.value).toBe(1.047);
    mat.dispose();
  });

  it('is additive, fog-aware and non-depth-writing', () => {
    const mat = makeHeatWaveMaterial('#fff3d6', '#ff5a26');
    expect(mat.blending).toBe(AdditiveBlending);
    expect(mat.transparent).toBe(true);
    expect(mat.depthWrite).toBe(false);
    expect(mat.fog).toBe(true);
    expect(mat.fragmentShader).toContain('uHotRimStart');
    mat.dispose();
  });
});
