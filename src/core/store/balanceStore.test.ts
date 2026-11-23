import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '../events';
import { useBalanceStore } from './balanceStore';
import { useSaveStore } from './saveStore';

// ---------------------------------------------------------------------------
// Mocked localStorage (save round-trip exercises saveStore's I/O).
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
  useBalanceStore.getState().reset();
  useSaveStore.setState({ lastCheckpoint: null, discardedReason: null, puzzlesSolved: [] });
});

// ---------------------------------------------------------------------------
// Decision registry + irreversibility (RF-044)
// ---------------------------------------------------------------------------

describe('useBalanceStore.confirmDecision', () => {
  it('appends the decision and emits confirmed + effects + checkpoint events', () => {
    const confirmed = vi.fn();
    const effects = vi.fn();
    const checkpoint = vi.fn();
    gameEvents.on('balance:decision-confirmed', confirmed);
    gameEvents.on('balance:effects-applied', effects);
    gameEvents.on('checkpoint:requested', checkpoint);

    useBalanceStore.getState().confirmDecision('cristal', 'level-01');

    expect(useBalanceStore.getState().decisions).toEqual(['cristal']);
    expect(confirmed).toHaveBeenCalledWith({
      index: 1,
      side: 'cristal',
      cristal: 1,
      hierro: 0,
    });
    expect(effects).toHaveBeenCalledWith({
      levelIndex: 2,
      levelId: 'level-01',
      effects: {
        'watcher-patrols': 0.75,
        turrets: -1,
        'steam-leaks': 1.25,
        'platform-cycle': 1.15,
        'timer-window': 0.9,
      },
    });
    expect(checkpoint).toHaveBeenCalledWith({ stationId: null, levelId: 'level-01' });
  });

  it('is irreversible: no undo, and re-confirming past 8 is a no-op (RF-044)', () => {
    const store = useBalanceStore.getState();
    for (let i = 0; i < 8; i += 1) {
      useBalanceStore.getState().confirmDecision(i % 2 === 0 ? 'cristal' : 'hierro', 'level-x');
    }
    expect(useBalanceStore.getState().decisions).toHaveLength(8);
    // The store exposes no removal; an extra confirm is silently rejected.
    useBalanceStore.getState().confirmDecision('cristal', 'level-x');
    expect(useBalanceStore.getState().decisions).toHaveLength(8);
    expect(store.getEnding()).toBe('mediador'); // 4/4 after the alternation.
  });
});

describe('getEnding / effectsFor', () => {
  it('ending is null until 8 decisions are in', () => {
    expect(useBalanceStore.getState().getEnding()).toBeNull();
    for (let i = 0; i < 5; i += 1) {
      useBalanceStore.getState().confirmDecision('hierro', 'level-x');
    }
    expect(useBalanceStore.getState().getEnding()).toBeNull();
  });

  it('effectsFor returns the neutral set before any decision', () => {
    const effects = useBalanceStore.getState().effectsFor(2);
    expect(effects['watcher-patrols']).toBe(1);
    expect(effects.turrets).toBe(0);
    expect(effects['platform-cycle']).toBe(1);
  });

  it('effectsFor reflects the prior decision for the next level', () => {
    useBalanceStore.getState().confirmDecision('hierro', 'level-01');
    const effects = useBalanceStore.getState().effectsFor(2);
    expect(effects['watcher-patrols']).toBe(1.25);
    expect(effects.turrets).toBe(1);
    expect(effects['timer-window']).toBe(1.1);
  });
});

// ---------------------------------------------------------------------------
// Save round-trip (SPEC 05 §3: balance is checkpoint content)
// ---------------------------------------------------------------------------

describe('balance save round-trip', () => {
  it('persists decisions on checkpoint:requested and restores them', () => {
    useBalanceStore.getState().confirmDecision('cristal', 'level-01');
    useSaveStore.getState().requestCheckpoint('level-02', 'station-beta');

    // Simulate a boot: reset runtime, then load from storage.
    useBalanceStore.getState().reset();
    expect(useBalanceStore.getState().decisions).toEqual([]);
    useSaveStore.getState().loadSave();
    expect(useBalanceStore.getState().decisions).toEqual(['cristal']);
  });

  it('a tampered balance side in storage discards the save (corrupt)', () => {
    useSaveStore.getState().requestCheckpoint('level-01', 'station-alpha');
    const raw = JSON.parse(storage.get('furiapolis.save.v1') as string);
    raw.balance = ['plata'];
    storage.set('furiapolis.save.v1', JSON.stringify(raw));

    useSaveStore.getState().loadSave();
    expect(useSaveStore.getState().discardedReason).toBe('corrupt');
    expect(useBalanceStore.getState().decisions).toEqual([]);
  });

  it('clearSave resets the balance registry (new game)', () => {
    useBalanceStore.getState().confirmDecision('hierro', 'level-01');
    useSaveStore.getState().clearSave();
    expect(useBalanceStore.getState().decisions).toEqual([]);
  });
});
