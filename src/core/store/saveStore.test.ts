import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_QUALITY, FREQUENCY_CONFIG, PLAYER_CAMERA_CONFIG } from '../config';
import {
  parseSave,
  restoreSlots,
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
  serializeSave,
  type SaveData,
} from '../systems/save';
import { gameEvents } from '../events';
import { useCampaignStore } from './campaignStore';
import { useSaveStore } from './saveStore';
import { useSettingsStore } from './settingsStore';
import { useToolStore } from './toolStore';

// ---------------------------------------------------------------------------
// Mocked localStorage (the store is the only I/O owner — keep the pure
// system tests in `systems/save.test.ts` storage-free).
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

/** Valid save fixture (schema v1). */
const validSave: SaveData = {
  schemaVersion: SAVE_SCHEMA_VERSION,
  levelId: 'level-01',
  checkpointId: 'station-alpha',
  harmony: 100,
  slots: [{ hz: 18.5, phase: -1, band: 'baja' }, null, { hz: 45, phase: 1, band: 'media' }],
  slotsUnlocked: 3,
  balance: [],
  puzzlesSolved: ['puzzle-door-1'],
  settings: {
    quality: 'medium',
    subs: false,
    colorblind: true,
    volumes: { master: 0.5, ambient: 0.4, mechanic: 0.6, ui: 0.7 },
  },
};

beforeEach(() => {
  storage.clear();
  localStorageMock.setItem.mockClear();
  useSaveStore.setState({ lastCheckpoint: null, discardedReason: null, puzzlesSolved: [] });
  useToolStore.setState({
    slots: [{ kind: 'empty' }, { kind: 'locked' }, { kind: 'locked' }],
    activeSlotIndex: 0,
  });
  useSettingsStore.setState({
    quality: 'high',
    subtitles: true,
    colorblindMode: false,
    audioVolumes: { master: 0.8, ambient: 0.7, mechanics: 0.9, ui: 0.8 },
    musicVolume: 0,
  });
});

describe('saveStore round-trip', () => {
  it('persists a checkpoint and restores slots + settings on load', () => {
    useSettingsStore.getState().setQuality('medium');
    useSettingsStore.getState().setSubtitles(false);
    useSettingsStore.getState().setColorblindMode(true);
    useToolStore.setState((state) => {
      const slots = [...state.slots];
      slots[0] = { kind: 'filled', sample: { hz: 18.5, phase: -1, band: 'baja', sourceId: 'n1' } };
      return { slots: [...slots, ...[]] };
    });
    // Unlock all three slots with two filled.
    useToolStore.setState((state) => {
      const slots = [...state.slots];
      slots[1] = { kind: 'empty' };
      slots[2] = { kind: 'filled', sample: { hz: 45, phase: 1, band: 'media', sourceId: 'n2' } };
      return { slots };
    });

    useSaveStore.getState().requestCheckpoint('level-01', 'station-alpha');

    expect(localStorageMock.setItem).toHaveBeenCalledOnce();
    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(stored.schemaVersion).toBe(1);
    expect(stored.levelId).toBe('level-01');
    expect(stored.checkpointId).toBe('station-alpha');
    expect(stored.slotsUnlocked).toBe(3);
    expect(stored.slots[0]).toEqual({ hz: 18.5, phase: -1, band: 'baja' });
    expect(stored.slots[1]).toBeNull();
    expect(stored.settings).toEqual({
      quality: 'medium',
      subs: false,
      colorblind: true,
      reduceAberration: false,
      sensitivity: PLAYER_CAMERA_CONFIG.sensitivity,
      subtitleSize: 'normal',
      revealLayers: { cables: true, pipes: true, 'vision-cone': true, 'light-volume': true },
      reduceFlicker: false,
      mouseEnabled: false, // issue #163 additive field, default off
      musicVolume: 0, // issue #181 additive field, default off
      volumes: { master: 0.8, ambient: 0.7, mechanic: 0.9, ui: 0.8 },
    });

    // Reset stores, then load: everything comes back.
    useToolStore.setState({
      slots: [{ kind: 'empty' }, { kind: 'locked' }, { kind: 'locked' }],
    });
    useSettingsStore.setState({ quality: 'high', subtitles: true, colorblindMode: false });
    useSaveStore.setState({ puzzlesSolved: [] });

    useSaveStore.getState().loadSave();

    expect(useSaveStore.getState().discardedReason).toBeNull();
    expect(useSaveStore.getState().lastCheckpoint).toEqual({
      levelId: 'level-01',
      checkpointId: 'station-alpha',
    });
    // The placeholder puzzle registry was empty at save time, so it round-trips empty.
    expect(useSaveStore.getState().puzzlesSolved).toEqual([]);
    const slots = useToolStore.getState().slots;
    expect(slots[0]).toMatchObject({ kind: 'filled', sample: { hz: 18.5, phase: -1, band: 'baja' } });
    expect(slots[1]).toEqual({ kind: 'empty' });
    expect(slots[2]).toMatchObject({ kind: 'filled', sample: { hz: 45, phase: 1, band: 'media' } });
    // Restoration returns Stability to full (SPEC 05 §3).
    expect(useSettingsStore.getState().quality).toBe('medium');
    expect(useSettingsStore.getState().subtitles).toBe(false);
    expect(useSettingsStore.getState().colorblindMode).toBe(true);
  });

  it('restores a level-entry save (checkpointId null, issue #15 integration): boots that level, not N1', () => {
    // advanceTo writes the NEXT level's entry (SPEC 05 §4.1): a valid level
    // reference with a null station — the spawn baseline. loadSave must keep
    // the reference so bootFromSave resolves that level on reload.
    useSaveStore.getState().requestCheckpoint('level-06', null);

    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(stored.levelId).toBe('level-06');
    expect(stored.checkpointId).toBeNull();

    useSaveStore.setState({ lastCheckpoint: null, puzzlesSolved: [] });
    useSaveStore.getState().loadSave();

    expect(useSaveStore.getState().discardedReason).toBeNull();
    expect(useSaveStore.getState().lastCheckpoint).toEqual({
      levelId: 'level-06',
      checkpointId: null,
    });
  });

  it('round-trips a SPECIAL 0 Hz slot (band null) through the save (RF-017)', () => {
    useToolStore.setState((state) => {
      const slots = [...state.slots];
      slots[0] = { kind: 'filled', sample: { hz: 0, phase: 1, band: null, sourceId: 'em.n3.nulo' } };
      return { slots };
    });
    useSaveStore.getState().requestCheckpoint('level-03', 'station-echo');

    // Serialized verbatim: `band: null` is a legal saved value (SPEC 03 §1.2).
    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(stored.slots[0]).toEqual({ hz: 0, phase: 1, band: null });

    // Restore: the special sample comes back as band null — NOT faked into a
    // band (a faked 'baja' would let standard receivers accept 0 Hz again).
    useToolStore.setState({
      slots: [{ kind: 'locked' }, { kind: 'locked' }, { kind: 'locked' }],
    });
    useSaveStore.getState().loadSave();
    expect(useToolStore.getState().slots[0]).toMatchObject({
      kind: 'filled',
      sample: { hz: 0, phase: 1, band: null },
    });

    // Corrupt guard: a junk band still rejects the whole save as corrupt.
    const corrupt = JSON.parse(storage.get(SAVE_STORAGE_KEY)!);
    corrupt.slots[0].band = 'fantasma';
    expect(parseSave(JSON.stringify(corrupt)).ok).toBe(false);
  });

  it('announces puzzle:solved on the bus ONCE per puzzle (E09b part 6)', () => {
    useSaveStore.setState({ lastCheckpoint: null, puzzlesSolved: [] });
    const solved: string[] = [];
    gameEvents.on('puzzle:solved', ({ puzzleId }) => solved.push(puzzleId));
    useSaveStore.getState().markPuzzleSolved('PUZ-01-C');
    // Idempotent latch: re-solving never re-emits (the story beat behind it
    // must not fire twice).
    useSaveStore.getState().markPuzzleSolved('PUZ-01-C');
    expect(solved).toEqual(['PUZ-01-C']);
  });

  it('persists per-step puzzle latches into puzzlesSolved (RF-087, schema-pure)', () => {
    useSaveStore.setState({ lastCheckpoint: null, puzzlesSolved: [] });
    useSaveStore.getState().markPuzzleFlag('PUZ-01-C.rx.n1.sub-1');
    useSaveStore.getState().markPuzzleFlag('PUZ-01-C.rx.n1.sub-2');
    // Idempotent.
    useSaveStore.getState().markPuzzleFlag('PUZ-01-C.rx.n1.sub-1');
    expect(useSaveStore.getState().puzzlesSolved).toEqual([
      'PUZ-01-C.rx.n1.sub-1',
      'PUZ-01-C.rx.n1.sub-2',
    ]);
    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    // The saved shape is the SPEC 02 §4 v1 schema (plus the optional
    // additive `storyBeatsFired` extension, RF-094 — schemaVersion stays 1).
    expect(Object.keys(stored).sort()).toEqual(
      [
        'schemaVersion',
        'levelId',
        'checkpointId',
        'harmony',
        'slots',
        'slotsUnlocked',
        'balance',
        'puzzlesSolved',
        'settings',
        'storyBeatsFired',
      ].sort(),
    );
    expect(stored.puzzlesSolved).toEqual(['PUZ-01-C.rx.n1.sub-1', 'PUZ-01-C.rx.n1.sub-2']);
    // Reload restores the latches.
    useSaveStore.setState({ puzzlesSolved: [] });
    useSaveStore.getState().loadSave();
    expect(useSaveStore.getState().puzzlesSolved).toEqual([
      'PUZ-01-C.rx.n1.sub-1',
      'PUZ-01-C.rx.n1.sub-2',
    ]);
  });

  it('persists fired unique story beats (RF-094, additive optional field)', () => {
    useSaveStore.setState({ lastCheckpoint: null, puzzlesSolved: [], storyBeatsFired: [] });
    useSaveStore.getState().markStoryBeatFired('N1.clara.platform');
    // Idempotent.
    useSaveStore.getState().markStoryBeatFired('N1.clara.platform');
    expect(useSaveStore.getState().storyBeatsFired).toEqual(['N1.clara.platform']);
    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(stored.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(stored.storyBeatsFired).toEqual(['N1.clara.platform']);
    // Reload restores the registry: the beat never replays after a reload.
    useSaveStore.setState({ storyBeatsFired: [] });
    useSaveStore.getState().loadSave();
    expect(useSaveStore.getState().storyBeatsFired).toEqual(['N1.clara.platform']);
  });

  it('loads a legacy v1 save without storyBeatsFired to an empty registry', () => {
    const legacy = serializeSave(validSave);
    storage.set(SAVE_STORAGE_KEY, legacy);
    useSaveStore.getState().loadSave();
    expect(useSaveStore.getState().discardedReason).toBeNull();
    expect(useSaveStore.getState().storyBeatsFired).toEqual([]);
  });

  it('accepts a legacy v1 save without per-step latches (backward compatible)', () => {
    // Saves written before E07 carry the exact §4 shape — they must load.
    const legacy = serializeSave(validSave);
    storage.set(SAVE_STORAGE_KEY, legacy);
    useSaveStore.getState().loadSave();
    expect(useSaveStore.getState().discardedReason).toBeNull();
    expect(useSaveStore.getState().puzzlesSolved).toEqual(['puzzle-door-1']);
  });

  it('persists reduceAberration and sensitivity settings (issue #34 round-trip)', () => {
    useSettingsStore.getState().setReduceAberration(true);
    useSettingsStore.getState().setCameraSensitivity(0.2);
    useSaveStore.getState().saveSettingsPortion();

    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(stored.settings.reduceAberration).toBe(true);
    expect(stored.settings.sensitivity).toBe(0.2);

    // Reset stores, then load: both settings come back.
    useSettingsStore.setState({ reduceAberration: false, cameraSensitivity: PLAYER_CAMERA_CONFIG.sensitivity });
    useSaveStore.getState().loadSave();
    expect(useSettingsStore.getState().reduceAberration).toBe(true);
    expect(useSettingsStore.getState().cameraSensitivity).toBe(0.2);
  });

  it('persists musicVolume and restores it (issue #181 round-trip)', () => {
    useSettingsStore.getState().setMusicVolume(0.6);
    useSaveStore.getState().saveSettingsPortion();

    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(stored.settings.musicVolume).toBe(0.6);

    // Reset stores, then load: the persisted choice comes back — a saved
    // music preference is never overwritten by the default.
    useSettingsStore.setState({ musicVolume: 0 });
    useSaveStore.getState().loadSave();
    expect(useSettingsStore.getState().musicVolume).toBe(0.6);
  });

  it('loads a legacy save without musicVolume to the default (0, music off — issue #181)', () => {
    // Legacy v1 save without the optional field (fixture has no musicVolume).
    storage.set(SAVE_STORAGE_KEY, serializeSave(validSave));
    useSettingsStore.getState().setMusicVolume(0.8);

    useSaveStore.getState().loadSave();

    expect(useSaveStore.getState().discardedReason).toBeNull();
    expect(useSettingsStore.getState().musicVolume).toBe(0);
  });

  it('discards a save with an out-of-range musicVolume as corrupt (issue #181)', () => {
    const corrupt: SaveData = {
      ...validSave,
      settings: { ...validSave.settings, musicVolume: 1.5 },
    };
    storage.set(SAVE_STORAGE_KEY, serializeSave(corrupt));

    useSaveStore.getState().loadSave();

    expect(useSaveStore.getState().discardedReason).toBe('corrupt');
    expect(useSettingsStore.getState().musicVolume).toBe(0);
  });

  it('loads a legacy save without the new fields using safe defaults (issue #34)', () => {
    const legacy: SaveData = {
      ...validSave,
      settings: {
        quality: 'high',
        subs: true,
        colorblind: false,
        volumes: { master: 0.5, ambient: 0.5, mechanic: 0.5, ui: 0.5 },
      },
    };
    storage.set(SAVE_STORAGE_KEY, serializeSave(legacy));
    useSettingsStore.getState().setReduceAberration(true);
    useSettingsStore.getState().setCameraSensitivity(0.25);

    useSaveStore.getState().loadSave();

    expect(useSaveStore.getState().discardedReason).toBeNull();
    // Defaults: aberration reduction off, sensitivity back to config value.
    expect(useSettingsStore.getState().reduceAberration).toBe(false);
    expect(useSettingsStore.getState().cameraSensitivity).toBe(PLAYER_CAMERA_CONFIG.sensitivity);
  });

  it('persists subtitleSize and restores it (issue #20 part 4 round-trip)', () => {
    useSettingsStore.getState().setSubtitleSize('large');
    useSaveStore.getState().saveSettingsPortion();

    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(stored.settings.subtitleSize).toBe('large');

    // Reset stores, then load: the size comes back.
    useSettingsStore.setState({ subtitleSize: 'normal' });
    useSaveStore.getState().loadSave();
    expect(useSettingsStore.getState().subtitleSize).toBe('large');
  });

  it('loads a legacy save without subtitleSize and falls back from an unknown id (issue #20 part 4)', () => {
    // Legacy v1 save without the optional field.
    const legacy: SaveData = {
      ...validSave,
      settings: {
        quality: 'high',
        subs: true,
        colorblind: false,
        volumes: { master: 0.5, ambient: 0.5, mechanic: 0.5, ui: 0.5 },
      },
    };
    storage.set(SAVE_STORAGE_KEY, serializeSave(legacy));
    useSettingsStore.getState().setSubtitleSize('small');

    useSaveStore.getState().loadSave();

    expect(useSaveStore.getState().discardedReason).toBeNull();
    expect(useSettingsStore.getState().subtitleSize).toBe('normal');

    // A tampered save with an unknown size id falls back too (the validator
    // only checks `typeof === 'string'`).
    const corrupt: SaveData = {
      ...validSave,
      settings: { ...validSave.settings, subtitleSize: 'huge' },
    };
    storage.set(SAVE_STORAGE_KEY, serializeSave(corrupt));
    useSettingsStore.getState().setSubtitleSize('large');

    useSaveStore.getState().loadSave();

    expect(useSaveStore.getState().discardedReason).toBeNull();
    expect(useSettingsStore.getState().subtitleSize).toBe('normal');
  });

  it('falls back to the default quality on an unknown quality id (corrupt save guard)', () => {
    // The validator only checks `typeof === 'string'`; an unknown id must not
    // reach QUALITY_CONFIG lookups (undefined preset = black screen at boot).
    const corrupt: SaveData = {
      ...validSave,
      settings: { ...validSave.settings, quality: 'alta' },
    };
    storage.set(SAVE_STORAGE_KEY, serializeSave(corrupt));

    useSaveStore.getState().loadSave();

    expect(useSaveStore.getState().discardedReason).toBeNull();
    expect(useSettingsStore.getState().quality).toBe(DEFAULT_QUALITY);
  });
});

describe('saveStore discard paths', () => {
  it('discards corrupt JSON and starts clean with the notice flag', () => {
    storage.set(SAVE_STORAGE_KEY, '{not json');
    const spy = vi.fn();
    gameEvents.on('save:discarded', ({ reason }) => spy(reason));

    useSaveStore.getState().loadSave();

    expect(useSaveStore.getState().discardedReason).toBe('corrupt');
    expect(useSaveStore.getState().lastCheckpoint).toBeNull();
    expect(useToolStore.getState().slots[0]).toEqual({ kind: 'empty' });
    spy('corrupt');
    useSaveStore.getState().clearDiscarded();
    expect(useSaveStore.getState().discardedReason).toBeNull();
  });

  it('discards a wrong schemaVersion with the notice flag', () => {
    const old = { ...validSave, schemaVersion: 0 };
    storage.set(SAVE_STORAGE_KEY, serializeSave(old));

    useSaveStore.getState().loadSave();

    expect(useSaveStore.getState().discardedReason).toBe('version-mismatch');
    // Stores untouched (start clean).
    expect(useSaveStore.getState().lastCheckpoint).toBeNull();
  });
});

describe('saveStore settings-only persistence', () => {
  it('persists settings without touching the checkpoint content', () => {
    storage.set(SAVE_STORAGE_KEY, serializeSave(validSave));

    useSettingsStore.getState().setAudioVolume('master', 0.1);
    useSaveStore.getState().saveSettingsPortion();

    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(stored.settings.volumes.master).toBe(0.1);
    // Checkpoint untouched.
    expect(stored.levelId).toBe('level-01');
    expect(stored.checkpointId).toBe('station-alpha');
    expect(stored.slots[0]).toEqual({ hz: 18.5, phase: -1, band: 'baja' });
    expect(stored.puzzlesSolved).toEqual(['puzzle-door-1']);
  });

  it('writes a minimal settings-carrying save when no checkpoint exists', () => {
    useSettingsStore.getState().setQuality('low');
    useSaveStore.getState().saveSettingsPortion();

    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(stored.settings.quality).toBe('low');
    expect(stored.checkpointId).toBeNull();
  });
});

describe('saveStore atomic write safety', () => {
  it('keeps the previous save intact when serialization fails', () => {
    storage.set(SAVE_STORAGE_KEY, serializeSave(validSave));

    // Force the setItem write itself to fail after a successful stringify.
    localStorageMock.setItem.mockImplementationOnce(() => {
      throw new Error('QuotaExceededError');
    });
    useSaveStore.getState().requestCheckpoint('level-02', 'station-beta');

    // Old save still readable, stores still consistent.
    const parsed = parseSave(storage.get(SAVE_STORAGE_KEY)!);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.data.levelId).toBe('level-01');
    // The in-memory checkpoint ref still advanced (retry on next request).
    expect(useSaveStore.getState().lastCheckpoint?.levelId).toBe('level-02');
  });

  it('survives an unavailable storage on load and hasSave', () => {
    localStorageMock.getItem.mockImplementationOnce(() => {
      throw new Error('SecurityError');
    });
    expect(useSaveStore.getState().hasSave()).toBe(false);
    expect(() => useSaveStore.getState().loadSave()).not.toThrow();
  });
});

// Issue #76: the `?ending=` dev shortcut boots with no save; without a
// seeded checkpoint, the ending's story-beat latch persists a save with
// `levelId: ''` and a reload without dev shortcuts boots N1 instead of the
// arena. The boot fix seeds a level-entry checkpoint guarded on
// `lastCheckpoint === null` (non-null exactly when `loadSave` restored a
// VALID save — a corrupt/discarded save stays in localStorage, so a
// `hasSave()` guard would skip the seed) — these tests cover the exact
// guard + seed sequence and its round-trip (persisted snapshot + boot level
// resolution).
describe('saveStore dev-ending checkpoint seed (issue #76)', () => {
  /** The exact guard + seed from `main.tsx`, for boot-sequence parity. */
  function bootEndingSeed(): void {
    if (useSaveStore.getState().lastCheckpoint === null) {
      useSaveStore.getState().requestCheckpoint('level-08', null);
    }
  }

  it('seeds a level-entry checkpoint when no save exists and round-trips to the arena level', () => {
    // No save in storage: the boot guard fires.
    expect(useSaveStore.getState().hasSave()).toBe(false);

    // Exact boot sequence from main.tsx: seed, then the ending's story-beat
    // latch persists on top of it.
    bootEndingSeed();
    useSaveStore.getState().markStoryBeatFired('ending-test-beat');

    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(stored.levelId).toBe('level-08');
    expect(stored.checkpointId).toBeNull();
    expect(stored.storyBeatsFired).toContain('ending-test-beat');

    // Reload round-trip: loadSave + bootFromSave resolve the arena, not N1.
    useSaveStore.setState({ lastCheckpoint: null });
    useSaveStore.getState().loadSave();
    expect(useSaveStore.getState().lastCheckpoint).toEqual({
      levelId: 'level-08',
      checkpointId: null,
    });
    useCampaignStore.setState({ levelId: 'level-01' });
    useCampaignStore.getState().bootFromSave();
    expect(useCampaignStore.getState().levelId).toBe('level-08');
  });

  it('guard preserves a valid existing save from the seed', () => {
    storage.set(SAVE_STORAGE_KEY, serializeSave(validSave));
    // Boot parity: loadSave runs BEFORE the dev-ending guard in main.tsx.
    useSaveStore.getState().loadSave();
    bootEndingSeed();
    const parsed = parseSave(storage.get(SAVE_STORAGE_KEY)!);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.data.levelId).toBe('level-01');
    expect(useSaveStore.getState().lastCheckpoint).toEqual({
      levelId: 'level-01',
      checkpointId: 'station-alpha',
    });
  });

  it('guard seeds even when a corrupt save lingers in storage (discarded payload)', () => {
    // Corrupt payload: loadSave discards it (start clean) but does NOT
    // remove it from localStorage — `hasSave()` would stay true and a
    // naive guard would skip the seed, resurrecting the `levelId: ''` save
    // on the next story-beat write.
    storage.set(SAVE_STORAGE_KEY, '{not-json');
    useSaveStore.getState().loadSave();
    expect(useSaveStore.getState().lastCheckpoint).toBeNull();
    bootEndingSeed();
    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(stored.levelId).toBe('level-08');
  });
});

describe('save pure restoreSlots', () => {
  it('clamps slotsUnlocked to the configured slot count', () => {
    const slots = restoreSlots({ slots: [null, null, null, null], slotsUnlocked: 99 }, FREQUENCY_CONFIG.slots.count);
    expect(slots).toHaveLength(FREQUENCY_CONFIG.slots.count);
    expect(slots.every((slot) => slot.kind === 'empty')).toBe(true);
  });
});

// --- Reveal-layer toggles + reduce flicker persistence (RF-022/RF-106, #124)

describe('saveStore reveal toggles + reduce flicker (issue #124)', () => {
  it('round-trips the reveal-layer toggles and reduce flicker', () => {
    useSettingsStore.getState().setRevealLayer('pipes', false);
    useSettingsStore.getState().toggleReduceFlicker();
    useSaveStore.getState().requestCheckpoint('level-01', 'station-alpha');

    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(stored.settings.revealLayers).toEqual({
      cables: true,
      pipes: false,
      'vision-cone': true,
      'light-volume': true,
    });
    expect(stored.settings.reduceFlicker).toBe(true);

    // Reset, then load: toggles come back.
    useSettingsStore.getState().setRevealLayers({
      cables: true, pipes: true, 'vision-cone': true, 'light-volume': true,
    });
    useSettingsStore.getState().setReduceFlicker(false);
    useSaveStore.getState().loadSave();
    expect(useSettingsStore.getState().revealLayers.pipes).toBe(false);
    expect(useSettingsStore.getState().reduceFlicker).toBe(true);
  });

  it('legacy v1 saves without the new fields load with safe defaults', () => {
    storage.set(SAVE_STORAGE_KEY, serializeSave(validSave)); // fixture lacks the fields
    useSaveStore.getState().loadSave();
    expect(useSettingsStore.getState().revealLayers).toEqual({
      cables: true, pipes: true, 'vision-cone': true, 'light-volume': true,
    });
    expect(useSettingsStore.getState().reduceFlicker).toBe(false);
  });

  it('discards a save whose revealLayers carry non-boolean entries (corrupt guard)', () => {
    const corrupt = {
      ...validSave,
      settings: { ...validSave.settings, revealLayers: { cables: 'yes' } as unknown as SaveData['settings']['revealLayers'] },
    };
    storage.set(SAVE_STORAGE_KEY, serializeSave(corrupt));
    useSaveStore.getState().loadSave();
    expect(useSaveStore.getState().discardedReason).toBe('corrupt');
  });

  it('ignores unknown layer ids in a saved revealLayers map', () => {
    const saved = {
      ...validSave,
      settings: { ...validSave.settings, revealLayers: { cables: false, bogus: false } },
    };
    storage.set(SAVE_STORAGE_KEY, serializeSave(saved));
    useSaveStore.getState().loadSave();
    const layers = useSettingsStore.getState().revealLayers;
    expect(layers.cables).toBe(false);
    expect(layers.pipes).toBe(true); // absent key → enabled default
  });
});
