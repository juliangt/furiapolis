import { describe, expect, it } from 'vitest';
import { REDUCE_FLICKER_LIGHT_SCALE } from '../config';
import { reflectorLightIntensity, revealLayerVisible } from './visionSettings';

const ALL_ON = { cables: true, pipes: true, 'vision-cone': true, 'light-volume': true };

describe('revealLayerVisible', () => {
  it('is visible only when vision is active and the layer is enabled', () => {
    expect(revealLayerVisible(false, ALL_ON, 'cables')).toBe(false);
    expect(revealLayerVisible(true, ALL_ON, 'cables')).toBe(true);
  });

  it('hides a disabled layer even while vision is active', () => {
    const layers = { ...ALL_ON, pipes: false };
    expect(revealLayerVisible(true, layers, 'pipes')).toBe(false);
    expect(revealLayerVisible(true, layers, 'cables')).toBe(true);
  });

  it('defaults unknown layer ids to enabled (level-data typo must not hide a layer)', () => {
    expect(revealLayerVisible(true, ALL_ON, 'future-layer')).toBe(true);
  });

  it('never shows a disabled layer when vision is off', () => {
    expect(revealLayerVisible(false, { ...ALL_ON, cables: false }, 'cables')).toBe(false);
  });
});

describe('reflectorLightIntensity', () => {
  it('returns the base intensity when reduce-flicker is off', () => {
    expect(reflectorLightIntensity(200, false)).toBe(200);
  });

  it('scales intensity by REDUCE_FLICKER_LIGHT_SCALE when on', () => {
    expect(reflectorLightIntensity(200, true)).toBe(200 * REDUCE_FLICKER_LIGHT_SCALE);
  });

  it('handles zero base harmlessly', () => {
    expect(reflectorLightIntensity(0, true)).toBe(0);
  });
});
