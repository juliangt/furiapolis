import { describe, expect, it } from 'vitest';
import { findInvalidStoryBeats, type StoryBeat } from '@/core/systems/story';
import { LEVEL_01_SUBSTATION, LEVEL_01_STORY_BEATS, LEVEL_01_TRIGGER_VOLUMES } from './level-01.data';

describe('LEVEL_01_STORY_BEATS (E09b part 6 — N1 narrative)', () => {
  it('declares the two SPEC 10 §3 N1 beats', () => {
    expect(LEVEL_01_STORY_BEATS.map((beat) => beat.id)).toEqual([
      'beat.n1.clara-anden',
      'beat.n1.vance-subestacion',
    ]);
  });

  it('has every line key in the catalog (RF-109, findInvalidStoryBeats)', () => {
    expect(findInvalidStoryBeats(LEVEL_01_STORY_BEATS)).toEqual([]);
  });

  it('fires Clara on the andén zone and Vance on the substation latch', () => {
    const [clara, vance] = LEVEL_01_STORY_BEATS as [StoryBeat, StoryBeat];
    expect(clara.trigger).toEqual({ kind: 'zone', volumeId: 'zone.n1.anden' });
    expect(clara.unique).toBe(true);
    expect(clara.channel).toBe('clara-tube');
    expect(vance.trigger).toEqual({
      kind: 'event',
      eventId: `puzzle:${LEVEL_01_SUBSTATION.puzzleId}`,
    });
    expect(vance.unique).toBe(true);
    expect(vance.channel).toBe('vance-screen');
  });

  it('declares a trigger volume matching Clara\'s zone trigger', () => {
    const clara = LEVEL_01_STORY_BEATS[0];
    expect(
      LEVEL_01_TRIGGER_VOLUMES.some((volume) => {
        return volume.id === (clara.trigger as { volumeId: string }).volumeId;
      }),
    ).toBe(true);
  });
});
