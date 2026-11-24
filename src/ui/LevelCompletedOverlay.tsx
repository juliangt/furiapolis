import { useEffect, useState } from 'react';
import { getLevelConfig } from '@/core/config';
import { gameEvents } from '@/core/events';
import { t } from '@/core/i18n';

/**
 * End-of-demo panel (E07e part 3, issue #40): listens for `level:completed`
 * on the bus (the scene never imports UI) and shows the panel ONLY when no
 * next level exists in the manifest — the campaign v0 end. When a next
 * level exists, `CampaignScene` advances instead and this overlay stays
 * hidden (E08/E19 deliver the real valve/balance screen). Text from the
 * i18n catalog (`campaign.demoEnd.*`, RF-109); the completed level's name
 * is interpolated.
 */
export function LevelCompletedOverlay() {
  const [levelId, setLevelId] = useState<string | null>(null);

  useEffect(() => {
    return gameEvents.on('level:completed', ({ levelId: id, nextLevelId }) => {
      if (nextLevelId === null) setLevelId(id);
    });
  }, []);

  if (!levelId) return null;

  return (
    <div className="level-complete" role="status">
      <div className="level-complete__panel">
        <h2 className="level-complete__title">{t('campaign.demoEnd.title')}</h2>
        <p className="level-complete__detail">{t('campaign.demoEnd.detail')}</p>
        <p className="level-complete__level">
          {t('campaign.demoEnd.level', { level: getLevelConfig(levelId).name })}
        </p>
      </div>
    </div>
  );
}
