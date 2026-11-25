import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '../events';
import type { StoryBeat } from '../systems/story';
import { useSaveStore } from './saveStore';
import { useStoryStore } from './storyStore';

// The conductor latches unique beats into saveStore, which persists via
// localStorage — mocked here (same approach as saveStore.test.ts).
const storage = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: vi.fn((key: string) => storage.get(key) ?? null),
  setItem: vi.fn((key: string, value: string) => {
    storage.set(key, value);
  }),
  removeItem: vi.fn((key: string) => {
    storage.delete(key);
  }),
});

const LEVEL = 'level-01';

const beats: StoryBeat[] = [
  {
    id: 'beat.clara.tutorial',
    levelId: LEVEL,
    channel: 'clara-tube',
    trigger: { kind: 'zone', volumeId: 'zone.anden' },
    lines: ['story.test.line1', 'story.test.line2'],
    unique: true,
  },
  {
    id: 'beat.vance.queued',
    levelId: LEVEL,
    channel: 'vance-screen',
    trigger: { kind: 'zone', volumeId: 'zone.subestacion' },
    lines: ['story.test.line3'],
    unique: true,
  },
  {
    id: 'beat.repeatable',
    levelId: LEVEL,
    channel: 'varga-speaker',
    trigger: { kind: 'event', eventId: 'balance:decision-confirmed' },
    lines: ['story.test.line1'],
    unique: false,
    cooldownS: 0,
  },
  {
    id: 'beat.other-level',
    levelId: 'level-99',
    channel: 'clara-tube',
    trigger: { kind: 'zone', volumeId: 'zone.anden' },
    lines: ['story.test.line1'],
    unique: false,
  },
];

/** Records bus story events and returns the log with a drain helper. */
function recordStoryEvents() {
  const started: Array<{ beatId: string; channel: string; lines: string[] }> = [];
  const completed: string[] = [];
  gameEvents.on('story:beat-started', (payload) => started.push({ ...payload }));
  gameEvents.on('story:beat-completed', (payload) => completed.push(payload.beatId));
  return {
    started,
    completed,
    ids: () => started.map((entry) => entry.beatId),
  };
}

beforeEach(() => {
  useSaveStore.getState().clearSave();
  useStoryStore.getState().setStoryLevel(LEVEL, beats);
});

describe('useStoryStore — narrative runtime conductor (issue #41 part 3)', () => {
  it('starts a zone beat on trigger:entered, carrying the line keys', () => {
    const log = recordStoryEvents();
    gameEvents.emit('trigger:entered', { id: 'zone.anden' });
    expect(log.ids()).toEqual(['beat.clara.tutorial']);
    expect(log.started[0]).toEqual({
      beatId: 'beat.clara.tutorial',
      channel: 'clara-tube',
      lines: ['story.test.line1', 'story.test.line2'],
    });
  });

  it('latches a unique beat into the save at START (RF-094 persistence)', () => {
    recordStoryEvents();
    gameEvents.emit('trigger:entered', { id: 'zone.anden' });
    expect(useSaveStore.getState().storyBeatsFired).toContain('beat.clara.tutorial');
  });

  it('debounces a unique beat: re-entry, restart and other volumes stay quiet', () => {
    const log = recordStoryEvents();
    gameEvents.emit('trigger:entered', { id: 'zone.anden' });
    gameEvents.emit('trigger:exited', { id: 'zone.anden' });
    gameEvents.emit('trigger:entered', { id: 'zone.anden' });
    gameEvents.emit('trigger:entered', { id: 'zone.subestacion' });
    expect(log.ids()).toEqual(['beat.clara.tutorial']);
  });

  it('only fires beats of the active level', () => {
    const log = recordStoryEvents();
    gameEvents.emit('trigger:entered', { id: 'zone.subestacion' });
    expect(log.ids()).toEqual(['beat.vance.queued']);
  });

  it('advances: completed releases the queue and starts the next beat', () => {
    const log = recordStoryEvents();
    gameEvents.emit('trigger:entered', { id: 'zone.anden' });
    gameEvents.emit('trigger:entered', { id: 'zone.subestacion' });
    expect(log.ids()).toEqual(['beat.clara.tutorial']); // queued, not dropped

    useStoryStore.getState().advanceStoryBeat();
    expect(log.completed).toEqual(['beat.clara.tutorial']);
    expect(log.ids()).toEqual(['beat.clara.tutorial', 'beat.vance.queued']);

    useStoryStore.getState().advanceStoryBeat();
    expect(log.completed).toEqual(['beat.clara.tutorial', 'beat.vance.queued']);
    expect(log.started).toHaveLength(2); // queue drained
  });

  it('advanceStoryBeat is a no-op when nothing is playing', () => {
    const log = recordStoryEvents();
    useStoryStore.getState().advanceStoryBeat();
    expect(log.completed).toEqual([]);
  });

  it('fires event-trigger beats from gameplay bus events', () => {
    const log = recordStoryEvents();
    gameEvents.emit('balance:decision-confirmed', {
      index: 1,
      side: 'cristal',
      cristal: 1,
      hierro: 0,
    });
    expect(log.ids()).toEqual(['beat.repeatable']);
  });

  it('maps the bus puzzle:solved event to the puzzle:<id> trigger (E09b part 6)', () => {
    const log = recordStoryEvents();
    const beatsWithPuzzle: StoryBeat[] = [
      ...beats,
      {
        id: 'beat.vance.puzzle',
        levelId: LEVEL,
        channel: 'vance-screen',
        trigger: { kind: 'event', eventId: 'puzzle:PUZ-01-C' },
        lines: ['story.test.line3'],
        unique: true,
      },
    ];
    useStoryStore.getState().setStoryLevel(LEVEL, beatsWithPuzzle);
    gameEvents.emit('puzzle:solved', { puzzleId: 'PUZ-01-C' });
    expect(log.ids()).toEqual(['beat.vance.puzzle']);
    // Debounce: re-emitting the latch (idempotent save) never replays it.
    gameEvents.emit('puzzle:solved', { puzzleId: 'PUZ-01-C' });
    expect(log.ids()).toEqual(['beat.vance.puzzle']);
  });

  it('re-arms a repeatable beat after it finishes (cooldown 0)', () => {
    const log = recordStoryEvents();
    gameEvents.emit('balance:decision-confirmed', {
      index: 1,
      side: 'cristal',
      cristal: 1,
      hierro: 0,
    });
    useStoryStore.getState().advanceStoryBeat();
    gameEvents.emit('balance:decision-confirmed', {
      index: 2,
      side: 'hierro',
      cristal: 1,
      hierro: 1,
    });
    expect(log.ids()).toEqual(['beat.repeatable', 'beat.repeatable']);
  });

  it('maps boss phase/defeat events to the boss:<event>:<id> triggers (E17 part 2)', () => {
    const log = recordStoryEvents();
    const beatsWithBoss: StoryBeat[] = [
      ...beats,
      {
        id: 'beat.vance.postf1',
        levelId: LEVEL,
        channel: 'vance-screen',
        trigger: { kind: 'event', eventId: 'boss:phase-changed:phase-2' },
        lines: ['story.test.line3'],
        unique: true,
      },
      {
        id: 'beat.vance.cierre',
        levelId: LEVEL,
        channel: 'vance-screen',
        trigger: { kind: 'event', eventId: 'boss:defeated' },
        lines: ['story.test.line3'],
        unique: true,
      },
    ];
    useStoryStore.getState().setStoryLevel(LEVEL, beatsWithBoss);
    gameEvents.emit('boss:phase-changed', { previous: 'phase-1', next: 'phase-2' });
    useStoryStore.getState().advanceStoryBeat();
    gameEvents.emit('boss:defeated', { phase: 'phase-3' });
    expect(log.ids()).toEqual(['beat.vance.postf1', 'beat.vance.cierre']);
    // Debounce: re-emitting (bossStore re-emits on retry) never replays.
    gameEvents.emit('boss:phase-changed', { previous: 'phase-1', next: 'phase-2' });
    expect(log.ids()).toEqual(['beat.vance.postf1', 'beat.vance.cierre']);
  });

  it('seeds the fired registry from the save on setStoryLevel', () => {
    recordStoryEvents();
    gameEvents.emit('trigger:entered', { id: 'zone.anden' });
    // Level rebuilt (death/remount/session restore): the unique beat must
    // NOT replay — the latch comes from the save, not from engine memory.
    useStoryStore.getState().setStoryLevel(LEVEL, beats);
    const started: string[] = [];
    gameEvents.on('story:beat-started', ({ beatId }) => started.push(beatId));
    gameEvents.emit('trigger:entered', { id: 'zone.anden' });
    expect(started).toEqual([]);
  });
});
