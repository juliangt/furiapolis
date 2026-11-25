import { create } from 'zustand';
import { useGameStore } from './gameStore';
import { useKeymapStore } from './keymapStore';
import { useSaveStore } from './saveStore';

/**
 * Pause-menu conductor (RF-105, SPEC 11 §3, issue #20 part 8): the store
 * behind `ui/PauseMenu.tsx` — the menu itself is presentation only and never
 * reaches past `core/` (dependency invariant), the same split as
 * `menuStore` / `keymapStore`.
 *
 * Visibility is DERIVED from `gameStore.phase === 'paused'` (no duplicated
 * open flag): the phase already freezes the whole simulation (RF-137 game
 * clock) and emits `game:phase-changed` on the bus for the scene layer.
 *
 * This store only owns the pause-menu UI flow state:
 * - `settingsOpen`: the embedded Ajustes sub-screen (`SettingsScreen`) owns
 *   the pad/keyboard while open — HUD's Start handler must not toggle the
 *   phase underneath it, so the guard lives here where both sides read it.
 * - `resume()`: back to `playing` (identical to the HUD button / Esc gesture).
 * - `backToMenu()`: coherent exit to the main menu — flush a save snapshot
 *   (current checkpoint + puzzle/story latches, SPEC 05) so Continue in the
 *   main menu reflects the run, close any open overlays, then `phase: 'menu'`
 *   (CameraRig swaps to the scripted menu camera; the scene is NOT remounted).
 */
export interface PauseMenuState {
  /** The embedded SettingsScreen is up (it owns pad + keyboard). */
  settingsOpen: boolean;
  /** Open the embedded settings sub-screen (only meaningful while paused). */
  openSettings: () => void;
  /** Close the embedded settings sub-screen. */
  closeSettings: () => void;
  /** Reanudar: `paused → playing` (no-op otherwise). */
  resume: () => void;
  /** Volver al menú: persist the run, close overlays, back to the menu. */
  backToMenu: () => void;
}

export const usePauseMenuStore = create<PauseMenuState>()((set) => ({
  settingsOpen: false,

  openSettings: () => {
    if (useGameStore.getState().phase !== 'paused') return;
    set({ settingsOpen: true });
  },

  closeSettings: () => set({ settingsOpen: false }),

  resume: () => {
    if (useGameStore.getState().phase !== 'paused') return;
    set({ settingsOpen: false });
    useGameStore.getState().setPhase('playing');
  },

  backToMenu: () => {
    if (useGameStore.getState().phase !== 'paused') return;
    // Save-state coherence: flush the current checkpoint + run latches so
    // the main menu's Continue offers the paused run (SPEC 05 §3).
    useSaveStore.getState().persistSnapshot();
    useKeymapStore.getState().close();
    set({ settingsOpen: false });
    useGameStore.getState().setPhase('menu');
  },
}));
