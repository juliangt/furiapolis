import { describe, expect, it } from 'vitest';
import {
  createStoryEngineState,
  feedStoryEvents,
  findInvalidStoryBeats,
  finishStoryBeat,
  type StoryBeat,
} from '@/core/systems/story';
import { LEVEL_03_STORY_BEATS, LEVEL_03_TRIGGER_VOLUMES } from './level-03.data';

describe('LEVEL_03_STORY_BEATS (issue #125 — N3 narrative)', () => {
  it('declares the SPEC 10 §3 N3 beat', () => {
    expect(LEVEL_03_STORY_BEATS.map((beat) => beat.id)).toEqual(['beat.n3.turnos-vapor']);
  });

  it('has every line key in the catalog (RF-109, findInvalidStoryBeats)', () => {
    expect(findInvalidStoryBeats(LEVEL_03_STORY_BEATS)).toEqual([]);
  });

  it('fires Clara on the Turnos del Vapor zone, unique and latched (RF-094)', () => {
    const [turnos] = LEVEL_03_STORY_BEATS as [StoryBeat, ...StoryBeat[]];
    expect(turnos.trigger).toEqual({ kind: 'zone', volumeId: 'zone.n3.turnos' });
    expect(turnos.unique).toBe(true);
    expect(turnos.channel).toBe('clara-tube');
    expect(turnos.levelId).toBe('level-03');
    expect(turnos.lines.length).toBeGreaterThan(0);
  });

  it('declares a trigger volume matching the zone trigger', () => {
    const beat = LEVEL_03_STORY_BEATS[0];
    expect(
      LEVEL_03_TRIGGER_VOLUMES.some((volume) => {
        return volume.id === (beat.trigger as { volumeId: string }).volumeId;
      }),
    ).toBe(true);
  });

  it('keeps the spawn OUTSIDE the zone (fires on approach, not on load)', () => {
    const volume = LEVEL_03_TRIGGER_VOLUMES.find((v) => v.id === 'zone.n3.turnos');
    expect(volume).toBeDefined();
    const [cx, , cz] = volume!.position;
    const [sx, , sz] = volume!.size;
    // Spawn (muelle A west end, x ~-30 / z 34) must be outside the box.
    const spawn = { x: -30, z: 34 };
    const inside =
      Math.abs(spawn.x - cx) <= sx / 2 + 1 && Math.abs(spawn.z - cz) <= sz / 2 + 1;
    expect(inside).toBe(false);
  });

  it('fires once, stays latched after death/re-entry, and skip releases (engine)', () => {
    const engine = createStoryEngineState({ levelId: 'level-03' });
    // First zone entry starts the beat and latches the unique immediately.
    const [started] = feedStoryEvents(
      engine,
      LEVEL_03_STORY_BEATS,
      [{ kind: 'zone-entered', volumeId: 'zone.n3.turnos' }],
      0,
    );
    expect(started?.beatId).toBe('beat.n3.turnos-vapor');
    expect(started?.channel).toBe('clara-tube');
    // Skip the last line: finish releases the queue.
    expect(finishStoryBeat(engine, LEVEL_03_STORY_BEATS, started!.beatId, 5)).toBeNull();
    // Re-entry + death/respawn (another entry event) never replays it.
    expect(
      feedStoryEvents(
        engine,
        LEVEL_03_STORY_BEATS,
        [{ kind: 'zone-entered', volumeId: 'zone.n3.turnos' }],
        10,
      ),
    ).toEqual([]);
    // A restored save carrying the latch also stays silent.
    const restored = createStoryEngineState({
      levelId: 'level-03',
      firedUniques: ['beat.n3.turnos-vapor'],
    });
    expect(
      feedStoryEvents(
        restored,
        LEVEL_03_STORY_BEATS,
        [{ kind: 'zone-entered', volumeId: 'zone.n3.turnos' }],
        0,
      ),
    ).toEqual([]);
  });
});
