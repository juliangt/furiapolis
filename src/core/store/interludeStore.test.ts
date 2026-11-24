import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '../events';
import { SAVE_STORAGE_KEY } from '../systems/save';
import { useCampaignStore } from './campaignStore';
import { attachInterlude, useInterludeStore } from './interludeStore';
import { useSaveStore } from './saveStore';
import { useSettingsStore } from './settingsStore';
import { useStoryStore } from './storyStore';
import { useToolStore } from './toolStore';

// ---------------------------------------------------------------------------
// Mocked localStorage (saveStore is the only I/O owner — same setup as
// `saveStore.test.ts`; the conductor must actually persist the grant).
// ---------------------------------------------------------------------------

const storage = new Map<string, string>();
const localStorageMock = {
  getItem: vi.fn((key: string) => storage.get(key) ?? null),
  setItem: vi.fn((key: string, value: string) => {
    storage.set(key, value);
  }),
  removeItem: vi.fn((key: string) => {
    storage.delete(key);
  }),
};
vi.stubGlobal('localStorage', localStorageMock);

const BEAT_ID = 'story.interlude.confiteria.n2';

function readSave(): Record<string, unknown> {
  const raw = localStorageMock.getItem(SAVE_STORAGE_KEY);
  return raw === null ? {} : (JSON.parse(raw) as Record<string, unknown>);
}

beforeEach(() => {
  storage.clear();
  useInterludeStore.setState({ active: null });
  useCampaignStore.setState({ levelId: 'level-02' });
  useSettingsStore.setState({ cameraModeId: 'orbit' });
  useSaveStore.setState({ lastCheckpoint: null, puzzlesSolved: [], storyBeatsFired: [] });
  useToolStore.setState({
    slots: [
      { kind: 'empty' },
      { kind: 'locked' },
      { kind: 'locked' },
    ],
    activeSlotIndex: 0,
  });
});

describe('slot-upgrade interlude conductor', () => {
  it('grants the slots, fires the beat through the engine and persists', () => {
    const started: string[] = [];
    gameEvents.on('story:beat-started', ({ beatId }) => started.push(beatId));

    useSaveStore.getState().requestCheckpoint('level-02', 'station-alpha');

    gameEvents.emit('balance:decision-confirmed', {
      index: 2,
      side: 'cristal',
      cristal: 1,
      hierro: 0,
    });

    // Slots granted (1 → 2) and persisted.
    expect(useToolStore.getState().slots.map((s) => s.kind)).toEqual([
      'empty',
      'empty',
      'locked',
    ]);
    expect(readSave()).toMatchObject({ slotsUnlocked: 2 });

    // Beat went through the REAL engine (unique latch + bus announce).
    expect(started).toEqual([BEAT_ID]);
    expect(useSaveStore.getState().storyBeatsFired).toContain(BEAT_ID);
    expect(readSave()).toMatchObject({ storyBeatsFired: [BEAT_ID] });

    // Card overlay state + scripted camera.
    expect(useInterludeStore.getState().active).toEqual({
      beatId: BEAT_ID,
      grantedSlots: [2],
    });
    expect(useSettingsStore.getState().cameraModeId).toBe('confiteria');
  });

  it('restores the camera and closes the card when the line finishes (skip)', () => {
    gameEvents.emit('balance:decision-confirmed', {
      index: 2,
      side: 'cristal',
      cristal: 1,
      hierro: 0,
    });
    expect(useSettingsStore.getState().cameraModeId).toBe('confiteria');

    gameEvents.emit('story:beat-completed', { beatId: BEAT_ID });

    expect(useInterludeStore.getState().active).toBeNull();
    expect(useSettingsStore.getState().cameraModeId).toBe('orbit');
  });

  it('skips advancing the beat when the player presses interact (full path)', () => {
    gameEvents.emit('balance:decision-confirmed', {
      index: 2,
      side: 'cristal',
      cristal: 1,
      hierro: 0,
    });
    // Subtitles call this on interact — completes the beat, releases queue.
    useStoryStore.getState().advanceStoryBeat();
    expect(useInterludeStore.getState().active).toBeNull();
  });

  it('writes a fallback checkpoint when none exists so the grant restores', () => {
    // No requestCheckpoint first: the dev shortcut path (fresh save).
    gameEvents.emit('balance:decision-confirmed', {
      index: 2,
      side: 'cristal',
      cristal: 1,
      hierro: 0,
    });
    const data = readSave();
    // loadSave only applies checkpoint content with a non-null checkpointId
    // (SPEC 05 §4.1: never null) — the grant must survive the reload.
    expect(data.checkpointId).not.toBeNull();
    expect(data.slotsUnlocked).toBe(2);
  });

  it('never re-grants: the unique latch and the slot count gate replays', () => {
    const started: string[] = [];
    gameEvents.on('story:beat-started', ({ beatId }) => started.push(beatId));

    gameEvents.emit('balance:decision-confirmed', {
      index: 2,
      side: 'cristal',
      cristal: 1,
      hierro: 0,
    });
    gameEvents.emit('story:beat-completed', { beatId: BEAT_ID });
    started.length = 0;

    // Same decision again (restored save replaying the valve).
    gameEvents.emit('balance:decision-confirmed', {
      index: 2,
      side: 'cristal',
      cristal: 1,
      hierro: 0,
    });

    expect(started).toEqual([]);
    expect(useInterludeStore.getState().active).toBeNull();
  });

  it('ignores decisions without an interlude entry', () => {
    const started: string[] = [];
    gameEvents.on('story:beat-started', ({ beatId }) => started.push(beatId));

    useCampaignStore.setState({ levelId: 'level-01' });
    gameEvents.emit('balance:decision-confirmed', {
      index: 1,
      side: 'hierro',
      cristal: 0,
      hierro: 1,
    });

    expect(started).toEqual([]);
    expect(useInterludeStore.getState().active).toBeNull();
    expect(useToolStore.getState().slots[1]).toEqual({ kind: 'locked' });
  });
});

// Wire the conductor once (same idempotent attach the app entry uses).
attachInterlude();
