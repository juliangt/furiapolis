import { CAMERA_CONFIG, GAME_CONFIG, QUALITY_CONFIG, type CameraModeId } from '@/core/config';
import {
  useDebugStore,
  useGameStore,
  useSettingsStore,
  useBalanceStore,
  useKeymapStore,
} from '@/core/store';
import { t } from '@/core/i18n';
import { Reticle } from './Reticle';
import { SlotHUD } from './SlotHUD';
import { InteractionPrompt } from './InteractionPrompt';
import { LevelCompletedOverlay } from './LevelCompletedOverlay';
import { BalanceOverlay } from './BalanceOverlay';
import { Subtitles } from './Subtitles';
import { InterludeOverlay } from './InterludeOverlay';
import { KeymapOverlay } from './KeymapOverlay';
import './ui.css';

/**
 * Balance tally marker (RF-042 / SPEC 05 §5): the running "2 Cristal · 1
 * Hierro" computation, always visible during gameplay. Reads the decision
 * registry — one store subscription, zero per-frame work.
 */
function BalanceMarker() {
  // Subscribe to the decisions ARRAY (stable reference between decisions —
  // a fresh-object selector here would loop useSyncExternalStore), derive
  // the tally outside the store.
  const decisions = useBalanceStore((state) => state.decisions);
  const cristal = decisions.filter((side) => side === 'cristal').length;
  const hierro = decisions.length - cristal;
  return (
    <div className="balance-marker" role="status">
      {t('balance.tally', { cristal, hierro })}
    </div>
  );
}

// Player-selectable modes only: scripted interlude modes (CAMERA_CONFIG
// .interludeModeIds) are owned by the narrative conductor, not the HUD.
const CAMERA_MODE_ORDER = (
  Object.keys(CAMERA_CONFIG.modes) as CameraModeId[]
).filter((modeId) => !CAMERA_CONFIG.interludeModeIds.includes(modeId));

/**
 * Capa HTML superpuesta al canvas. El contenedor es transparente a los
 * eventos (pointer-events: none); solo los controles capturan entrada.
 * Toda la interacción pasa por stores de zustand — la escena no importa UI.
 */
export function HUD() {
  const phase = useGameStore((state) => state.phase);
  const setPhase = useGameStore((state) => state.setPhase);
  const quality = useSettingsStore((state) => state.quality);
  const cycleQuality = useSettingsStore((state) => state.cycleQuality);
  const cameraModeId = useSettingsStore((state) => state.cameraModeId);
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  const togglePanel = useDebugStore((state) => state.togglePanel);
  const toggleKeymap = useKeymapStore((state) => state.toggle);

  return (
    <div className="hud">
      <header className="hud__brand">
        <h1 className="hud__title">{GAME_CONFIG.title}</h1>
        <span className="hud__version">v{GAME_CONFIG.version}</span>
      </header>

      {/* Frequency reticle (RF-101): visible only during gameplay. */}
      {phase === 'playing' && <Reticle />}
      {/* Diapasón slots (RF-011/018/019): gameplay only, same convention. */}
      {phase === 'playing' && <SlotHUD />}
      {/* Interaction prompt (RF-007/RF-102): gameplay only. */}
      {phase === 'playing' && <InteractionPrompt />}
      {/* Balance tally marker (RF-042): gameplay only. */}
      {phase === 'playing' && <BalanceMarker />}
      {/* Story subtitles (RF-093, issue #41 part 3): gameplay only. */}
      {phase === 'playing' && <Subtitles />}
      {/* Slot-upgrade interlude card (RF-088, issue #41 part 5): reads the
          conductor store; the Clara line itself rides the Subtitles layer. */}
      <InterludeOverlay />

      {/* Full controls keymap (issue #70): toggled with H or the footer
          button; usable while playing AND paused (SPEC 06 §3 / SPEC 11 §4). */}
      <KeymapOverlay />

      {/* Balance decision screen (RF-104, E08 part 4): opened by the
          level-end BalanceValve via `balanceUiStore`. */}
      <BalanceOverlay />

      {/* End-of-demo panel (E07e part 3; since E08 part 4 it shows only
          AFTER the valve decision is recorded — the valve flow replaces the
          provisional panel as the immediate end-of-level screen). */}
      <LevelCompletedOverlay />

      <button type="button" className="hud__button hud__debug-toggle" onClick={togglePanel}>
        {t('hud.debugToggle')}
      </button>

      <footer className="hud__controls">
        <div className="hud__cluster">
          <span className="hud__chip">{phase.toUpperCase()}</span>
          {(phase === 'playing' || phase === 'paused') && (
            <button
              type="button"
              className="hud__button"
              onClick={() => setPhase(phase === 'paused' ? 'playing' : 'paused')}
            >
              {phase === 'paused' ? t('hud.resume') : t('hud.pause')}
            </button>
          )}
          {(phase === 'playing' || phase === 'paused') && (
            <button type="button" className="hud__button" onClick={toggleKeymap}>
              {t('hud.controls')}
            </button>
          )}
          <button type="button" className="hud__button" onClick={cycleQuality}>
            {t('hud.quality', { label: QUALITY_CONFIG[quality].label })}
          </button>
        </div>

        <div className="hud__cluster">
          {CAMERA_MODE_ORDER.map((modeId) => (
            <button
              key={modeId}
              type="button"
              className={
                modeId === cameraModeId ? 'hud__button hud__button--active' : 'hud__button'
              }
              onClick={() => setCameraModeId(modeId)}
            >
              {CAMERA_CONFIG.modes[modeId].label}
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
}
