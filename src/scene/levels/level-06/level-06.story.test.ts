import { describe, expect, it } from 'vitest';
import {
  createStoryEngineState,
  feedStoryEvents,
  findInvalidStoryBeats,
  finishStoryBeat,
  type StoryBeat,
} from '@/core/systems/story';
import { LEVEL_06_STORY_BEATS, LEVEL_06_TRIGGER_VOLUMES } from './level-06.data';

describe('LEVEL_06_STORY_BEATS (issue #125 — N6 narrative)', () => {
  it('declares the SPEC 10 §3 N6 beat', () => {
    expect(LEVEL_06_STORY_BEATS.map((beat) => beat.id)).toEqual(['beat.n6.clara-teatro']);
  });

  it('has every line key in the catalog (RF-109, findInvalidStoryBeats)', () => {
    expect(findInvalidStoryBeats(LEVEL_06_STORY_BEATS)).toEqual([]);
  });

  it('fires Clara on the teatro zone, unique and latched (RF-094)', () => {
    const [clara] = LEVEL_06_STORY_BEATS as [StoryBeat, ...StoryBeat[]];
    expect(clara.trigger).toEqual({ kind: 'zone', volumeId: 'zone.n6.teatro' });
    expect(clara.unique).toBe(true);
    expect(clara.channel).toBe('clara-tube');
    expect(clara.levelId).toBe('level-06');
    expect(clara.lines.length).toBeGreaterThan(0);
  });

  it('declares a trigger volume matching the zone trigger', () => {
    const beat = LEVEL_06_STORY_BEATS[0];
    expect(
      LEVEL_06_TRIGGER_VOLUMES.some((volume) => {
        return volume.id === (beat.trigger as { volumeId: string }).volumeId;
      }),
    ).toBe(true);
  });

  it('keeps the spawn OUTSIDE the zone (fires on approach, not on load)', () => {
    const volume = LEVEL_06_TRIGGER_VOLUMES.find((v) => v.id === 'zone.n6.teatro');
    expect(volume).toBeDefined();
    const [cx, , cz] = volume!.position;
    const [sx, , sz] = volume!.size;
    // Spawn (hall entry, x ~-22 / z 10) must be outside the box.
    const spawn = { x: -22, z: 10 };
    const inside =
      Math.abs(spawn.x - cx) <= sx / 2 + 1 && Math.abs(spawn.z - cz) <= sz / 2 + 1;
    expect(inside).toBe(false);
  });

  it('fires once, stays latched after death/re-entry, and skip releases (engine)', () => {
    const engine = createStoryEngineState({ levelId: 'level-06' });
    const [started] = feedStoryEvents(
      engine,
      LEVEL_06_STORY_BEATS,
      [{ kind: 'zone-entered', volumeId: 'zone.n6.teatro' }],
      0,
    );
    expect(started?.beatId).toBe('beat.n6.clara-teatro');
    expect(started?.channel).toBe('clara-tube');
    expect(finishStoryBeat(engine, LEVEL_06_STORY_BEATS, started!.beatId, 5)).toBeNull();
    expect(
      feedStoryEvents(
        engine,
        LEVEL_06_STORY_BEATS,
        [{ kind: 'zone-entered', volumeId: 'zone.n6.teatro' }],
        10,
      ),
    ).toEqual([]);
    const restored = createStoryEngineState({
      levelId: 'level-06',
      firedUniques: ['beat.n6.clara-teatro'],
    });
    expect(
      feedStoryEvents(
        restored,
        LEVEL_06_STORY_BEATS,
        [{ kind: 'zone-entered', volumeId: 'zone.n6.teatro' }],
        0,
      ),
    ).toEqual([]);
  });
});
