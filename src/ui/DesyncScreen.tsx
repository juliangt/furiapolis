import { useEffect, useState } from 'react';
import { gameEvents } from '@/core/events';
import { t } from '@/core/i18n';
import { useHarmonyStore } from '@/core/store';
import './ui.css';

/**
 * Desynchronization screen (RF-108, SPEC 11 §3, issue #20 part 5).
 * Presentation ONLY: full-screen plate shown while the `harmonyStore`
 * desync latch (`desynced`) is set — the death/respawn flow itself is
 * unchanged (`HarmonyDeathSystem` → `player:died` → respawn state machine
 * → `checkpointStore.applyForRespawn(true)` → `harmonyStore.restore()`,
 * which clears the latch). Fast fade in via CSS animation on mount; when
 * the latch clears (respawn) the plate plays a short fade-out before
 * unmounting (one timed state flip per death — never per frame, AGENTS.md
 * rule 1). The whole window is `HARMONY_CONFIG.deathEffectS` (1.2 s)
 * < 2 s, keeping the flow continuous with no buttons (RF-108).
 *
 * Strings live in the i18n catalog (`desync.*`, RF-109).
 */

/** Fade-out grace in ms — must stay well inside the < 2 s window. */
const DESYNC_FADE_OUT_MS = 240;

export function DesyncScreen() {
  const desynced = useHarmonyStore((state) => state.desynced);
  // Show is EDGE-triggered by the bus (`harmony:desynced`, fired ONCE per
  // death by the store); hide is timed after the latch clears.
  const [shown, setShown] = useState(false);

  useEffect(
    () => gameEvents.on('harmony:desynced', () => setShown(true)),
    [],
  );

  useEffect(() => {
    if (desynced || !shown) return;
    const timer = window.setTimeout(() => setShown(false), DESYNC_FADE_OUT_MS);
    return () => window.clearTimeout(timer);
  }, [desynced, shown]);

  if (!shown) return null;

  return (
    <div className={`desync-screen${desynced ? '' : ' desync-screen--leaving'}`} role="alert">
      <div className="desync-screen__plate">
        <span className="desync-screen__title">{t('desync.title')}</span>
        <span className="desync-screen__line">{t('desync.subtitle')}</span>
      </div>
    </div>
  );
}
