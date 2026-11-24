import { useEffect, useState } from 'react';
import { LEVELS, getLevelConfig } from '@/core/config';
import { gameEvents } from '@/core/events';
import { t } from '@/core/i18n';
import { useBalanceStore } from '@/core/store';

/**
 * End-of-demo panel (E07e part 3, issue #40; gated by the valve flow in
 * E08 part 4, issue #9): listens for `level:completed` on the bus (the
 * scene never imports UI) and shows the panel ONLY when no next level
 * exists in the manifest — the campaign v0 end.
 *
 * E08: the level-end Balance Valve REPLACES this panel as the immediate
 * end-of-level screen (RF-104). When a next level exists, `CampaignScene`
 * advances instead. For the last level, the panel now waits until the
 * valve decision for that level is RECORDED in `balanceStore` (the demo
 * ends on the confirmed balance, not on the ride). A save restored past
 * the decision skips the wait (slot already filled) — the overlay still
 * does not re-open on reload unless `level:completed` fires again
 * (one-shot per session).
 */
export function LevelCompletedOverlay() {
  const [levelId, setLevelId] = useState<string | null>(null);
  const decisions = useBalanceStore((state) => state.decisions);

  useEffect(() => {
    return gameEvents.on('level:completed', ({ levelId: id, nextLevelId }) => {
      if (nextLevelId === null) setLevelId(id);
    });
  }, []);

  if (!levelId) return null;

  // The valve gates the panel: wait for THIS level's decision slot.
  const decisionIndex = LEVELS.findIndex((entry) => entry.id === levelId);
  if (decisionIndex >= 0 && decisions[decisionIndex] === undefined) return null;

  return (
    <div className="level-complete" role="status">
      <div className="level-complete__panel">
        <h2 className="level-complete__title">{t('balance.recorded')}</h2>
        <p className="level-complete__detail">{t('campaign.demoEnd.detail')}</p>
        <p className="level-complete__level">
          {t('campaign.demoEnd.level', { level: getLevelConfig(levelId).name })}
        </p>
      </div>
    </div>
  );
}
