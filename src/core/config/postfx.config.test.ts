import { describe, expect, it } from 'vitest';
import { POST_PRESETS, getPostPreset, type PostPresetConfig } from './postfx.config';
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
}

describe('POST_PRESETS (E08 part 2 — per-stratum post-processing)', () => {
  it('defines the three strata consumed by level manifests', () => {
    expect(Object.keys(POST_PRESETS).sort()).toEqual(['abisal', 'neutral', 'portuario']);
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
    // The Abisal interior closes the vignette hardest of all three strata.
    expect(POST_PRESETS.abisal.vignette.offset).toBeGreaterThan(POST_PRESETS.neutral.vignette.offset);
    expect(POST_PRESETS.abisal.vignette.darkness).toBeGreaterThan(POST_PRESETS.portuario.vignette.darkness);
  });
});

describe('getPostPreset (manifest reference resolution)', () => {
  it('resolves every postPreset referenced by the LEVELS manifest', () => {
    for (const level of LEVELS) {
      expect(getPostPreset(level.ambience.postPreset), level.id).toBe(
        POST_PRESETS[level.ambience.postPreset],
      );
    }
  });

  it('falls back to neutral for unknown ids', () => {
    expect(getPostPreset('nope')).toBe(POST_PRESETS.neutral);
    expect(getPostPreset('')).toBe(POST_PRESETS.neutral);
  });
});
