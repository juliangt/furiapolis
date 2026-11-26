import { create } from 'zustand';
import { LEVELS } from '../config';
import { readDevBootLevelId } from './devBootLevel';
import { createSlots } from '../systems/frequency';
import { useCampaignStore } from './campaignStore';
import { useGameStore } from './gameStore';
import { useHarmonyStore } from './harmonyStore';
import { useSaveStore } from './saveStore';
import { useToolStore } from './toolStore';

/**
 * Main-menu conductor (E19 part 3, issue #20 / SPEC 11 §3): the store
 * behind `ui/MainMenu.tsx` — the menu itself is presentation only and
 * never reaches past `core/` (dependency invariant).
 *
 * Boot contract: the app now BOOTS at `gameStore.phase === 'menu'` (the
 * save was already loaded and the boot level pre-composed by the app entry
 * before React mounts, exactly as before). From here:
 * - CONTINUE: the save is already applied to the stores (boot `loadSave`);
 *   entering the game just rewinds to the `loading` phase so the existing
 *   LoadingScreen flow covers the hand-over.
 * - NEW GAME: same clean restart as the post-credits flow
 *   (`endingFlowStore.startNewGame`): save wipe, run-scoped store reset,
 *   campaign rewound to level 1, then `loading`.
 *
 * Continue availability is derived from the save store, never duplicated:
 * a save exists only when a VALID checkpoint was restored at boot
 * (`lastCheckpoint.levelId` non-empty) and no corrupt/mismatched payload
 * was discarded (`discardedReason === null`).
 */
export interface MenuState {
  /** Enter the campaign from the saved checkpoint (loading phase). */
  startContinue: () => void;
  /** Wipe the save and boot a clean run at level 1 (loading phase). */
  startNewGame: () => void;
}

export const useMenuStore = create<MenuState>()(() => ({
  startContinue: () => {
    if (!selectCanContinue(useSaveStore.getState())) return;
    // Save content is already in the stores (boot `loadSave`): the loading
    // screen covers the hand-over into the composed level.
    useGameStore.getState().setPhase('loading');
  },

  startNewGame: () => {
    // Same clean restart as the post-credits flow (E17): save wipe
    // (balance, ending latch, puzzle/story latches, checkpoint reference)
    // plus run-scoped stores the snapshot does not cover.
    useSaveStore.getState().clearSave();
    useToolStore.setState({ slots: createSlots(1), activeSlotIndex: 0 });
    useHarmonyStore.getState().restore();
    // Dev `?level=` override (issue #21 integration): a dev boot already
    // aimed the campaign at a manifest level via the query string — honor it
    // instead of rewinding to level 1 and silently discarding the override.
    // Production (and dev without the param) rewinds to the first level.
    useCampaignStore.setState({ levelId: readDevBootLevelId() ?? LEVELS[0].id });
    useGameStore.getState().setPhase('loading');
  },
}));

/** Selector: true when the menu can offer Continue (valid saved run). */
export const selectCanContinue = (state: Pick<
  ReturnType<typeof useSaveStore.getState>,
  'lastCheckpoint' | 'discardedReason'
>): boolean =>
  state.discardedReason === null && (state.lastCheckpoint?.levelId.length ?? 0) > 0;
