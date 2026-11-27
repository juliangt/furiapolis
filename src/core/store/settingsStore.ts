import { create } from 'zustand';
import { AUDIO_CONFIG, type AudioBusId } from '@/core/config/audio.config';
import { CAMERA_CONFIG, type CameraModeId } from '@/core/config/camera.config';
import { PLAYER_CAMERA_CONFIG } from '@/core/config/player.config';
import { DEFAULT_QUALITY, QUALITY_CONFIG, type QualityLevel } from '@/core/config/quality.config';
import {
  REVEAL_LAYER_SETTING_IDS,
  type RevealLayerSettingId,
} from '@/core/config/vision.config';
import { gameEvents } from '@/core/events';

/** Subtitle text size (RF-093: configurable size, issue #20 part 4). */
export type SubtitleSize = 'small' | 'normal' | 'large';

export const SUBTITLE_SIZES: readonly SubtitleSize[] = ['small', 'normal', 'large'];

/** Default per-layer reveal visibility: every layer on (SPEC 04 §4). */
export const DEFAULT_REVEAL_LAYERS: Record<RevealLayerSettingId, boolean> = {
  cables: true,
  pipes: true,
  'vision-cone': true,
  'light-volume': true,
};

/** Fresh copy of the default reveal-layer map (store/reset safety). */
export function buildDefaultRevealLayers(): Record<RevealLayerSettingId, boolean> {
  return { ...DEFAULT_REVEAL_LAYERS };
}

/** Type guard: is `id` one of the known toggleable reveal layers? */
export function isRevealLayerSettingId(id: string): id is RevealLayerSettingId {
  return (REVEAL_LAYER_SETTING_IDS as readonly string[]).includes(id);
}

export interface SettingsState {
  /** Subtitle text size (RF-093, SPEC 02 §4 `settings.subtitleSize`). */
  subtitleSize: SubtitleSize;
  quality: QualityLevel;
  cameraModeId: CameraModeId;
  /** Per-bus audio volumes, 0..1 (SPEC 12 §1 / RF-113). */
  audioVolumes: Record<AudioBusId | 'master', number>;
  /**
   * Music layer volume, 0..1 (issue #181): dedicated to the tango porteño
   * layer only — 0 means music OFF. Separate from the ambient bus so the
   * stratum ambience / heartbeat / emitters keep sounding. Default 0
   * (`AUDIO_CONFIG.musicVolumeDefault`): background music never plays
   * unless the player explicitly raises this slider.
   */
  musicVolume: number;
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
  /**
   * Camera mouse sensitivity in rad/px (issue #34, SPEC 06 §2 range
   * 0.05–0.25). Persisted by the E05 save system (`settings.sensitivity`);
   * consumed per-frame via `getState()` (no re-render per frame).
   */
  cameraSensitivity: number;
  /**
   * Per-reveal-layer visibility toggles (SPEC 04 §4 — RF-022, issue #124).
   * Every layer on by default; applied live by the scene vision layers.
   */
  revealLayers: Record<RevealLayerSettingId, boolean>;
  /**
   * Accessibility "reduce flicker" (SPEC 04 §4 — RF-106, issue #124): halve
   * the reflector spotlight intensity (purely visual; detection unaffected).
   */
  reduceFlicker: boolean;
  /**
   * Gameplay mouse input master switch (issue #163): mouse camera orbit,
   * absorb/inject clicks, wheel slot-cycling and pointer lock are disabled
   * unless explicitly enabled here. Default OFF — gamepad/keyboard players
   * never get mouse-driven camera drift; UI menus stay mouse-operable
   * regardless (they are plain DOM overlays outside this gate). Consumed
   * via `getState()` polls in `core/input` (no re-render per frame).
   */
  mouseEnabled: boolean;
  setRevealLayer: (layer: RevealLayerSettingId, enabled: boolean) => void;
  /** Bulk restore (save load): replaces the whole map in one set + event-free. */
  setRevealLayers: (layers: Record<RevealLayerSettingId, boolean>) => void;
  toggleRevealLayer: (layer: RevealLayerSettingId) => void;
  setReduceFlicker: (enabled: boolean) => void;
  toggleReduceFlicker: () => void;
  setQuality: (quality: QualityLevel) => void;
  cycleQuality: () => void;
  setCameraModeId: (modeId: CameraModeId) => void;
  cycleCameraModeId: () => void;
  setAudioVolume: (bus: AudioBusId | 'master', volume: number) => void;
  /** Music layer volume (issue #181): clamped 0..1; 0 stops the layer. */
  setMusicVolume: (volume: number) => void;
  setColorblindMode: (enabled: boolean) => void;
  toggleColorblindMode: () => void;
  setReduceAberration: (enabled: boolean) => void;
  toggleReduceAberration: () => void;
  setSubtitles: (enabled: boolean) => void;
  setSubtitleSize: (size: SubtitleSize) => void;
  toggleSubtitles: () => void;
  setCameraSensitivity: (sensitivity: number) => void;
  setMouseEnabled: (enabled: boolean) => void;
  toggleMouseEnabled: () => void;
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
  musicVolume: AUDIO_CONFIG.musicVolumeDefault,
  colorblindMode: false,
  reduceAberration: false,
  subtitles: true,
  subtitleSize: 'normal',
  cameraSensitivity: PLAYER_CAMERA_CONFIG.sensitivity,
  revealLayers: buildDefaultRevealLayers(),
  reduceFlicker: false,
  mouseEnabled: false,

  setRevealLayer: (layer, enabled) => {
    const previous = get().revealLayers[layer];
    if (previous === enabled) return;
    set({ revealLayers: { ...get().revealLayers, [layer]: enabled } });
    gameEvents.emit('settings:reveal-layer-changed', { layer, previous, next: enabled });
  },

  toggleRevealLayer: (layer) => {
    get().setRevealLayer(layer, !get().revealLayers[layer]);
  },

  setRevealLayers: (layers) => {
    // Bulk restore path: no per-layer bus events (one save-load apply, not a
    // settings-screen interaction); the save system subscribes to the store.
    set({ revealLayers: { ...layers } });
  },

  setReduceFlicker: (enabled) => {
    const previous = get().reduceFlicker;
    if (previous === enabled) return;
    set({ reduceFlicker: enabled });
    gameEvents.emit('settings:reduce-flicker-changed', { previous, next: enabled });
  },

  toggleReduceFlicker: () => {
    get().setReduceFlicker(!get().reduceFlicker);
  },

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

  setMusicVolume: (volume) => {
    const { min, max } = AUDIO_CONFIG.volumeClamp;
    const clamped = Math.min(max, Math.max(min, volume));
    const previous = get().musicVolume;
    if (previous === clamped) return;
    set({ musicVolume: clamped });
    // No bus event: the music scheduler follows the store via the audio
    // hooks subscription; the save system subscribes to the whole store.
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

  setSubtitleSize: (size) => {
    const previous = get().subtitleSize;
    if (previous === size) return;
    set({ subtitleSize: size });
    // No bus event needed: the subtitle layer reads the store directly and
    // the save system subscribes to the whole store (instant persistence).
  },

  setCameraSensitivity: (sensitivity) => {
    const { min, max } = PLAYER_CAMERA_CONFIG.sensitivityRange;
    const clamped = Math.min(max, Math.max(min, sensitivity));
    const previous = get().cameraSensitivity;
    if (previous === clamped) return;
    set({ cameraSensitivity: clamped });
    // No dedicated bus event yet: the camera reads the store per frame and
    // the save system subscribes to the whole store.
  },

  setMouseEnabled: (enabled) => {
    const previous = get().mouseEnabled;
    if (previous === enabled) return;
    set({ mouseEnabled: enabled });
    // No bus event: the input gate polls the store (`core/input` stays
    // store-free via injected source) and the save system subscribes to the
    // whole store. Disabling mid-pointer-lock exits the lock in the scene
    // wiring (CameraRig), which owns the DOM lock lifecycle.
  },

  toggleMouseEnabled: () => {
    get().setMouseEnabled(!get().mouseEnabled);
  },
}));
