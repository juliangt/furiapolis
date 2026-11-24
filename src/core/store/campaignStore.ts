import { create } from 'zustand';
import { LEVELS, resolveBootLevelId } from '../config';
import { useGameStore } from './gameStore';
import { useSaveStore } from './saveStore';

/**
 * Campaign flow v0 (E07e part 3, issue #40 / SPEC 02 §2.5): which level the
 * Experience composes right now, and how the game moves between levels.
 *
 * - BOOT: `bootFromSave` is called from the app entry right after
 *   `saveStore.loadSave()` — the saved level boots when the E05 save carries
 *   a valid `levelId`, otherwise the first manifest level (new game). The
 *   rest of the save (slots, settings, puzzles) is already applied by
 *   `loadSave`; this store only owns the LEVEL selection.
 * - ADVANCE: `advanceTo` runs on `level:completed` when a next level exists
 *   in the manifest. It persists the save at the NEXT level's entry
 *   (`checkpointId: null` — the level spawn baseline; SPEC 05 §4.1: the
 *   valve checkpoint points at the next level's entry, never null) and
 *   rewinds the game phase to `loading` so the existing LoadingScreen flow
 *   covers the transition (App re-keys the screen per level; Part 4 replaces
 *   the preload scope, the flow itself stays).
 *
 * The scene consumes `levelId` reactively; the level remount (old level
 * unmounts, new level's `LevelSpawn` captures its baseline checkpoint) is
 * driven by that state change — no imperative scene teardown.
 */
interface CampaignStoreState {
  /** Manifest id of the level currently composed in the scene. */
  levelId: string;
  /** Resolve the boot level from the (already loaded) save. Idempotent. */
  bootFromSave: () => void;
  /** Advance to the next campaign level (persists the save at its entry). */
  advanceTo: (nextLevelId: string) => void;
}

/** Initial value: first manifest level (corrected by `bootFromSave`). */
const FIRST_LEVEL_ID = LEVELS[0].id;

export const useCampaignStore = create<CampaignStoreState>()((set) => ({
  levelId: FIRST_LEVEL_ID,

  bootFromSave: () => {
    const savedLevelId = useSaveStore.getState().lastCheckpoint?.levelId ?? null;
    set({ levelId: resolveBootLevelId(savedLevelId) });
  },

  advanceTo: (nextLevelId) => {
    // Guard: only manifest ids advance (event payload is data, not trust).
    if (!LEVELS.some((entry) => entry.id === nextLevelId)) return;
    set({ levelId: nextLevelId });
    // SPEC 05 §4.1: the checkpoint written on level advance points at the
    // NEXT level's entry (spawn baseline, `checkpointId: null` — never
    // null while a level exists). Re-loading the page boots there.
    useSaveStore.getState().requestCheckpoint(nextLevelId, null);
    // Back through the loading screen: the App re-keys LoadingScreen per
    // level, so it re-appears and `enterGame` resumes on input.
    useGameStore.getState().setPhase('loading');
  },
}));
