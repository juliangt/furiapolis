import { create } from 'zustand';
import { BALANCE_CONFIG, type BalanceSide, type EndingSceneId } from '../config';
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
  /** The playing scene wants the title card visible (E17 part 4 window). */
  titleVisible: boolean;
  /** The scene finished its cinematic — Part 5's start seam (SPEC 10 §4). */
  sceneFinished: boolean;

  /**
   * Resolve the run's decision sequence and start the ending flow:
   * selects the RF-043 scene and emits `ending:started {sceneId}`. Called
   * by the EndingDirector at `boss:defeated` (Armonía Cero).
   */
  beginEnding: () => void;
  /** Title-card window control (set by the scene conductor's timers). */
  setTitleVisible: (visible: boolean) => void;
  /**
   * Fire the Part-5 seam ONCE: latches `sceneFinished` and emits
   * `ending:scene-finished {sceneId}`. Idempotent (re-entry safe).
   */
  markSceneFinished: () => void;
  /** Clear the selection (new game / save cleared). */
  reset: () => void;
}

export const useEndingStore = create<EndingState>()((set, get) => ({
  sceneId: null,
  titleVisible: false,
  sceneFinished: false,

  beginEnding: () => {
    if (get().sceneId !== null) return; // Latched: the ending plays once.
    const decisions = useBalanceStore.getState().decisions;
    const sceneId = resolveEndingSceneId(decisions);
    if (sceneId === null) {
      // Issue #112: a suppressed ending must NEVER be silent — a real run
      // cannot reach Armonía Cero with fewer than the 8 GDD §5.4 decisions
      // (the N8 arena gate blocks the fight until decision 8), so reaching
      // this branch means a caller/state bug. DEV gets an explicit error.
      if (import.meta.env.DEV) {
        console.error(
          `[ending] boss defeated with ${decisions.length}/${BALANCE_CONFIG.totalDecisions} balance decisions — ending NOT started (expected the N8 arena gate to record decision ${BALANCE_CONFIG.totalDecisions} before the fight).`,
        );
      }
      return;
    }
    set({ sceneId, titleVisible: false, sceneFinished: false });
    gameEvents.emit('ending:started', { sceneId });
  },

  setTitleVisible: (visible) => set({ titleVisible: visible }),

  markSceneFinished: () => {
    const { sceneId, sceneFinished } = get();
    if (sceneId === null || sceneFinished) return; // Idempotent.
    set({ sceneFinished: true });
    gameEvents.emit('ending:scene-finished', { sceneId });
  },

  reset: () => set({ sceneId: null, titleVisible: false, sceneFinished: false }),
}));

/** Selector: selected ending scene id (atomic). */
export const selectEndingSceneId = (state: EndingState): EndingSceneId | null => state.sceneId;

/**
 * DEV-only shortcut (`?level=level-08&ending=mediador`, E17 part 4, following
 * the `?bossPhase=` pattern): force the ending selection without playing the
 * campaign — emits the same `ending:started` event the real flow uses, so
 * the director + scene pipeline is exercised end to end. E17 part 5: also
 * seeds a deterministic 8-decision sequence that RESOLVES to the requested
 * scene, so the summary screen shows the 8 rows a real run would have (an
 * empty Balanza would legitimately render nothing). No-op in production.
 */
const DEV_ENDING_SEEDS: Record<EndingSceneId, BalanceSide[]> = {
  // 4/4 split → Mediador (SPEC 05 §4.3).
  'ending-mediador': ['cristal', 'hierro', 'cristal', 'hierro', 'cristal', 'hierro', 'cristal', 'hierro'],
  // 5 cristal → Torre de Cristal.
  'ending-torre-cristal': ['cristal', 'cristal', 'cristal', 'cristal', 'cristal', 'hierro', 'hierro', 'hierro'],
  // 5 hierro → Subsuelo de Hierro.
  'ending-subsuelo-hierro': ['hierro', 'hierro', 'hierro', 'hierro', 'hierro', 'cristal', 'cristal', 'cristal'],
};

export function devForceEnding(sceneId: EndingSceneId): void {
  if (!import.meta.env.DEV) return;
  const decisions = useBalanceStore.getState().decisions;
  // Seed unless the CURRENT decisions already resolve to the requested
  // scene. Length alone is not enough (issue #18 QA): a leftover 8-decision
  // run from a previous dev session (restored from the save) resolves to a
  // DIFFERENT ending — forcing only the sceneId would make the summary
  // screen disagree with the selected ending.
  if (
    decisions.length < BALANCE_CONFIG.totalDecisions ||
    resolveEndingSceneId(decisions) !== sceneId
  ) {
    useBalanceStore.getState().restore(DEV_ENDING_SEEDS[sceneId]);
  }
  useEndingStore.setState({ sceneId, titleVisible: false, sceneFinished: false });
  gameEvents.emit('ending:started', { sceneId });
}
