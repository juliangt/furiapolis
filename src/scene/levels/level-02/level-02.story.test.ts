import { describe, expect, it } from 'vitest';
import { findInvalidStoryBeats, type StoryBeat } from '@/core/systems/story';
import { LEVEL_02_STORY_BEATS, LEVEL_02_TRIGGER_VOLUMES } from './level-02.data';

describe('LEVEL_02_STORY_BEATS (E10 part 6 — N2 narrative)', () => {
  it('declares the SPEC 10 §3 N2 beat', () => {
    expect(LEVEL_02_STORY_BEATS.map((beat) => beat.id)).toEqual(['beat.n2.clara-calderas']);
  });

  it('has every line key in the catalog (RF-109, findInvalidStoryBeats)', () => {
    expect(findInvalidStoryBeats(LEVEL_02_STORY_BEATS)).toEqual([]);
  });

  it('fires Clara on the calderas-entry zone, unique and latched (RF-094)', () => {
    const [clara] = LEVEL_02_STORY_BEATS as [StoryBeat, ...StoryBeat[]];
    expect(clara.trigger).toEqual({ kind: 'zone', volumeId: 'zone.n2.calderas' });
    expect(clara.unique).toBe(true);
    expect(clara.channel).toBe('clara-tube');
    expect(clara.levelId).toBe('level-02');
    expect(clara.lines.length).toBeGreaterThan(0);
  });

  it('declares a trigger volume matching Clara\'s zone trigger', () => {
    const clara = LEVEL_02_STORY_BEATS[0];
    expect(
      LEVEL_02_TRIGGER_VOLUMES.some((volume) => {
        return volume.id === (clara.trigger as { volumeId: string }).volumeId;
      }),
    ).toBe(true);
  });

  it('keeps the spawn OUTSIDE Clara\'s zone (fires on approach, not on load)', () => {
    const volume = LEVEL_02_TRIGGER_VOLUMES.find((v) => v.id === 'zone.n2.calderas');
    expect(volume).toBeDefined();
    const [cx, , cz] = volume!.position;
    const [sx, , sz] = volume!.size;
    // Spawn (ground ring west band, x ~203 / z 9) must be outside the box.
    const spawn = { x: 203, z: 9 };
    const inside =
      Math.abs(spawn.x - cx) <= sx / 2 + 1 && Math.abs(spawn.z - cz) <= sz / 2 + 1;
    expect(inside).toBe(false);
  });
});
