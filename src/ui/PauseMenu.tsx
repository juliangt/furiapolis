import { useEffect, useState } from 'react';
import { t } from '@/core/i18n';
import { useGameStore, useKeymapStore, usePauseMenuStore } from '@/core/store';
import { moveVerticalFocus, formatUiTokens, type UiIntent } from './focus/uiFocus';
import { useUiGamepadIntents } from './focus/useUiGamepadIntents';
import { useLastInputDevice } from './useLastInputDevice';
import { DecoFrame } from './DecoFrame';
import { SettingsScreen } from './SettingsScreen';
import { SunburstDivider } from './SunburstDivider';
import './ui.css';

/**
 * Pause menu (RF-105, SPEC 11 §3, issue #20 part 8): Déco plate shown while
 * `gameStore.phase === 'paused'` — the phase itself freezes the whole
 * simulation (RF-137 game clock: physics, systems, audio voices), so this
 * component is presentation-only and never imports `scene/`.
 *
 * Options: Reanudar (`pauseMenuStore.resume`), Ajustes (the phase-agnostic
 * `SettingsScreen`, mounted in place) and Volver al menú
 * (`pauseMenuStore.backToMenu` — flushes the run snapshot, then `phase:
 * 'menu'`). The HUD pause button and gamepad Start keep working: the pause
 * menu derives its visibility from the phase, it does not own it.
 *
 * Full focus navigation (issue #20 part 7): D-pad/left stick ↑↓ move the
 * roving option index, A/Enter activates, B/Esc resumes. The keymap overlay,
 * the embedded settings sub-screen and the modal decision screens own the
 * pad while up — the same guards HUD's Start handler applies. Hover syncs
 * the focus; keyboard parity via the keydown driver. Strings come from the
 * i18n catalog (`pause.*`, RF-109).
 */
export function PauseMenu() {
  const phase = useGameStore((state) => state.phase);
  const settingsOpen = usePauseMenuStore((state) => state.settingsOpen);
  const keymapOpen = useKeymapStore((state) => state.open);
  // Roving focus over [resume, settings, menu]; resume first (primary action).
  const [index, setIndex] = useState(0);
  const device = useLastInputDevice();

  const options = [
    { id: 'resume', label: t('pause.resume') },
    { id: 'settings', label: t('pause.settings') },
    { id: 'menu', label: t('pause.menu') },
  ] as const;

  const activate = (id: (typeof options)[number]['id']) => {
    const store = usePauseMenuStore.getState();
    switch (id) {
      case 'resume':
        store.resume();
        break;
      case 'settings':
        store.openSettings();
        break;
      case 'menu':
        store.backToMenu();
        break;
    }
  };

  const ownsPad = phase === 'paused' && !settingsOpen && !keymapOpen;

  // Gamepad intents: while the settings sub-screen is open it owns the pad
  // (same contract as the main menu); the keymap overlay does too. `start`
  // is deliberately NOT consumed here — HUD's Start handler already toggles
  // the phase with the modal guards, and both paths are idempotent.
  useUiGamepadIntents(
    {
      onIntent: (intent: UiIntent) => {
        switch (intent) {
          case 'up':
          case 'down':
            setIndex((i) => moveVerticalFocus(i, options.length, intent));
            break;
          case 'activate':
            activate(options[index]?.id ?? 'resume');
            break;
          case 'back':
            usePauseMenuStore.getState().resume();
            break;
          default:
            break;
        }
      },
    },
    ownsPad,
  );

  // Keyboard driver (parity with the gamepad intents).
  useEffect(() => {
    if (!ownsPad) return;
    const onKeyDown = (event: KeyboardEvent) => {
      switch (event.code) {
        case 'ArrowUp':
        case 'KeyW':
          event.preventDefault();
          setIndex((i) => moveVerticalFocus(i, options.length, 'up'));
          break;
        case 'ArrowDown':
        case 'KeyS':
          event.preventDefault();
          setIndex((i) => moveVerticalFocus(i, options.length, 'down'));
          break;
        case 'Enter':
        case 'NumpadEnter':
        case 'Space':
          event.preventDefault();
          activate(options[index]?.id ?? 'resume');
          break;
        case 'Escape':
          event.preventDefault();
          usePauseMenuStore.getState().resume();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- options are a stable literal; driver re-arms on focus/ownership changes
  }, [ownsPad, index]);

  // App-level gate: mounted whenever the game layer is up; visible only
  // while the paused phase holds.
  if (phase !== 'paused') return null;

  return (
    <div className="pause-menu" role="dialog" aria-modal="true" aria-label={t('pause.title')}>
      <div className="pause-menu__panel">
        <DecoFrame variant="gold">
          <div className="pause-menu__inner">
            <p className="pause-menu__kicker">{t('pause.kicker')}</p>
            <h2 className="pause-menu__title">{t('pause.title')}</h2>
            <SunburstDivider />

            <ul className="pause-menu__options">
              {options.map((option, i) => (
                <li key={option.id}>
                  <button
                    type="button"
                    className={`pause-menu__option${i === index ? ' pause-menu__option--active' : ''}`}
                    onMouseEnter={() => setIndex(i)}
                    onClick={() => activate(option.id)}
                  >
                    <span className="pause-menu__option-mark" aria-hidden="true">
                      {i === index ? '◆' : '◇'}
                    </span>
                    {option.label}
                  </button>
                </li>
              ))}
            </ul>

            <p className="pause-menu__hint">
              {formatUiTokens(t('pause.hint.nav'), device)}
            </p>
          </div>
        </DecoFrame>
      </div>

      {settingsOpen && <SettingsScreen onClose={() => usePauseMenuStore.getState().closeSettings()} />}
    </div>
  );
}
