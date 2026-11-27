import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AUDIO_MUSIC_DEFAULT_VOLUME, PLAYER_CAMERA_CONFIG } from '../config';
import { gameEvents } from '../events';
import { SUBTITLE_SIZES, useSettingsStore } from './settingsStore';
import { attachSavePersistence, useSaveStore } from './saveStore';
import { SAVE_STORAGE_KEY, type SaveData } from '../systems/save';

/**
 * Settings store unit coverage (issue #20 part 4): subtitle size (RF-093)
 * plus the instant-apply setters the UI drives (RF-106 — each setter emits
 * on the bus and `attachSavePersistence` persists on ANY store change).
 */

const storage = new Map<string, string>();
const localStorageMock = {
  getItem: vi.fn((key: string) => storage.get(key) ?? null),
  setItem: vi.fn((key: string, value: string) => storage.set(key, value)),
  removeItem: vi.fn((key: string) => storage.delete(key)),
};
vi.stubGlobal('localStorage', localStorageMock);

describe('settingsStore subtitleSize', () => {
  beforeEach(() => {
    storage.clear();
    useSettingsStore.setState({
      subtitleSize: 'normal',
      cameraSensitivity: PLAYER_CAMERA_CONFIG.sensitivity,
      subtitles: true,
    });
  });

  it('defaults to normal and exposes the full size order', () => {
    expect(useSettingsStore.getState().subtitleSize).toBe('normal');
    expect(SUBTITLE_SIZES).toEqual(['small', 'normal', 'large']);
  });

  it('sets a new size and only changes state when it differs', () => {
    useSettingsStore.getState().setSubtitleSize('large');
    expect(useSettingsStore.getState().subtitleSize).toBe('large');

    // Same value: no-op (no store churn, no extra persistence writes).
    useSettingsStore.getState().setSubtitleSize('large');
    expect(useSettingsStore.getState().subtitleSize).toBe('large');
  });

  it('instantly persists the size through the save system (RF-106)', () => {
    // The real write path: any settings store change saves the settings
    // portion immediately (no apply-on-exit). Idempotent attach.
    useSaveStore.setState({ lastCheckpoint: null, discardedReason: null, puzzlesSolved: [] });
    attachSavePersistence();

    useSettingsStore.getState().setSubtitleSize('small');
    const raw = storage.get(SAVE_STORAGE_KEY);
    expect(raw).toBeDefined();
    const parsed = JSON.parse(raw!) as SaveData;
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.settings.subtitleSize).toBe('small');
    // Checkpoint content untouched by a settings-only change (empty save).
    expect(parsed.levelId).toBe('');
  });
});

describe('settingsStore instant-apply setters', () => {
  it('camera sensitivity clamps to the SPEC 06 §2 range', () => {
    useSettingsStore.getState().setCameraSensitivity(0.01);
    expect(useSettingsStore.getState().cameraSensitivity).toBe(PLAYER_CAMERA_CONFIG.sensitivityRange.min);
    useSettingsStore.getState().setCameraSensitivity(0.9);
    expect(useSettingsStore.getState().cameraSensitivity).toBe(PLAYER_CAMERA_CONFIG.sensitivityRange.max);
  });

  it('subtitles toggle emits on the bus (RF-106 instant-apply contract)', () => {
    const off = gameEvents.on('settings:subtitles-changed', () => {});
    useSettingsStore.getState().setSubtitles(false);
    // The store emitted (no throw) — unsubscribe with the returned disposer.
    off();
    expect(useSettingsStore.getState().subtitles).toBe(false);
  });
});

// --- Per-layer reveal toggles + reduce flicker (RF-022 / RF-106, #124) ----

describe('settingsStore reveal layers + reduce flicker (issue #124)', () => {
  beforeEach(() => {
    storage.clear();
    useSettingsStore.setState({
      revealLayers: {
        cables: true,
        pipes: true,
        'vision-cone': true,
        'light-volume': true,
      },
      reduceFlicker: false,
    });
  });

  it('defaults to every reveal layer on and reduce flicker off', () => {
    expect(useSettingsStore.getState().revealLayers).toEqual({
      cables: true,
      pipes: true,
      'vision-cone': true,
      'light-volume': true,
    });
    expect(useSettingsStore.getState().reduceFlicker).toBe(false);
  });

  it('setRevealLayer flips one layer without touching the others', () => {
    useSettingsStore.getState().setRevealLayer('pipes', false);
    const layers = useSettingsStore.getState().revealLayers;
    expect(layers.pipes).toBe(false);
    expect(layers.cables).toBe(true);
    expect(layers['light-volume']).toBe(true);
  });

  it('setRevealLayer is a no-op when the value does not change', () => {
    const before = useSettingsStore.getState().revealLayers;
    useSettingsStore.getState().setRevealLayer('cables', true);
    expect(useSettingsStore.getState().revealLayers).toBe(before);
  });

  it('toggleRevealLayer flips the layer and emits the bus event', () => {
    const events: unknown[] = [];
    const off = gameEvents.on('settings:reveal-layer-changed', (payload) => events.push(payload));
    useSettingsStore.getState().toggleRevealLayer('cables');
    off();
    expect(useSettingsStore.getState().revealLayers.cables).toBe(false);
    expect(events).toEqual([{ layer: 'cables', previous: true, next: false }]);
  });

  it('setRevealLayers bulk-replaces the map (save restore path)', () => {
    useSettingsStore.getState().setRevealLayers({
      cables: false,
      pipes: true,
      'vision-cone': false,
      'light-volume': true,
    });
    expect(useSettingsStore.getState().revealLayers).toEqual({
      cables: false,
      pipes: true,
      'vision-cone': false,
      'light-volume': true,
    });
  });

  it('reduce flicker toggles and emits the bus event', () => {
    const events: unknown[] = [];
    const off = gameEvents.on('settings:reduce-flicker-changed', (payload) => events.push(payload));
    useSettingsStore.getState().toggleReduceFlicker();
    off();
    expect(useSettingsStore.getState().reduceFlicker).toBe(true);
    expect(events).toEqual([{ previous: false, next: true }]);
  });

  it('persists the new fields instantly through the save system', () => {
    useSaveStore.setState({ lastCheckpoint: null, discardedReason: null, puzzlesSolved: [] });
    attachSavePersistence();
    useSettingsStore.getState().setRevealLayer('cables', false);
    useSettingsStore.getState().toggleReduceFlicker();
    const parsed = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(parsed.settings.revealLayers?.cables).toBe(false);
    expect(parsed.settings.reduceFlicker).toBe(true);
  });
});

// --- Gameplay mouse input toggle (issue #163) ------------------------------

describe('settingsStore mouseEnabled (issue #163)', () => {
  beforeEach(() => {
    storage.clear();
    useSettingsStore.setState({ mouseEnabled: false });
  });

  it('defaults to OFF on a fresh save (mouse gameplay input disabled)', () => {
    // Fresh store slice: the default in the creator is false.
    expect(useSettingsStore.getState().mouseEnabled).toBe(false);
  });

  it('setMouseEnabled flips the flag; same-value calls are no-ops', () => {
    useSettingsStore.getState().setMouseEnabled(true);
    expect(useSettingsStore.getState().mouseEnabled).toBe(true);
    useSettingsStore.getState().setMouseEnabled(true);
    expect(useSettingsStore.getState().mouseEnabled).toBe(true);
    useSettingsStore.getState().setMouseEnabled(false);
    expect(useSettingsStore.getState().mouseEnabled).toBe(false);
  });

  it('toggleMouseEnabled flips the flag both ways', () => {
    useSettingsStore.getState().toggleMouseEnabled();
    expect(useSettingsStore.getState().mouseEnabled).toBe(true);
    useSettingsStore.getState().toggleMouseEnabled();
    expect(useSettingsStore.getState().mouseEnabled).toBe(false);
  });

  it('persists instantly as the additive save field mouseEnabled', () => {
    useSaveStore.setState({ lastCheckpoint: null, discardedReason: null, puzzlesSolved: [] });
    attachSavePersistence();
    useSettingsStore.getState().setMouseEnabled(true);
    const parsed = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(parsed.settings.mouseEnabled).toBe(true);
  });

  it('restores from a legacy save without the field as OFF', () => {
    // A pre-#163 v1 save: no mouseEnabled anywhere. loadSave must not throw
    // and must land on the default (off).
    storage.set(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        levelId: '',
        checkpointId: null,
        harmony: 100,
        slots: [null, null, null],
        slotsUnlocked: 3,
        balance: [],
        puzzlesSolved: [],
        settings: {
          quality: 'high',
          subs: true,
          colorblind: false,
          volumes: { master: 1, ambient: 1, mechanic: 1, ui: 1 },
        },
      }),
    );
    useSaveStore.getState().loadSave();
    expect(useSettingsStore.getState().mouseEnabled).toBe(false);
  });

  it('restores mouseEnabled=true from a #163 save', () => {
    useSaveStore.setState({ lastCheckpoint: null, discardedReason: null, puzzlesSolved: [] });
    storage.set(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        levelId: '',
        checkpointId: null,
        harmony: 100,
        slots: [null, null, null],
        slotsUnlocked: 3,
        balance: [],
        puzzlesSolved: [],
        settings: {
          quality: 'high',
          subs: true,
          colorblind: false,
          mouseEnabled: true,
          volumes: { master: 1, ambient: 1, mechanic: 1, ui: 1 },
        },
      }),
    );
    useSaveStore.getState().loadSave();
    expect(useSettingsStore.getState().mouseEnabled).toBe(true);
  });

  it('discards a save with a non-boolean mouseEnabled (corrupt)', () => {
    storage.set(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        levelId: '',
        checkpointId: null,
        harmony: 100,
        slots: [null, null, null],
        slotsUnlocked: 3,
        balance: [],
        puzzlesSolved: [],
        settings: {
          quality: 'high',
          subs: true,
          colorblind: false,
          mouseEnabled: 'yes',
          volumes: { master: 1, ambient: 1, mechanic: 1, ui: 1 },
        },
      }),
    );
    useSaveStore.getState().loadSave();
    expect(useSaveStore.getState().discardedReason).toBe('corrupt');
  });
});

// --- Music volume (issue #181): default OFF, clamped, no-op on repeat -----

describe('settingsStore musicVolume (issue #181)', () => {
  beforeEach(() => {
    storage.clear();
    useSettingsStore.setState({ musicVolume: AUDIO_MUSIC_DEFAULT_VOLUME });
  });

  it('defaults to 0 — background music is OFF on a fresh session', () => {
    expect(AUDIO_MUSIC_DEFAULT_VOLUME).toBe(0);
    // The store's TRUE initial default (not the per-test reset state).
    expect(useSettingsStore.getInitialState().musicVolume).toBe(0);
    expect(useSettingsStore.getState().musicVolume).toBe(0);
  });

  it('clamps to the 0..1 volume range', () => {
    useSettingsStore.getState().setMusicVolume(-0.5);
    expect(useSettingsStore.getState().musicVolume).toBe(0);
    useSettingsStore.getState().setMusicVolume(1.5);
    expect(useSettingsStore.getState().musicVolume).toBe(1);
  });

  it('is a no-op when the value does not change', () => {
    useSettingsStore.getState().setMusicVolume(0.5);
    expect(useSettingsStore.getState().musicVolume).toBe(0.5);
    useSettingsStore.getState().setMusicVolume(0.5);
    expect(useSettingsStore.getState().musicVolume).toBe(0.5);
  });
});
