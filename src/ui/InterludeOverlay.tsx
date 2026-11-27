import { t } from '@/core/i18n';
import { useInterludeStore } from '@/core/store';
import './ui.css';

/**
 * Slot-upgrade interlude HUD (RF-088 / SPEC 10 §3, issue #41 part 5): a
 * minimal slot-grant strip over the scripted `confiteria` camera drift —
 * the drift itself now frames the REAL `landmark.molino-aereo` backdrop
 * (issue #131: the landmark replaced the former catalog-text card, per the
 * acceptance criteria; the slot list and skip hint stay as UI).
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
