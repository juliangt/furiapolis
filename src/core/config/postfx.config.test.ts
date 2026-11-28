import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FILM_GRAIN_OPACITY_RANGE,
  POST_PRESETS,
  getPostPreset,
  type PostPresetConfig,
} from './postfx.config';
import { LEVELS } from './levels.config';

/** Structural invariants every preset must satisfy (pure data sanity). */
function expectValidPreset(preset: PostPresetConfig) {
  expect(preset.bloom.intensityScale).toBeGreaterThan(0);
  expect(preset.bloom.luminanceThreshold).toBeGreaterThanOrEqual(0);
  expect(preset.bloom.luminanceThreshold).toBeLessThanOrEqual(1);
  expect(preset.bloom.luminanceSmoothing).toBeGreaterThanOrEqual(0);
  expect(preset.bloom.luminanceSmoothing).toBeLessThanOrEqual(1);
  expect(preset.vignette.offset).toBeGreaterThan(0);
  expect(preset.vignette.darkness).toBeGreaterThan(0);
  expect(preset.vignette.darkness).toBeLessThanOrEqual(1);
  // Per-stratum grading (issue #196): within the native -1..1 effect ranges.
  for (const value of [
    preset.grading.brightness,
    preset.grading.contrast,
    preset.grading.hue,
    preset.grading.saturation,
  ]) {
    expect(value).toBeGreaterThanOrEqual(-1);
    expect(value).toBeLessThanOrEqual(1);
  }
  // Film grain (issue #196): inside the 1927-celluloid design band.
  expect(preset.grain.opacity).toBeGreaterThanOrEqual(FILM_GRAIN_OPACITY_RANGE.min);
  expect(preset.grain.opacity).toBeLessThanOrEqual(FILM_GRAIN_OPACITY_RANGE.max);
}

describe('POST_PRESETS (E08 part 2 — per-stratum post-processing)', () => {
  it('defines the four strata consumed by level manifests', () => {
    expect(Object.keys(POST_PRESETS).sort()).toEqual([
      'abisal',
      'celeste',
      'civico',
      'neutral',
      'portuario',
    ]);
  });

  it('keeps every preset structurally valid', () => {
    for (const [id, preset] of Object.entries(POST_PRESETS)) {
      expectValidPreset(preset);
      expect(preset.bloom.intensityScale, id).toBeGreaterThanOrEqual(1);
    }
  });

  it('saves vignette/bloom intensity per stratum (abisal is the densest look)', () => {
    expect(POST_PRESETS.abisal.bloom.intensityScale).toBeGreaterThan(
      POST_PRESETS.neutral.bloom.intensityScale,
    );
    expect(POST_PRESETS.abisal.vignette.darkness).toBeGreaterThan(
      POST_PRESETS.neutral.vignette.darkness,
    );
    // Portuario is an open-air exterior: softer bloom, more open vignette.
    expect(POST_PRESETS.portuario.bloom.luminanceThreshold).toBeGreaterThan(
      POST_PRESETS.abisal.bloom.luminanceThreshold,
    );
    // The Abisal interior closes the vignette hardest of all strata.
    expect(POST_PRESETS.abisal.vignette.offset).toBeGreaterThan(POST_PRESETS.neutral.vignette.offset);
    expect(POST_PRESETS.abisal.vignette.darkness).toBeGreaterThan(POST_PRESETS.portuario.vignette.darkness);
  });

  it('gives civico a warmer-bleed, tighter chiaroscuro look than portuario (issue #127)', () => {
    // Sodium façades + Colón brass accents bleed more than the port fog.
    expect(POST_PRESETS.civico.bloom.intensityScale).toBeGreaterThan(
      POST_PRESETS.portuario.bloom.intensityScale,
    );
    // Art Déco "lit vs shadow" readability: vignette closes harder.
    expect(POST_PRESETS.civico.vignette.offset).toBeGreaterThan(
      POST_PRESETS.portuario.vignette.offset,
    );
    expect(POST_PRESETS.civico.vignette.darkness).toBeGreaterThan(
      POST_PRESETS.portuario.vignette.darkness,
    );
  });

  it('keeps celeste the most open, selective look (storm-sky heights, issue #127)', () => {
    // The blinding white-gold key: only the brightest emissives bloom.
    expect(POST_PRESETS.celeste.bloom.luminanceThreshold).toBeGreaterThan(
      POST_PRESETS.civico.bloom.luminanceThreshold,
    );
    // Open vignette for vertigo vistas over the cloud sea.
    expect(POST_PRESETS.celeste.vignette.offset).toBeLessThan(POST_PRESETS.civico.vignette.offset);
    expect(POST_PRESETS.celeste.vignette.darkness).toBeLessThan(POST_PRESETS.civico.vignette.darkness);
  });

  it('keeps the abisal grading the punchiest and the celeste one the brightest (issue #196)', () => {
    // Volcanic-orange chiaroscuro: strongest contrast + saturation push.
    expect(POST_PRESETS.abisal.grading.contrast).toBeGreaterThan(POST_PRESETS.neutral.grading.contrast);
    expect(POST_PRESETS.abisal.grading.saturation).toBeGreaterThan(POST_PRESETS.neutral.grading.saturation);
    // Storm-lit heights lift the image the most.
    expect(POST_PRESETS.celeste.grading.brightness).toBeGreaterThan(POST_PRESETS.neutral.grading.brightness);
  });

  // Issue #221 regression: the previous grading stacked with near-black
  // scene lighting and crushed every stratum to unreadable black. No preset
  // may darken the image or oversaturate it anymore.
  it('never crushes brightness or oversaturates the frame (issue #221)', () => {
    for (const [id, preset] of Object.entries(POST_PRESETS)) {
      expect(preset.grading.brightness, `${id} brightness`).toBeGreaterThanOrEqual(0);
      expect(preset.grading.contrast, `${id} contrast`).toBeLessThanOrEqual(0.1);
      expect(preset.grading.saturation, `${id} saturation`).toBeLessThanOrEqual(0.05);
    }
  });

  it('keeps the abisal grain the heaviest and celeste the lightest (issue #196)', () => {
    expect(POST_PRESETS.abisal.grain.opacity).toBeGreaterThan(POST_PRESETS.neutral.grain.opacity);
    expect(POST_PRESETS.celeste.grain.opacity).toBeLessThan(POST_PRESETS.neutral.grain.opacity);
  });
});

describe('getPostPreset (manifest reference resolution)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('resolves every postPreset referenced by the LEVELS manifest', () => {
    for (const level of LEVELS) {
      expect(getPostPreset(level.ambience.postPreset), level.id).toBe(
        POST_PRESETS[level.ambience.postPreset],
      );
    }
  });

  it('resolves N5/N6 to civico and N7/N8 to celeste (issue #127)', () => {
    const byId = Object.fromEntries(LEVELS.map((level) => [level.id, level.ambience.postPreset]));
    expect(byId['level-05']).toBe('civico');
    expect(byId['level-06']).toBe('civico');
    expect(byId['level-07']).toBe('celeste');
    expect(byId['level-08']).toBe('celeste');
    // N1/N2 stay abisal; N3/N4 stay portuario.
    expect(byId['level-01']).toBe('abisal');
    expect(byId['level-02']).toBe('abisal');
    expect(byId['level-03']).toBe('portuario');
    expect(byId['level-04']).toBe('portuario');
  });

  it('falls back to neutral for unknown ids outside DEV', () => {
    vi.stubEnv('DEV', false);
    expect(getPostPreset('nope')).toBe(POST_PRESETS.neutral);
    expect(getPostPreset('')).toBe(POST_PRESETS.neutral);
  });

  it('fails loudly in DEV for unknown ids (issue #127)', () => {
    vi.stubEnv('DEV', true);
    expect(() => getPostPreset('nope')).toThrowError(/\[postfx\].*"nope"/);
    expect(() => getPostPreset('')).toThrowError();
  });
});
