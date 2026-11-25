import { create } from 'zustand';

/**
 * Keymap overlay visibility (issue #70 / SPEC 06 §3, SPEC 11 §4): the full
 * controls "ayuda-memoria" screen, toggled with `H` (or the pause-menu
 * button) and usable while `playing` AND `paused`.
 *
 * UI-flow state only — no scene data lives here; the overlay content is
 * derived from `core/config/input.config.ts` bindings + i18n catalog.
 */
export interface KeymapState {
  /** Overlay visible? */
  open: boolean;
  /** Toggle visibility (H key / pause-menu button). */
  toggle: () => void;
  /** Explicit close (e.g. when the phase leaves playing/paused). */
  close: () => void;
}

export const useKeymapStore = create<KeymapState>()((set) => ({
  open: false,
  toggle: () => set((state) => ({ open: !state.open })),
  close: () => set({ open: false }),
}));
