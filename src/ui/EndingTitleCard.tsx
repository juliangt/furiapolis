import { t } from '@/core/i18n';
import { ENDING_SCENES_CONFIG } from '@/core/config';
import { useEndingStore } from '@/core/store';
import './ui.css';

/**
 * Ending title card (RF-043 / SPEC 10 §4, E17 part 4, issue #18): the
 * catalog-text card shown over the ending scene's scripted camera during
 * the scene's title window. UI reads the ending store ONLY (reactive — no
 * bus subscription, no per-frame work); the scene conductor flips the
 * window via `setTitleVisible` timers.
 */
export function EndingTitleCard() {
  const sceneId = useEndingStore((s) => s.sceneId);
  const visible = useEndingStore((s) => s.titleVisible);
  if (sceneId === null || !visible) return null;

  const config = ENDING_SCENES_CONFIG[sceneId];
  return (
    <div className="ending-card" role="status">
      <div className="ending-card__panel">
        <span className="ending-card__kicker">{t('ending.kicker')}</span>
        <h2 className="ending-card__title">{t(config.titleKey)}</h2>
        <p className="ending-card__subtitle">{t(config.subtitleKey)}</p>
      </div>
    </div>
  );
}
