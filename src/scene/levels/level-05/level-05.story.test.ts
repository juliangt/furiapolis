import { describe, expect, it } from 'vitest';
import {
  createStoryEngineState,
  feedStoryEvents,
  findInvalidStoryBeats,
  finishStoryBeat,
  type StoryBeat,
} from '@/core/systems/story';
import { LEVEL_05_STORY_BEATS, LEVEL_05_TRIGGER_VOLUMES } from './level-05.data';

describe('LEVEL_05_STORY_BEATS (issue #125 — N5 narrative)', () => {
  it('declares the SPEC 10 §3 N5 beat', () => {
    expect(LEVEL_05_STORY_BEATS.map((beat) => beat.id)).toEqual(['beat.n5.junta-reflectores']);
  });

  it('has every line key in the catalog (RF-109, findInvalidStoryBeats)', () => {
    expect(findInvalidStoryBeats(LEVEL_05_STORY_BEATS)).toEqual([]);
  });

  it('fires Vance on the Junta zone, unique and latched (RF-094)', () => {
    const [vance] = LEVEL_05_STORY_BEATS as [StoryBeat, ...StoryBeat[]];
    expect(vance.trigger).toEqual({ kind: 'zone', volumeId: 'zone.n5.junta' });
    expect(vance.unique).toBe(true);
    expect(vance.channel).toBe('vance-screen');
    expect(vance.levelId).toBe('level-05');
    expect(vance.lines.length).toBeGreaterThan(0);
  });

  it('declares a trigger volume matching the zone trigger', () => {
    const beat = LEVEL_05_STORY_BEATS[0];
    expect(
      LEVEL_05_TRIGGER_VOLUMES.some((volume) => {
        return volume.id === (beat.trigger as { volumeId: string }).volumeId;
      }),
    ).toBe(true);
  });

  it('keeps the spawn OUTSIDE the zone (fires on approach, not on load)', () => {
    const volume = LEVEL_05_TRIGGER_VOLUMES.find((v) => v.id === 'zone.n5.junta');
    expect(volume).toBeDefined();
    const [cx, , cz] = volume!.position;
    const [sx, , sz] = volume!.size;
    // Spawn (boca de calle, x ~4 / z 4) must be outside the box.
    const spawn = { x: 4, z: 4 };
    const inside =
      Math.abs(spawn.x - cx) <= sx / 2 + 1 && Math.abs(spawn.z - cz) <= sz / 2 + 1;
    expect(inside).toBe(false);
  });

  it('fires once, stays latched after death/re-entry, and skip releases (engine)', () => {
    const engine = createStoryEngineState({ levelId: 'level-05' });
    const [started] = feedStoryEvents(
      engine,
      LEVEL_05_STORY_BEATS,
      [{ kind: 'zone-entered', volumeId: 'zone.n5.junta' }],
      0,
    );
    expect(started?.beatId).toBe('beat.n5.junta-reflectores');
    expect(started?.channel).toBe('vance-screen');
    expect(finishStoryBeat(engine, LEVEL_05_STORY_BEATS, started!.beatId, 5)).toBeNull();
    expect(
      feedStoryEvents(
        engine,
        LEVEL_05_STORY_BEATS,
        [{ kind: 'zone-entered', volumeId: 'zone.n5.junta' }],
        10,
      ),
    ).toEqual([]);
    const restored = createStoryEngineState({
      levelId: 'level-05',
      firedUniques: ['beat.n5.junta-reflectores'],
    });
    expect(
      feedStoryEvents(
        restored,
        LEVEL_05_STORY_BEATS,
        [{ kind: 'zone-entered', volumeId: 'zone.n5.junta' }],
        0,
      ),
    ).toEqual([]);
  });
});
