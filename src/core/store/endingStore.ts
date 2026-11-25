import { create } from 'zustand';
import type { EndingSceneId } from '../config';
import { gameEvents } from '../events';
import { resolveEndingSceneId } from '../systems/endings';
import { useBalanceStore } from './balanceStore';

/**
 * Ending store (RF-043 / SPEC 05 §4.3, E17 part 3, issue #18).
 *
 * Holds the ending-flow selection state. ALL rules live in the pure layer:
 * the scene id is derived deterministically from the balance decision
 * sequence (`core/systems/endings.ts` over `balance.ts`), never stored —
 * so a save whose decisions survived (SPEC 02 §4 `balance: string[]`,
 * persisted by `saveStore` on every balance confirm / checkpoint) always
 * re-resolves to the same ending. `beginEnding` is idempotent: re-entry,
 * retry or a re-fired `boss:defeated` cannot re-trigger the flow.
 */
export interface EndingState {
  /** Selected scene id once the ending flow started; `null` until then. */
  sceneId: EndingSceneId | null;

  /**
   * Resolve the run's decision sequence and start the ending flow:
   * selects the RF-043 scene and emits `ending:started {sceneId}`. Called
   * by the EndingDirector at `boss:defeated` (Armonía Cero).
   */
  beginEnding: () => void;
  /** Clear the selection (new game / save cleared). */
  reset: () => void;
}

export const useEndingStore = create<EndingState>()((set, get) => ({
  sceneId: null,

  beginEnding: () => {
    if (get().sceneId !== null) return; // Latched: the ending plays once.
    const sceneId = resolveEndingSceneId(useBalanceStore.getState().decisions);
    if (sceneId === null) return; // Fewer than 8 decisions — caller bug; do not start.
    set({ sceneId });
    gameEvents.emit('ending:started', { sceneId });
  },

  reset: () => set({ sceneId: null }),
}));

/** Selector: selected ending scene id (atomic). */
export const selectEndingSceneId = (state: EndingState): EndingSceneId | null => state.sceneId;
