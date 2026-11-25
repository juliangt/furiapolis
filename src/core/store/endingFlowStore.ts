import { create } from 'zustand';
import { LEVELS } from '../config';
import { createSlots } from '../systems/frequency';
import { gameEvents } from '../events';
import { useCampaignStore } from './campaignStore';
import { useGameStore } from './gameStore';
import { useHarmonyStore } from './harmonyStore';
import { useSaveStore } from './saveStore';
import { useToolStore } from './toolStore';

/**
 * Post-ending flow conductor (E17 part 5, issue #18 / SPEC 10 §4 + SPEC 05
 * §4.3): summary of La Balanza → credits → "Nueva partida / Continuar".
 *
 * Trigger: the Part-4 seam — bus `ending:scene-finished {sceneId}` (fired
 * ONCE by `endingStore.markSceneFinished`) moves the flow to the summary.
 * The stage machine here is UI-facing state; the overlay
 * (`ui/EndingFlowOverlay.tsx`) reads it reactively, nothing per-frame.
 *
 * Save semantics (SPEC 05 §4.3 + §3 — the normative rule is only the truth
 * table; decisions are checkpoint content, RF-044 "never revert"):
 * - CONTINUE (post-game state): the save stays EXACTLY as it is — the 8
 *   decisions (and everything else) survive; the flow just closes and the
 *   ending tableau remains on screen. A reload boots from the save as
 *   usual (the ending selection is derived, not stored, so nothing replays
 *   unless the boss is defeated again).
 * - NEW GAME: `saveStore.clearSave()` — decisions, checkpoint, ending latch
 *   and story latches are wiped — plus a clean restart of the run-scoped
 *   stores (slots to the 1-slot baseline, Stability restored) and the
 *   campaign rewound to level 1 through the loading phase. NG+ is OUT of
 *   scope (E17 plan).
 */
export type EndingFlowStage = 'idle' | 'summary' | 'credits' | 'postCredits';

export interface EndingFlowState {
  /** Current screen of the post-ending flow (`idle` = not started/closed). */
  stage: EndingFlowStage;

  /** Advance summary → credits (continue button / Enter). */
  showCredits: () => void;
  /** Advance credits → postCredits ("Nueva partida / Continuar"). */
  showPostCredits: () => void;
  /**
   * CONTINUE: close the flow keeping the save untouched (post-game state —
   * the 8 decisions survive, SPEC 05 §4.3).
   */
  continuePostGame: () => void;
  /**
   * NEW GAME: clear the save, reset run-scoped stores and boot level 1
   * through the loading screen.
   */
  startNewGame: () => void;
  /** Back to `idle` without touching anything else (tests / reset paths). */
  reset: () => void;
}

export const useEndingFlowStore = create<EndingFlowState>()((set) => ({
  stage: 'idle',

  showCredits: () =>
    set((state) => (state.stage === 'summary' ? { stage: 'credits' } : state)),

  showPostCredits: () =>
    set((state) => (state.stage === 'credits' ? { stage: 'postCredits' } : state)),

  continuePostGame: () =>
    set((state) => (state.stage === 'postCredits' ? { stage: 'idle' } : state)),

  startNewGame: () => {
    // Full save wipe: balance decisions (SPEC 05 §4.3 new-run rule), ending
    // latch, puzzle/story latches and the checkpoint reference.
    useSaveStore.getState().clearSave();
    // Run-scoped stores the save snapshot does not cover: slots back to the
    // campaign baseline (1 unlocked, slot 0 active) and Stability restored.
    useToolStore.setState({ slots: createSlots(1), activeSlotIndex: 0 });
    useHarmonyStore.getState().restore();
    // Rewind the campaign to level 1 through the loading screen (the App
    // re-keys LoadingScreen per levelId, covering the transition).
    useCampaignStore.setState({ levelId: LEVELS[0].id });
    useGameStore.getState().setPhase('loading');
    set({ stage: 'idle' });
  },

  reset: () => set({ stage: 'idle' }),
}));

let flowAttached = false;

/**
 * Wire the Part-4 seam: bus `ending:scene-finished` → summary stage.
 * Idempotent (safe under StrictMode double-mounts); call once from the app
 * entry next to `attachSavePersistence`.
 */
export function attachEndingFlow(): void {
  if (flowAttached) return;
  flowAttached = true;
  gameEvents.on('ending:scene-finished', () => {
    useEndingFlowStore.setState({ stage: 'summary' });
  });
}
