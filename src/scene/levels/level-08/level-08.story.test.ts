import { describe, expect, it } from 'vitest';
import { findInvalidStoryBeats, type StoryBeat } from '@/core/systems/story';
import { LEVEL_08_STORY_BEATS, LEVEL_08_TRIGGER_VOLUMES } from './level-08.data';

describe('LEVEL_08_STORY_BEATS (E17 part 2 — N8 closure narrative)', () => {
  it('declares the four SPEC 10 §3 N8 beats in scripted order', () => {
    expect(LEVEL_08_STORY_BEATS.map((beat) => beat.id)).toEqual([
      'beat.n8.vance-ofrecimiento', // post-F1
      'beat.n8.clara-vistobueno', // post-F2
      'beat.n8.clara-nodo', // pre-F3
      'beat.n8.vance-cierre', // post-Armonía Cero
    ]);
  });

  it('has every line key in the catalog (RF-109, findInvalidStoryBeats)', () => {
    expect(findInvalidStoryBeats(LEVEL_08_STORY_BEATS)).toEqual([]);
  });

  it('wires the scripted triggers: boss phase/defeat events + pre-F3 zone', () => {
    const [, , claraNode, vanceCierre] = LEVEL_08_STORY_BEATS as [
      StoryBeat,
      StoryBeat,
      StoryBeat,
      StoryBeat,
    ];
    expect(LEVEL_08_STORY_BEATS[0].trigger).toEqual({
      kind: 'event',
      eventId: 'boss:phase-changed:phase-2',
    });
    expect(LEVEL_08_STORY_BEATS[1].trigger).toEqual({
      kind: 'event',
      eventId: 'boss:phase-changed:phase-3',
    });
    expect(claraNode.trigger).toEqual({ kind: 'zone', volumeId: 'zone.n8.node' });
    expect(vanceCierre.trigger).toEqual({ kind: 'event', eventId: 'boss:defeated' });
  });

  it('keeps every beat unique and latched (RF-094: once per run)', () => {
    for (const beat of LEVEL_08_STORY_BEATS) {
      expect(beat.unique).toBe(true);
      expect(beat.levelId).toBe('level-08');
      expect(beat.lines.length).toBeGreaterThan(0);
    }
  });

  it('uses only diegetic channels (SPEC 10 §2: tube + screen)', () => {
    for (const beat of LEVEL_08_STORY_BEATS) {
      expect(['clara-tube', 'vance-screen']).toContain(beat.channel);
    }
  });

  it('declares a trigger volume matching Clara\'s pre-F3 zone', () => {
    const claraNode = LEVEL_08_STORY_BEATS[2];
    const volumeId = (claraNode.trigger as { volumeId: string }).volumeId;
    expect(LEVEL_08_TRIGGER_VOLUMES.some((volume) => volume.id === volumeId)).toBe(true);
  });

  it('keeps the spawn OUTSIDE the pre-F3 zone (fires on the central platform)', () => {
    const volume = LEVEL_08_TRIGGER_VOLUMES.find((v) => v.id === 'zone.n8.node');
    expect(volume).toBeDefined();
    const [cx, , cz] = volume!.position;
    const [, , sz] = volume!.size;
    const spawn = { x: 0, z: 34 };
    expect(Math.abs(spawn.z - cz) <= sz / 2 + 1 && Math.abs(spawn.x - cx) <= 6).toBe(false);
  });
});
