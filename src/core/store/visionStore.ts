import { create } from 'zustand';
import { gameEvents } from '../events';

export interface VisionState {
  /** Schematic vision mode on/off (SPEC 04 / issue #5). Default: off. */
  visionActive: boolean;
  /** Edge-triggered toggle (frame-driven from the input snapshot). */
  toggleVision: () => void;
  setVisionActive: (active: boolean) => void;
}

/**
 * Vision-mode store (SPEC 04). Data-only slice: scene systems read
 * `visionActive` to apply/restore the schematic treatment; every change
 * emits on the game event bus so decoupled consumers (audio, HUD, later
 * outline passes) react without importing each other.
 */
export const useVisionStore = create<VisionState>()((set, get) => ({
  visionActive: false,

  toggleVision: () => {
    get().setVisionActive(!get().visionActive);
  },

  setVisionActive: (active) => {
    const previous = get().visionActive;
    if (previous === active) return;
    set({ visionActive: active });
    gameEvents.emit('vision:toggled', { previous, next: active });
  },
}));
