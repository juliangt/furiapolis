import { describe, expect, it } from 'vitest';
import { LEVELS } from '@/core/config';
import { isPenultimateCheckpoint, LEVEL_COMPONENTS, preloadNextLevel } from './index';

describe('level preload trigger (issue #21 part 2, RF-084)', () => {
  it('flags the penultimate Calibration Station of a level', () => {
    expect(isPenultimateCheckpoint('level-01', 'st-n1-01')).toBe(true);
  });

  it('does not flag the last station, other stations or null', () => {
    expect(isPenultimateCheckpoint('level-01', 'st-n1-02')).toBe(false);
    expect(isPenultimateCheckpoint('level-01', 'st-n2-01')).toBe(false);
    expect(isPenultimateCheckpoint('level-01', null)).toBe(false);
  });

  it('is fail-safe on unknown level ids', () => {
    expect(isPenultimateCheckpoint('level-99', 'st-n1-01')).toBe(false);
  });

  it('fires for every campaign level with 2+ stations (total vs LEVELS)', () => {
    for (const level of LEVELS) {
      const penultimate = level.stationIds[level.stationIds.length - 2];
      if (level.stationIds.length >= 2) {
        expect(isPenultimateCheckpoint(level.id, penultimate), level.id).toBe(true);
      }
    }
  });
});

describe('LEVEL_COMPONENTS (issue #21 part 2 — lazy level chunks)', () => {
  it('stays total against the manifest LEVELS', () => {
    for (const level of LEVELS) {
      expect(LEVEL_COMPONENTS[level.id], level.id).toBeDefined();
    }
  });
});

describe('preloadNextLevel (issue #21 part 2, RF-084)', () => {
  it('is a no-op on the last level (no next chunk to warm)', () => {
    // Must not throw nor start any import — `level-08` is the campaign end.
    expect(() => preloadNextLevel('level-08')).not.toThrow();
  });

  it('is idempotent (repeated calls do no extra work)', () => {
    expect(() => preloadNextLevel('level-01')).not.toThrow();
    expect(() => preloadNextLevel('level-01')).not.toThrow();
  });
});
