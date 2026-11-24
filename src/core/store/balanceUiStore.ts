import { create } from 'zustand';
import type { BalanceSide } from '../config';
import { useBalanceStore } from './balanceStore';

/**
 * La Balanza OVERLAY state (E08 part 4, RF-104 / SPEC 11 §3): the 2-step
 * diegetic decision flow opened by the level-end `BalanceValve`.
 *
 * This is UI-flow state ONLY — the decision registry itself lives in
 * `balanceStore` (irreversible, RF-044) and persistence rides the
 * `checkpoint:requested` event that `confirmDecision` emits (SPEC 05 §3).
 * Steps: `choose` (lever pick) → `confirm` (consequence preview from the
 * E05 effect matrix + confirm) → `closed` (decision recorded). Esc/`back`
 * can undo the STEP choice but never a confirmed decision.
 */
export interface BalanceUiState {
  /** Level whose valve opened the screen; `null` while closed. */
  levelId: string | null;
  /** 0-based decision slot the opened valve records (`decisions[index]`). */
  decisionIndex: number | null;
  /** Current overlay step (`closed` = hidden). */
  step: 'closed' | 'choose' | 'confirm';
  /** Lever picked in the `choose` step (drives the confirm preview). */
  chosen: BalanceSide | null;

  /** Open the choose step for a valve. No-op if that slot is decided. */
  open: (levelId: string, decisionIndex: number) => void;
  /** Pick a lever (choose → confirm). */
  choose: (side: BalanceSide) => void;
  /** Step back to the lever choice (never undoes a CONFIRMED decision). */
  back: () => void;
  /** Confirm the chosen lever: records it via `balanceStore`, then closes. */
  confirm: () => void;
  /** Close without deciding (the valve stays usable while undecided). */
  cancel: () => void;
}

export const useBalanceUiStore = create<BalanceUiState>()((set, get) => ({
  levelId: null,
  decisionIndex: null,
  step: 'closed',
  chosen: null,

  open: (levelId, decisionIndex) => {
    // The decision is final for the run (RF-044): a decided slot never
    // reopens the flow.
    if (useBalanceStore.getState().decisions[decisionIndex] !== undefined) return;
    set({ levelId, decisionIndex, step: 'choose', chosen: null });
  },

  choose: (side) => {
    if (get().step !== 'choose') return;
    set({ chosen: side, step: 'confirm' });
  },

  back: () => {
    if (get().step !== 'confirm') return;
    set({ step: 'choose', chosen: null });
  },

  confirm: () => {
    const { levelId, chosen, step } = get();
    if (step !== 'confirm' || !chosen || !levelId) return;
    // `confirmDecision` emits `balance:decision-confirmed`,
    // `balance:effects-applied` and `checkpoint:requested` (the save write).
    useBalanceStore.getState().confirmDecision(chosen, levelId);
    set({ levelId: null, decisionIndex: null, step: 'closed', chosen: null });
  },

  cancel: () => {
    if (get().step === 'closed') return;
    set({ levelId: null, decisionIndex: null, step: 'closed', chosen: null });
  },
}));
