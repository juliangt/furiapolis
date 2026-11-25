import { describe, expect, it } from 'vitest';
import { findInvalidStoryBeats } from '@/core/systems/story';
import { validateCoilCorridor } from '@/core/systems/coilCorridor';
import { LAB_STORY_BEATS, LAB_CORRIDOR_SEGMENTS } from './labRoom.data';

describe('labRoom data (E15 part 4 sandbox)', () => {
  it('PUZ-07-C corridor data passes the coil-route validation', () => {
    const result = validateCoilCorridor(LAB_CORRIDOR_SEGMENTS);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('story beats reference only existing i18n catalog keys', () => {
    // Same dev guard the level data tests run (findInvalidStoryBeats).
    expect(findInvalidStoryBeats(LAB_STORY_BEATS)).toEqual([]);
  });

  it('every beat belongs to the sandbox story level', () => {
    for (const beat of LAB_STORY_BEATS) {
      expect(beat.levelId).toBe('level-07-lab');
      expect(beat.unique).toBe(true);
    }
  });
});
