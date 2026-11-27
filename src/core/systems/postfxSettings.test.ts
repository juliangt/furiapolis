import { describe, expect, it } from 'vitest';
import type { PostProcessingConfig } from '@/core/config';
import { grainOpacity, hueBasis, isAoActive } from './postfxSettings';

describe('grainOpacity (issue #196 accessibility gating)', () => {
  const base = 0.03;

  it('returns the preset base opacity when no gate is active', () => {
    expect(grainOpacity(base, { reduceFlicker: false, visionActive: false })).toBe(base);
  });

  it('disables the grain entirely when reduceFlicker is on', () => {
    expect(grainOpacity(base, { reduceFlicker: true, visionActive: false })).toBe(0);
  });

  it('disables the grain entirely while Schematic Vision is active', () => {
    expect(grainOpacity(base, { reduceFlicker: false, visionActive: true })).toBe(0);
  });

  it('disables the grain when both gates are active', () => {
    expect(grainOpacity(base, { reduceFlicker: true, visionActive: true })).toBe(0);
  });

  it('gates every stratum preset opacity to exactly 0 (no partial flicker)', () => {
    for (const opacity of [0.025, 0.03, 0.04]) {
      expect(grainOpacity(opacity, { reduceFlicker: true, visionActive: true })).toBe(0);
    }
  });
});

describe('isAoActive (issue #196 half-res AO budget)', () => {
  const config = (ao?: Partial<PostProcessingConfig['ao']>): PostProcessingConfig => ({
    enabled: true,
    multisampling: 0,
    bloom: { intensity: 0.5, luminanceThreshold: 0.7 },
    ...(ao === undefined ? {} : { ao: { enabled: false, halfRes: true, ...ao } as PostProcessingConfig['ao'] }),
  });

  it('is off for presets without an ao block (low)', () => {
    expect(isAoActive(config())).toBe(false);
  });

  it('is off when the preset disables it (low/medium)', () => {
    expect(isAoActive(config({ enabled: false }))).toBe(false);
  });

  it('is on for the high preset with halfRes enabled', () => {
    expect(isAoActive(config({ enabled: true }))).toBe(true);
  });
});

describe('hueBasis (issue #196 HueSaturation vec3 uniform)', () => {
  it('is the identity basis at hue 0 (no rotation)', () => {
    expect(hueBasis(0)).toEqual({ x: 1, y: 0, z: 0 });
  });

  it('matches the library accessor formula for arbitrary hues', () => {
    // Mirrors postprocessing HueSaturationEffect `set hue` exactly.
    for (const hue of [0.05, -0.04, 0.5, Math.PI / 2, -Math.PI]) {
      const s = Math.sin(hue);
      const c2 = Math.cos(hue);
      expect(hueBasis(hue)).toEqual({
        x: (2 * c2 + 1) / 3,
        y: (-Math.sqrt(3) * s - c2 + 1) / 3,
        z: (Math.sqrt(3) * s - c2 + 1) / 3,
      });
    }
  });

  it('keeps the basis components bounded (stable uniform writes)', () => {
    for (let i = 0; i < 64; i += 1) {
      const basis = hueBasis((i / 64) * Math.PI * 2 - Math.PI);
      for (const value of [basis.x, basis.y, basis.z]) {
        expect(Math.abs(value)).toBeLessThanOrEqual(1.0001);
      }
    }
  });
});
