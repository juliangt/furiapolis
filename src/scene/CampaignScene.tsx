import { useEffect } from 'react';
import { getNextLevelId } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useCampaignStore } from '@/core/store';
import { LEVEL_COMPONENTS, preloadLevelAssets } from './levels';

/**
 * Campaign scene (E07e part 3, issue #40): composes the CURRENT campaign
 * level from `campaignStore` (booted from the E05 save, or N1 on a new game
 * — see the store docstring) and owns the `level:completed` progression:
 *
 * - next level exists in the manifest → `campaignStore.advanceTo(next)`
 *   (save persisted at the next level's entry, phase rewound to `loading`
 *   so the LoadingScreen covers the transition);
 * - no next level (end of demo / campaign) → the UI layer shows the
 *   end-of-demo panel (`LevelCompletedOverlay`, mounted by the HUD; the
 *   scene never imports UI — bus only).
 *
 * `key={levelId}` remounts the whole level on advance: the old level's
 * systems and bodies unmount and the new level's `LevelSpawn` captures its
 * baseline respawn checkpoint on mount. Listeners are mount-scoped.
 */
export function CampaignScene() {
  const levelId = useCampaignStore((state) => state.levelId);

  useEffect(() => {
    return gameEvents.on('level:completed', ({ levelId: completedId }) => {
      const next = getNextLevelId(completedId);
      if (next) {
        // Per-level preloading (E07e part 4, RF-084): start the next level's
        // downloads BEFORE rewinding to `loading`, so the remounted loading
        // screen reports real progress for exactly those assets.
        preloadLevelAssets(next);
        useCampaignStore.getState().advanceTo(next);
      }
      // No next: end-of-demo — `LevelCompletedOverlay` reacts to the same
      // event; nothing to do here.
    });
  }, []);

  const Level = LEVEL_COMPONENTS[levelId] ?? LEVEL_COMPONENTS['level-01'];

  return <Level key={levelId} />;
}
