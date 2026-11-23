import { create } from 'zustand';
import { AUDIO_CONFIG, type AudioBusId } from '@/core/config/audio.config';
import { CAMERA_CONFIG, type CameraModeId } from '@/core/config/camera.config';
import { DEFAULT_QUALITY, QUALITY_CONFIG, type QualityLevel } from '@/core/config/quality.config';
import { gameEvents } from '@/core/events';

export interface SettingsState {
  quality: QualityLevel;
  cameraModeId: CameraModeId;
  /** Per-bus audio volumes, 0..1 (SPEC 12 §1 / RF-113). */
  audioVolumes: Record<AudioBusId | 'master', number>;
  /**
   * Colorblind band patterns (SPEC 04 §6). Persisted independently by the
   * E05 save system (`saveStore`); the UI toggle lands in E19.
   */
  colorblindMode: boolean;
  /**
   * Accessibility (SPEC 05 §1.2): halve the harmony chromatic aberration
   * (0/0.15/0.4/0.75 px) while keeping legibility unchanged. Persisted
   * independently by the E05 save system; the UI toggle lands in E19.
   */
  reduceAberration: boolean;
  /** Accessibility subtitles (SPEC 02 §4 `settings.subs`). Default on. */
  subtitles: boolean;
  setQuality: (quality: QualityLevel) => void;
  cycleQuality: () => void;
  setCameraModeId: (modeId: CameraModeId) => void;
  cycleCameraModeId: () => void;
  setAudioVolume: (bus: AudioBusId | 'master', volume: number) => void;
  setColorblindMode: (enabled: boolean) => void;
  toggleColorblindMode: () => void;
  setReduceAberration: (enabled: boolean) => void;
  toggleReduceAberration: () => void;
  setSubtitles: (enabled: boolean) => void;
  toggleSubtitles: () => void;
}

const QUALITY_ORDER = Object.keys(QUALITY_CONFIG) as QualityLevel[];
const CAMERA_MODE_ORDER = Object.keys(CAMERA_CONFIG.modes) as CameraModeId[];

/**
 * Preferencias de presentación (calidad, cámara). Cada cambio emite al bus
 * para que sistemas desacoplados (analíticas, guardado, audio) reaccionen.
 */
export const useSettingsStore = create<SettingsState>()((set, get) => ({
  quality: DEFAULT_QUALITY,
  cameraModeId: CAMERA_CONFIG.defaultModeId,
  audioVolumes: { ...AUDIO_CONFIG.defaultVolumes },
  colorblindMode: false,
  reduceAberration: false,
  subtitles: true,

  setQuality: (quality) => {
    const previous = get().quality;
    if (previous === quality) return;
    set({ quality });
    gameEvents.emit('settings:quality-changed', { previous, next: quality });
  },

  cycleQuality: () => {
    const index = QUALITY_ORDER.indexOf(get().quality);
    get().setQuality(QUALITY_ORDER[(index + 1) % QUALITY_ORDER.length]);
  },

  setCameraModeId: (modeId) => {
    const previous = get().cameraModeId;
    if (previous === modeId) return;
    set({ cameraModeId: modeId });
    gameEvents.emit('camera:mode-changed', { previous, next: modeId });
  },

  cycleCameraModeId: () => {
    const index = CAMERA_MODE_ORDER.indexOf(get().cameraModeId);
    get().setCameraModeId(CAMERA_MODE_ORDER[(index + 1) % CAMERA_MODE_ORDER.length]);
  },

  setAudioVolume: (bus, volume) => {
    const { min, max } = AUDIO_CONFIG.volumeClamp;
    const clamped = Math.min(max, Math.max(min, volume));
    const previous = get().audioVolumes[bus];
    if (previous === clamped) return;
    set({ audioVolumes: { ...get().audioVolumes, [bus]: clamped } });
    // Master volume has no dedicated bus event; `core/audio` subscribes to the
    // store directly. Per-bus changes also emit for decoupled consumers.
    if (bus !== 'master') {
      gameEvents.emit('settings:volume-changed', { bus, previous, next: clamped });
    }
  },

  setColorblindMode: (enabled) => {
    const previous = get().colorblindMode;
    if (previous === enabled) return;
    set({ colorblindMode: enabled });
    gameEvents.emit('settings:colorblind-changed', { previous, next: enabled });
  },

  toggleColorblindMode: () => {
    get().setColorblindMode(!get().colorblindMode);
  },

  setReduceAberration: (enabled) => {
    const previous = get().reduceAberration;
    if (previous === enabled) return;
    set({ reduceAberration: enabled });
    gameEvents.emit('settings:reduce-aberration-changed', { previous, next: enabled });
  },

  toggleReduceAberration: () => {
    get().setReduceAberration(!get().reduceAberration);
  },

  setSubtitles: (enabled) => {
    const previous = get().subtitles;
    if (previous === enabled) return;
    set({ subtitles: enabled });
    gameEvents.emit('settings:subtitles-changed', { previous, next: enabled });
  },

  toggleSubtitles: () => {
    get().setSubtitles(!get().subtitles);
  },
}));
