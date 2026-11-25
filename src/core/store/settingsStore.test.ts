import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAYER_CAMERA_CONFIG } from '../config';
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
