import { describe, expect, it } from 'vitest';
import type { PostProcessingConfig } from '@/core/config';
import { grainOpacity, isAoActive } from './postfxSettings';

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
