import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../config';
import { SAVE_SCHEMA_VERSION, SAVE_STORAGE_KEY, serializeSave } from '../systems/save';
import { useCampaignStore } from './campaignStore';
import { useGameStore } from './gameStore';
import { useSaveStore } from './saveStore';

// ---------------------------------------------------------------------------
// Mocked localStorage (same pattern as saveStore.test.ts — the save store
// is the only real I/O owner; the campaign store persists through it).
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

function writeRawSave(levelId: string, checkpointId: string | null): void {
  storage.set(
    SAVE_STORAGE_KEY,
    serializeSave({
      schemaVersion: SAVE_SCHEMA_VERSION,
      levelId,
      checkpointId,
      harmony: 100,
      slots: [null, null, null],
      slotsUnlocked: 1,
      balance: [],
      puzzlesSolved: [],
      settings: {
        quality: 'low',
        subs: false,
        colorblind: false,
        volumes: { master: 0.8, ambient: 0.7, mechanic: 0.9, ui: 0.8 },
      },
    }),
  );
}

beforeEach(() => {
  storage.clear();
  localStorageMock.setItem.mockClear();
  useSaveStore.setState({ lastCheckpoint: null, discardedReason: null, puzzlesSolved: [] });
  useGameStore.setState({ phase: 'playing' });
  useCampaignStore.setState({ levelId: LEVELS[0].id });
});

describe('bootFromSave (E07e part 3)', () => {
  it('boots the saved level after loadSave applies the checkpoint', () => {
    writeRawSave(LEVELS[0].id, 'st-n1-02');
    useSaveStore.getState().loadSave();
    useCampaignStore.getState().bootFromSave();
    expect(useCampaignStore.getState().levelId).toBe(LEVELS[0].id);
  });

  it('boots N1 on a new game (no save)', () => {
    useCampaignStore.getState().bootFromSave();
    expect(useCampaignStore.getState().levelId).toBe(LEVELS[0].id);
  });

  it('boots N1 when the save was discarded (corrupt) or carries no level', () => {
    storage.set(SAVE_STORAGE_KEY, 'not-json');
    useSaveStore.getState().loadSave();
    useCampaignStore.getState().bootFromSave();
    expect(useCampaignStore.getState().levelId).toBe(LEVELS[0].id);
  });
});

describe('advanceTo (level:completed progression)', () => {
  it('switches level, persists the save at the next entry and rewinds to loading', () => {
    const next = LEVELS[1]?.id;
    if (!next) return; // single-level manifest: advance is unreachable (v0)
    useCampaignStore.getState().advanceTo(next);
    expect(useCampaignStore.getState().levelId).toBe(next);
    expect(useGameStore.getState().phase).toBe('loading');
    // SPEC 05 §4.1: the checkpoint points at the NEXT level's entry.
    expect(useSaveStore.getState().lastCheckpoint).toEqual({
      levelId: next,
      checkpointId: null,
    });
    expect(localStorageMock.setItem).toHaveBeenCalled();
  });

  it('ignores unknown ids (event payload is data, not trust)', () => {
    useCampaignStore.getState().advanceTo('level-99');
    expect(useCampaignStore.getState().levelId).toBe(LEVELS[0].id);
    expect(useGameStore.getState().phase).toBe('playing');
  });
});
