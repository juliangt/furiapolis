import { describe, expect, it } from 'vitest';

import {
  createStoryEngineState,
  feedStoryEvents,
  findInvalidStoryBeats,
  finishStoryBeat,
  getFiredStoryBeatIds,
  markStoryBeatsFired,
  setStoryEngineLevel,
  type StoryBeat,
  type StoryEngineEvent,
} from './story';

const claraZone: StoryBeat = {
  id: 'N1.clara.platform',
  levelId: 'N1',
  channel: 'clara-tube',
  trigger: { kind: 'zone', volumeId: 'TV.n1.platform' },
  lines: ['story.n1.clara.platform.1'],
  unique: true,
};

const vanceEvent: StoryBeat = {
  id: 'N1.vance.substation',
  levelId: 'N1',
  channel: 'vance-screen',
  trigger: { kind: 'event', eventId: 'puzzle:PUZ-01-C' },
  lines: ['story.n1.vance.substation.1', 'story.n1.vance.substation.2'],
  unique: true,
};

const chatter: StoryBeat = {
  id: 'N1.clara.ambient',
  levelId: 'N1',
  channel: 'clara-tube',
  trigger: { kind: 'zone', volumeId: 'TV.n1.corridor' },
  lines: ['story.n1.clara.ambient.1'],
  unique: false,
  cooldownS: 30,
};

const beats = [claraZone, vanceEvent, chatter];

const zone = (volumeId: string): StoryEngineEvent => ({ kind: 'zone-entered', volumeId });
const gameplay = (eventId: string): StoryEngineEvent => ({ kind: 'gameplay', eventId });

describe('createStoryEngineState', () => {
  it('starts idle with an empty registry', () => {
    const state = createStoryEngineState({ levelId: 'N1' });
    expect(state.levelId).toBe('N1');
    expect(state.playing).toBeNull();
    expect(state.queue).toEqual([]);
    expect(getFiredStoryBeatIds(state)).toEqual([]);
  });

  it('seeds the fired registry from a save', () => {
    const state = createStoryEngineState({ levelId: 'N1', firedUniques: ['N1.clara.platform'] });
    expect(getFiredStoryBeatIds(state)).toEqual(['N1.clara.platform']);
  });
});

describe('feedStoryEvents', () => {
  it('starts a matching zone beat and returns its lines', () => {
    const state = createStoryEngineState({ levelId: 'N1' });
    const started = feedStoryEvents(state, beats, [zone('TV.n1.platform')], 0);
    expect(started).toEqual([
      {
        beatId: 'N1.clara.platform',
        channel: 'clara-tube',
        lines: ['story.n1.clara.platform.1'],
      },
    ]);
    expect(state.playing).toBe('N1.clara.platform');
  });

  it('starts a matching gameplay beat', () => {
    const state = createStoryEngineState({ levelId: 'N1' });
    const started = feedStoryEvents(state, beats, [gameplay('puzzle:PUZ-01-C')], 0);
    expect(started.map((b) => b.beatId)).toEqual(['N1.vance.substation']);
  });

  it('ignores unmatched events and zone exits', () => {
    const state = createStoryEngineState({ levelId: 'N1' });
    const started = feedStoryEvents(
      state,
      beats,
      [zone('TV.other'), { kind: 'zone-exited', volumeId: 'TV.n1.platform' }, gameplay('nope')],
      0,
    );
    expect(started).toEqual([]);
    expect(state.playing).toBeNull();
  });

  it('never fires beats of other levels', () => {
    const state = createStoryEngineState({ levelId: 'N2' });
    expect(feedStoryEvents(state, beats, [zone('TV.n1.platform')], 0)).toEqual([]);
  });

  it('never fires when no level is set', () => {
    const state = createStoryEngineState();
    expect(feedStoryEvents(state, beats, [zone('TV.n1.platform')], 0)).toEqual([]);
  });
});

describe('debounce (RF-094: a unique beat never fires twice)', () => {
  it('does not refire a unique beat on zone re-entry', () => {
    const state = createStoryEngineState({ levelId: 'N1' });
    feedStoryEvents(state, beats, [zone('TV.n1.platform')], 0);
    finishStoryBeat(state, beats, 'N1.clara.platform', 10);
    // Leave and re-enter the zone.
    feedStoryEvents(state, beats, [
      { kind: 'zone-exited', volumeId: 'TV.n1.platform' },
      zone('TV.n1.platform'),
    ], 20);
    expect(state.playing).toBeNull();
    expect(state.queue).toEqual([]);
  });

  it('does not refire a unique beat after death/respawn (state survives)', () => {
    const state = createStoryEngineState({ levelId: 'N1' });
    feedStoryEvents(state, beats, [zone('TV.n1.platform')], 0);
    finishStoryBeat(state, beats, 'N1.clara.platform', 10);
    // A respawn does NOT reset the engine state: the same instance keeps the
    // fired registry, so the trigger re-fires nothing.
    expect(feedStoryEvents(state, beats, [zone('TV.n1.platform')], 100)).toEqual([]);
  });

  it('does not refire a unique beat restored from a save', () => {
    const saved = createStoryEngineState({ levelId: 'N1' });
    feedStoryEvents(saved, beats, [zone('TV.n1.platform')], 0);
    feedStoryEvents(saved, beats, [gameplay('puzzle:PUZ-01-C')], 0);
    // New session: state rebuilt, fired registry seeded from the save.
    const state = createStoryEngineState({
      levelId: 'N1',
      firedUniques: getFiredStoryBeatIds(saved),
    });
    expect(feedStoryEvents(state, beats, [zone('TV.n1.platform'), gameplay('puzzle:PUZ-01-C')], 0)).toEqual([]);
  });

  it('marks a unique beat fired at START, not at finish', () => {
    const state = createStoryEngineState({ levelId: 'N1' });
    feedStoryEvents(state, beats, [zone('TV.n1.platform')], 0);
    // Still playing: a second entry must not queue a duplicate.
    feedStoryEvents(state, beats, [zone('TV.n1.platform')], 1);
    expect(state.queue).toEqual([]);
    expect(getFiredStoryBeatIds(state)).toEqual(['N1.clara.platform']);
  });

  it('repeatable beats refire only after their cooldown', () => {
    const state = createStoryEngineState({ levelId: 'N1' });
    expect(feedStoryEvents(state, beats, [zone('TV.n1.corridor')], 0).length).toBe(1);
    finishStoryBeat(state, beats, 'N1.clara.ambient', 5);
    // Inside the 30 s reload: suppressed.
    expect(feedStoryEvents(state, beats, [zone('TV.n1.corridor')], 20)).toEqual([]);
    // After the reload: fires again.
    expect(feedStoryEvents(state, beats, [zone('TV.n1.corridor')], 40).length).toBe(1);
  });
});

describe('queueing (back-to-back triggers queue, never drop)', () => {
  it('enqueues a beat while another plays and starts it on finish', () => {
    const state = createStoryEngineState({ levelId: 'N1' });
    feedStoryEvents(state, beats, [zone('TV.n1.platform')], 0);
    // Second trigger fires while the first beat plays → queued, not dropped.
    expect(feedStoryEvents(state, beats, [gameplay('puzzle:PUZ-01-C')], 1)).toEqual([]);
    expect(state.queue).toEqual(['N1.vance.substation']);
    const next = finishStoryBeat(state, beats, 'N1.clara.platform', 10);
    expect(next?.beatId).toBe('N1.vance.substation');
    expect(state.playing).toBe('N1.vance.substation');
  });

  it('queues several beats FIFO and drains in order', () => {
    const state = createStoryEngineState({ levelId: 'N1' });
    feedStoryEvents(state, beats, [zone('TV.n1.platform')], 0);
    feedStoryEvents(state, beats, [gameplay('puzzle:PUZ-01-C')], 1);
    feedStoryEvents(state, beats, [zone('TV.n1.corridor')], 2);
    expect(state.queue).toEqual(['N1.vance.substation', 'N1.clara.ambient']);
    expect(finishStoryBeat(state, beats, 'N1.clara.platform', 10)?.beatId).toBe(
      'N1.vance.substation',
    );
    expect(finishStoryBeat(state, beats, 'N1.vance.substation', 20)?.beatId).toBe(
      'N1.clara.ambient',
    );
    expect(finishStoryBeat(state, beats, 'N1.clara.ambient', 30)).toBeNull();
    expect(state.playing).toBeNull();
  });

  it('never queues the same beat twice', () => {
    const state = createStoryEngineState({ levelId: 'N1' });
    feedStoryEvents(state, beats, [zone('TV.n1.corridor')], 0);
    // Ambient is playing; more triggers queue nothing new.
    feedStoryEvents(state, beats, [zone('TV.n1.corridor')], 1);
    expect(state.queue).toEqual([]);
  });

  it('finishing a non-playing beat is a no-op', () => {
    const state = createStoryEngineState({ levelId: 'N1' });
    feedStoryEvents(state, beats, [zone('TV.n1.platform')], 0);
    expect(finishStoryBeat(state, beats, 'N1.vance.substation', 1)).toBeNull();
    expect(state.playing).toBe('N1.clara.platform');
  });
});

describe('registry helpers', () => {
  it('markStoryBeatsFired is idempotent and order-preserving', () => {
    const state = createStoryEngineState();
    markStoryBeatsFired(state, ['a', 'b']);
    markStoryBeatsFired(state, ['b', 'c']);
    expect(getFiredStoryBeatIds(state)).toEqual(['a', 'b', 'c']);
  });

  it('setStoryEngineLevel switches the active level', () => {
    const state = createStoryEngineState({ levelId: 'N1' });
    setStoryEngineLevel(state, 'N2');
    expect(feedStoryEvents(state, beats, [zone('TV.n1.platform')], 0)).toEqual([]);
  });
});

describe('findInvalidStoryBeats (RF-109: lines come from the catalog)', () => {
  it('flags beats whose lines are not catalog keys', () => {
    const known = new Set(['story.n1.clara.platform.1']);
    const bad: StoryBeat = { ...chatter, id: 'bad', lines: ['story.n1.clara.ambient.1'] };
    expect(findInvalidStoryBeats([claraZone, bad], (key) => known.has(key))).toEqual(['bad']);
  });

  it('accepts beats fully backed by the catalog', () => {
    const known = new Set(['story.n1.clara.platform.1']);
    expect(findInvalidStoryBeats([claraZone], (key) => known.has(key))).toEqual([]);
  });
});
