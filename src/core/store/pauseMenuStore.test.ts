import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from './gameStore';
import { useKeymapStore } from './keymapStore';
import { usePauseMenuStore } from './pauseMenuStore';
import { useSaveStore } from './saveStore';

// ---------------------------------------------------------------------------
// Mocked localStorage (backToMenu flushes a save snapshot through the save
// store's I/O — same pattern as menuStore.test.ts / saveStore.test.ts).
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
  useKeymapStore.setState({ open: false });
  usePauseMenuStore.setState({ settingsOpen: false });
  useGameStore.setState({ phase: 'menu' });
});

describe('pauseMenuStore', () => {
  it('openSettings only works while paused', () => {
    useGameStore.setState({ phase: 'playing' });
    usePauseMenuStore.getState().openSettings();
    expect(usePauseMenuStore.getState().settingsOpen).toBe(false);

    useGameStore.setState({ phase: 'paused' });
    usePauseMenuStore.getState().openSettings();
    expect(usePauseMenuStore.getState().settingsOpen).toBe(true);
  });

  it('resume rewinds to playing, closes the settings sub-screen and is a no-op outside pause', () => {
    useGameStore.setState({ phase: 'paused' });
    usePauseMenuStore.setState({ settingsOpen: true });

    usePauseMenuStore.getState().resume();

    expect(useGameStore.getState().phase).toBe('playing');
    expect(usePauseMenuStore.getState().settingsOpen).toBe(false);

    // Playing already: resume must not flip anything.
    usePauseMenuStore.getState().resume();
    expect(useGameStore.getState().phase).toBe('playing');
  });

  it('backToMenu flushes the run snapshot and re-enters the menu phase', () => {
    useGameStore.setState({ phase: 'paused' });
    usePauseMenuStore.setState({ settingsOpen: true });
    useKeymapStore.setState({ open: true });
    useSaveStore.setState({ lastCheckpoint: { levelId: 'level-01', checkpointId: 'station-alpha' } });

    usePauseMenuStore.getState().backToMenu();

    expect(useGameStore.getState().phase).toBe('menu');
    expect(usePauseMenuStore.getState().settingsOpen).toBe(false);
    expect(useKeymapStore.getState().open).toBe(false);
    // Save-state coherence: the snapshot was persisted (localStorage write)
    // and the checkpoint reference survives for Continue in the main menu.
    expect(localStorageMock.setItem).toHaveBeenCalled();
    expect(useSaveStore.getState().lastCheckpoint).toEqual({
      levelId: 'level-01',
      checkpointId: 'station-alpha',
    });
  });

  it('backToMenu is a no-op outside pause', () => {
    useGameStore.setState({ phase: 'playing' });
    usePauseMenuStore.getState().backToMenu();
    expect(useGameStore.getState().phase).toBe('playing');
    expect(localStorageMock.setItem).not.toHaveBeenCalled();
  });
});
