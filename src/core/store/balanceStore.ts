import { create } from 'zustand';
import type { BalanceEffectParamId, BalanceEnding, BalanceSide } from '../config';
import { BALANCE_CONFIG, LEVELS } from '../config';
import { gameEvents } from '../events';
import {
  balanceEffectsForLevel,
  balanceTally,
  computeBalanceEnding,
  recordBalanceDecision,
} from '../systems/balance';

/**
 * La Balanza store (SPEC 05 §4, issue #6 part 6).
 *
 * The store owns the decision registry; ALL rules live in the pure
 * `core/systems/balance.ts`. Decisions are IRREVERSIBLE (RF-044): there is
 * no undo, and death does NOT revert them — the next checkpoint contains
 * them (SPEC 05 §3 writes on balance confirm).
 */
export interface BalanceState {
  /** Confirmed decisions in order (slot n−1 = decision `balance[n]`). */
  decisions: BalanceSide[];

  /**
   * Record one decision at the level-end valve. Irreversible (RF-044).
   * Emits `balance:decision-confirmed`, then `balance:effects-applied` for
   * the affected level and `checkpoint:requested` (SPEC 05 §3 write
   * policy) — the checkpoint targets the NEXT level's entry station
   * (SPEC 05 §4.1; `levelId` param is the level whose valve was used).
   */
  confirmDecision: (side: BalanceSide, levelId: string) => void;
  /** Ending for the final screen; `null` before the 8 decisions are in. */
  getEnding: () => BalanceEnding | null;
  /**
   * Effect set for the level about to start (1-based). Neutral when no
   * prior decision shapes it.
   */
  effectsFor: (nextLevelIndex: number) => Record<BalanceEffectParamId, number>;
  /** Apply a validated save's balance (load path). Replaces the registry. */
  restore: (decisions: BalanceSide[]) => void;
  /** Reset to the empty campaign registry (new game / save cleared). */
  reset: () => void;
}

export const useBalanceStore = create<BalanceState>()((set, get) => ({
  decisions: [],

  confirmDecision: (side, levelId) => {
    const previous = get().decisions;
    // Irreversible and bounded: extra confirms past 8 are rejected (RF-044).
    if (previous.length >= BALANCE_CONFIG.totalDecisions) return;
    const decisions = recordBalanceDecision(previous, side);
    set({ decisions });

    const index = decisions.length; // 1-based n of `balance[n]`.
    const tally = balanceTally(decisions);
    gameEvents.emit('balance:decision-confirmed', {
      index,
      side,
      cristal: tally.cristal,
      hierro: tally.hierro,
    });

    // Decision n shapes level n+1 (SPEC 05 §4.2).
    const nextLevelIndex = index + 1;
    const effects = balanceEffectsForLevel(decisions, nextLevelIndex);
    gameEvents.emit('balance:effects-applied', {
      levelIndex: nextLevelIndex,
      levelId,
      effects: { ...effects },
    });

    // SPEC 05 §3 + §4.1: confirming the balance persists the checkpoint. The
    // respawn point is the ENTRY of the NEXT level (decision n shapes level
    // n+1): `decisions.length` is the 1-based n, so `LEVELS[n]` (0-based) is
    // the level about to start. While only level-01 exists, there is no next
    // level to enter (level-02 lands in E08, issue #9) — fall back to the
    // CURRENT level's first entry station so the persisted `checkpointId` is
    // never `null` (a null id would make `loadSave` skip restoring the
    // slots/Stability on the next boot).
    const targetLevel = LEVELS[decisions.length] ?? LEVELS.find((l) => l.id === levelId);
    gameEvents.emit('checkpoint:requested', {
      stationId: targetLevel?.stationIds[0] ?? null,
      levelId: targetLevel?.id ?? levelId,
    });
  },

  getEnding: () => computeBalanceEnding(get().decisions),

  effectsFor: (nextLevelIndex) => balanceEffectsForLevel(get().decisions, nextLevelIndex),

  restore: (decisions) => set({ decisions: [...decisions] }),

  reset: () => set({ decisions: [] }),
}));

/** Selector: confirmed decisions array (atomic). */
export const selectBalanceDecisions = (state: BalanceState): BalanceSide[] => state.decisions;

/** Selector: derived tally ("2 Cristal · 1 Hierro", SPEC 05 §5). */
export const selectBalanceTally = (state: BalanceState): { cristal: number; hierro: number } =>
  balanceTally(state.decisions);
