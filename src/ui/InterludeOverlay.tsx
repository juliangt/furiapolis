import { t } from '@/core/i18n';
import { useInterludeStore } from '@/core/store';
import './ui.css';

/**
 * Slot-upgrade interlude card (RF-088 / SPEC 10 §3, issue #41 part 5): the
 * Confitería del Molino Aéreo as a catalog-text CARD over the scripted
 * camera drift — `landmark.molino-aereo` has no asset yet (SPEC 09), so the
 * plan's "card" option stands in until the landmark lands.
 *
 * UI reads the conductor store ONLY (reactive `active` flag — no per-frame
 * work, no bus subscription needed: `interludeStore` already translated the
 * bus into state). The Clara line itself plays through the regular
 * Subtitles layer (bus-driven), and the interact skip closes both.
 */
export function InterludeOverlay() {
  const active = useInterludeStore((state) => state.active);
  if (active === null) return null;

  return (
    <div className="interlude" role="status">
      <div className="interlude__panel">
        <span className="interlude__kicker">{t('interlude.card.kicker')}</span>
        <h2 className="interlude__title">{t('interlude.card.title')}</h2>
        <p className="interlude__detail">{t('interlude.card.detail')}</p>
        <ul className="interlude__slots">
          {active.grantedSlots.map((slot) => (
            <li key={slot} className="interlude__slot">
              {t('interlude.card.slotGranted', { slot })}
            </li>
          ))}
        </ul>
        <span className="interlude__hint">{t('story.subtitles.skipHint')}</span>
      </div>
    </div>
  );
}
