import { create } from 'zustand';
import { CAMERA_CONFIG, type CameraModeId } from '@/core/config/camera.config';
import { DEFAULT_QUALITY, QUALITY_CONFIG, type QualityLevel } from '@/core/config/quality.config';
import { gameEvents } from '@/core/events';

export interface SettingsState {
  quality: QualityLevel;
  cameraModeId: CameraModeId;
  setQuality: (quality: QualityLevel) => void;
  cycleQuality: () => void;
  setCameraModeId: (modeId: CameraModeId) => void;
  cycleCameraModeId: () => void;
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
}));
