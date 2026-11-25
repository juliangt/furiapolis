import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../config';
import { useCampaignStore } from './campaignStore';
import { useGameStore } from './gameStore';
import { useMenuStore, selectCanContinue } from './menuStore';
import { useSaveStore } from './saveStore';
import { useToolStore } from './toolStore';

// ---------------------------------------------------------------------------
// Mocked localStorage (menuStore touches the save store's I/O through
// clearSave — same pattern as saveStore.test.ts).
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

beforeEach(() => {
  storage.clear();
  useSaveStore.setState({
    lastCheckpoint: null,
    discardedReason: null,
    puzzlesSolved: [],
    storyBeatsFired: [],
  });
  useCampaignStore.setState({ levelId: LEVELS[0].id });
  useGameStore.setState({ phase: 'menu' });
});

describe('selectCanContinue', () => {
  it('is true only with a restored valid checkpoint and no discarded payload', () => {
    expect(
      selectCanContinue({ lastCheckpoint: { levelId: 'level-02', checkpointId: null }, discardedReason: null }),
    ).toBe(true);
    // No save at all (fresh boot).
    expect(selectCanContinue({ lastCheckpoint: null, discardedReason: null })).toBe(false);
    // Settings-only save (empty levelId — never booted a level).
    expect(selectCanContinue({ lastCheckpoint: { levelId: '', checkpointId: null }, discardedReason: null })).toBe(
      false,
    );
    // Corrupt / version-mismatched: discarded clean at boot, no Continue.
    expect(
      selectCanContinue({ lastCheckpoint: null, discardedReason: 'corrupt' }),
    ).toBe(false);
    expect(
      selectCanContinue({ lastCheckpoint: { levelId: 'level-01', checkpointId: null }, discardedReason: 'version-mismatch' }),
    ).toBe(false);
  });
});

describe('menuStore', () => {
  it('startContinue rewinds to the loading phase when a valid save exists', () => {
    useSaveStore.setState({ lastCheckpoint: { levelId: 'level-01', checkpointId: 'station-alpha' } });

    useMenuStore.getState().startContinue();

    expect(useGameStore.getState().phase).toBe('loading');
    // The save stays untouched (already applied at boot `loadSave`).
    expect(useSaveStore.getState().lastCheckpoint).toEqual({
      levelId: 'level-01',
      checkpointId: 'station-alpha',
    });
  });

  it('startContinue is a no-op without a valid save', () => {
    useMenuStore.getState().startContinue();
    expect(useGameStore.getState().phase).toBe('menu');
  });

  it('startNewGame wipes the save, resets run-scoped stores and boots level 1', () => {
    // Simulate a restored run: checkpoint in a later level, unlocked slots.
    useSaveStore.setState({ lastCheckpoint: { levelId: 'level-03', checkpointId: null } });
    useToolStore.setState({ activeSlotIndex: 2 });
    useCampaignStore.setState({ levelId: 'level-03' });

    useMenuStore.getState().startNewGame();

    expect(useGameStore.getState().phase).toBe('loading');
    expect(useCampaignStore.getState().levelId).toBe(LEVELS[0].id);
    expect(useToolStore.getState().activeSlotIndex).toBe(0);
    // The save is gone from localStorage (clean new game).
    expect(useSaveStore.getState().lastCheckpoint).toBeNull();
    expect(localStorageMock.removeItem).toHaveBeenCalled();
  });
});
