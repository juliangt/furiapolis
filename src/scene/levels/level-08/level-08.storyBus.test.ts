import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '@/core/events';
import { useEndingStore } from '@/core/store';
import { useSaveStore } from '@/core/store';
import { useStoryStore } from '@/core/store';
import {
  ACCESS_BOARD_TRIGGER_ID,
  ACCESS_RIDE_LATCH,
  LEVEL_08_STORY_BEATS,
  accessRideSkipped,
} from './level-08.data';

// The conductor latches unique beats into saveStore, which persists via
// localStorage — mocked here (same approach as storyStore.test.ts).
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
// `accessRideSkipped` consults `window.location.search` for the dev
// `?bossPhase` jump; stub a clean URL (node environment has no window).
vi.stubGlobal('window', { location: { search: '' } });

/** Records bus story events; `ids()` reads the started log. */
function recordStoryEvents() {
  const started: string[] = [];
  gameEvents.on('story:beat-started', (payload) => started.push(payload.beatId));
  return { log: started, ids: () => [...started] };
}

/** Finishes the playing beat, releasing any queued ones. */
function drainQueue(): void {
  for (let i = 0; i < LEVEL_08_STORY_BEATS.length; i += 1) {
    useStoryStore.getState().advanceStoryBeat();
  }
}

/** The full scripted N8 sequence: F1 (phase 2) → F2 (phase 3) → F3 node
    zone → Armonía Cero, advancing the queue between signals. */
function playScriptedRun(): void {
  gameEvents.emit('boss:phase-changed', { previous: 'phase-1', next: 'phase-2' });
  drainQueue();
  gameEvents.emit('boss:phase-changed', { previous: 'phase-2', next: 'phase-3' });
  drainQueue();
  gameEvents.emit('trigger:entered', { id: 'zone.n8.node' });
  drainQueue();
  gameEvents.emit('boss:defeated', { phase: 'phase-3' });
  drainQueue();
}

beforeEach(() => {
  useSaveStore.getState().clearSave();
  useEndingStore.getState().reset();
  useStoryStore.getState().setStoryLevel('level-08', LEVEL_08_STORY_BEATS);
});

describe('N8 closure beats through the REAL story conductor (E17 part 2, issue #18)', () => {
  it('fires the 4 N8 beats exactly once, in scripted order, from boss/zone bus events', () => {
    const { ids } = recordStoryEvents();

    playScriptedRun();

    expect(ids()).toEqual([
      'beat.n8.vance-ofrecimiento',
      'beat.n8.clara-vistobueno',
      'beat.n8.clara-nodo',
      'beat.n8.vance-cierre',
    ]);
    expect(useSaveStore.getState().storyBeatsFired).toEqual([
      'beat.n8.vance-ofrecimiento',
      'beat.n8.clara-vistobueno',
      'beat.n8.clara-nodo',
      'beat.n8.vance-cierre',
    ]);
  });

  it('latches across re-fires: a boss retry at phase replays nothing', () => {
    const { ids } = recordStoryEvents();

    // Full scripted sequence once...
    playScriptedRun();
    expect(ids().length).toBe(4);

    // ...then bossStore re-fires everything on a retry/died-at-phase loop
    // (RF-074): the conductor must stay silent — unique latches hold.
    const before = useSaveStore.getState().storyBeatsFired.length;
    gameEvents.emit('boss:phase-changed', { previous: 'phase-1', next: 'phase-2' });
    gameEvents.emit('boss:phase-changed', { previous: 'phase-2', next: 'phase-3' });
    gameEvents.emit('boss:defeated', { phase: 'phase-3' });
    gameEvents.emit('trigger:entered', { id: 'zone.n8.node' });
    drainQueue();

    expect(ids().length).toBe(4);
    expect(useSaveStore.getState().storyBeatsFired.length).toBe(before);
  });

  it('seeds the latches from the save on remount: a boss replay after reload stays quiet', () => {
    useSaveStore.getState().markStoryBeatFired('beat.n8.vance-ofrecimiento');
    // Level remount after a death mid-fight rebuilds the registry — the
    // engine re-seeds from the persistent save (RF-094).
    useStoryStore.getState().setStoryLevel('level-08', LEVEL_08_STORY_BEATS);
    const { ids } = recordStoryEvents();

    gameEvents.emit('boss:phase-changed', { previous: 'phase-1', next: 'phase-2' });
    drainQueue();

    expect(ids()).toEqual([]);
    expect(
      useSaveStore.getState().storyBeatsFired.filter((id) => id === 'beat.n8.vance-ofrecimiento'),
    ).toEqual(['beat.n8.vance-ofrecimiento']);
  });
});

describe('access ride latch (E17 part 1, issue #18)', () => {
  it('plays the ride on a fresh save and skips it once latched', () => {
    expect(accessRideSkipped()).toBe(false);
    useSaveStore.getState().markStoryBeatFired(ACCESS_RIDE_LATCH);
    expect(accessRideSkipped()).toBe(true);
    expect(useSaveStore.getState().storyBeatsFired).toContain(ACCESS_RIDE_LATCH);
  });

  it('round-trips the latch through the persisted save (ride never replays next session)', () => {
    useSaveStore.getState().markStoryBeatFired(ACCESS_RIDE_LATCH);
    const stored = JSON.parse(
      storage.get('furiapolis.save.v1') ?? '{}',
    ) as { storyBeatsFired?: string[] };
    expect(stored.storyBeatsFired).toContain(ACCESS_RIDE_LATCH);

    // Reload the persisted save (same path a fresh session takes).
    useSaveStore.getState().loadSave();
    expect(accessRideSkipped()).toBe(true);
  });

  it('clearSave re-arms the ride, the decisions and the ending latch (new game)', () => {
    useSaveStore.getState().markStoryBeatFired(ACCESS_RIDE_LATCH);
    useEndingStore.setState({ sceneId: 'ending-mediador' });
    expect(useEndingStore.getState().sceneId).toBe('ending-mediador');
    expect(accessRideSkipped()).toBe(true);

    useSaveStore.getState().clearSave();
    useEndingStore.getState().reset();

    expect(accessRideSkipped()).toBe(false);
    expect(useSaveStore.getState().storyBeatsFired).toEqual([]);
    expect(useEndingStore.getState().sceneId).toBeNull();
  });

  it('keeps the boarding trigger distinct from the latch id (re-arm semantics)', () => {
    expect(ACCESS_BOARD_TRIGGER_ID).not.toBe(ACCESS_RIDE_LATCH);
    expect(ACCESS_RIDE_LATCH).toBe('level-08.access-ride');
  });
});
