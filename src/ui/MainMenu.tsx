import { useEffect, useMemo, useState } from 'react';
import { GAME_CONFIG } from '@/core/config';
import { t } from '@/core/i18n';
import {
  selectCanContinue,
  useGameStore,
  useMenuStore,
  useSaveStore,
} from '@/core/store';
import { formatUiTokens, moveVerticalFocus, type UiIntent } from './focus/uiFocus';
import { useUiGamepadIntents } from './focus/useUiGamepadIntents';
import { useLastInputDevice } from './useLastInputDevice';
import { DecoFrame } from './DecoFrame';
import { SettingsScreen } from './SettingsScreen';
import { SunburstDivider } from './SunburstDivider';
import './ui.css';

/**
 * Main menu (E19 part 3, issue #20 / RF-100 family, SPEC 11 §3): the app
 * boots at `gameStore.phase === 'menu'` with the scripted `menu` camera
 * drifting over the city behind this plate (CameraRig owns the mode swap —
 * this component never imports `scene/`).
 *
 * Options: Continuar (only with a VALID saved run — a corrupt or
 * version-mismatched payload was discarded clean at boot and shows the
 * notice instead), Nueva partida (full save wipe via `menuStore`),
 * Ajustes (the phase-agnostic `SettingsScreen` overlay) and Salir (`window.close()` best effort in browser).
 *
 * Full gamepad + keyboard focus navigation (issue #20 part 7): D-pad/left
 * stick ↑↓ move the roving option index, A/Enter activates, Start acts as
 * confirm. All strings come from the i18n catalog (`menu.*`, RF-109).
 */
export function MainMenu() {
  const discardedReason = useSaveStore((state) => state.discardedReason);
  const clearDiscarded = useSaveStore((state) => state.clearDiscarded);
  const lastCheckpoint = useSaveStore((state) => state.lastCheckpoint);
  const canContinue = selectCanContinue({ discardedReason, lastCheckpoint });
  const startContinue = useMenuStore((state) => state.startContinue);
  const startNewGame = useMenuStore((state) => state.startNewGame);
  const phase = useGameStore((state) => state.phase);

  // Pointer release: the boot cinematic may leave the pointer locked; the
  // menu options need real clicks (keyboard still drives everything).
  useEffect(() => {
    try {
      document.exitPointerLock();
    } catch {
      // Lock API unavailable: keyboard nav still works.
    }
  }, []);

  const options = useMemo(() => {
    const list: Array<{ id: 'continue' | 'new' | 'settings' | 'quit'; label: string }> = [];
    if (canContinue) list.push({ id: 'continue', label: t('menu.continue') });
    list.push({ id: 'new', label: t('menu.newGame') });
    list.push({ id: 'settings', label: t('menu.settings') });
    list.push({ id: 'quit', label: t('menu.quit') });
    return list;
  }, [canContinue]);

  const [index, setIndex] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const safeIndex = Math.min(index, options.length - 1);
  const device = useLastInputDevice();

  const activate = (id: (typeof options)[number]['id']) => {
    if (discardedReason) clearDiscarded();
    switch (id) {
      case 'continue':
        startContinue();
        break;
      case 'new':
        startNewGame();
        break;
      case 'settings':
        setShowSettings(true);
        break;
      case 'quit':
        // Best effort only: browsers usually refuse programmatic close of a
        // tab they did not open — the option stays as a social convention.
        try {
          window.close();
        } catch {
          // Ignored: nothing else to do in a browser context.
        }
        break;
    }
  };

  // Focus intents (keyboard + gamepad share this handler; issue #20 part 7):
  // up/down move the roving index, A/Enter activates, Start activates too.
  const handleIntent = (intent: UiIntent) => {
    if (showSettings) return; // The settings screen owns its navigation.
    switch (intent) {
      case 'up':
      case 'down':
        setIndex((i) => moveVerticalFocus(i, options.length, intent));
        break;
      case 'activate':
      case 'start':
        activate(options[safeIndex]?.id ?? 'new');
        break;
      default:
        break;
    }
  };

  useUiGamepadIntents({ onIntent: handleIntent }, phase === 'menu' && !showSettings);

  // Keyboard driver (parity with the gamepad intents).
  useEffect(() => {
    if (showSettings) return;
    const onKeyDown = (event: KeyboardEvent) => {
      switch (event.code) {
        case 'ArrowUp':
        case 'KeyW':
          event.preventDefault();
          handleIntent('up');
          break;
        case 'ArrowDown':
        case 'KeyS':
          event.preventDefault();
          handleIntent('down');
          break;
        case 'Enter':
        case 'NumpadEnter':
        case 'Space':
          event.preventDefault();
          handleIntent('activate');
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- options/safeIndex are stable per render; driver re-arms on changes
  }, [options, safeIndex, showSettings, discardedReason, clearDiscarded]);

  // App-level gate: this component only mounts while the menu phase holds;
  // the check guards stray StrictMode double-render edges.
  if (phase !== 'menu') return null;

  return (
    <div className="main-menu" role="dialog" aria-modal="true" aria-label={GAME_CONFIG.title}>
      <div className="main-menu__panel">
        <DecoFrame variant="gold">
          <div className="main-menu__inner">
            <p className="main-menu__kicker">{t('menu.kicker')}</p>
            <h1 className="main-menu__title">{GAME_CONFIG.title}</h1>
            <p className="main-menu__tagline">{GAME_CONFIG.tagline}</p>
            <SunburstDivider />

            {discardedReason && (
              <p className="main-menu__notice" role="alert">
                {discardedReason === 'version-mismatch'
                  ? t('menu.notice.versionMismatch')
                  : t('menu.notice.corrupt')}
              </p>
            )}

            <ul className="main-menu__options">
              {options.map((option, i) => (
                <li key={option.id}>
                  <button
                    type="button"
                    className={`main-menu__option${i === safeIndex ? ' main-menu__option--active' : ''}`}
                    onMouseEnter={() => setIndex(i)}
                    onClick={() => activate(option.id)}
                  >
                    <span className="main-menu__option-mark" aria-hidden="true">
                      {i === safeIndex ? '◆' : '◇'}
                    </span>
                    {option.label}
                  </button>
                </li>
              ))}
            </ul>

            <p className="main-menu__hint">{formatUiTokens(t('menu.hint.nav'), device)}</p>
          </div>
        </DecoFrame>
      </div>

      {showSettings && <SettingsScreen onClose={() => setShowSettings(false)} />}
    </div>
  );
}
