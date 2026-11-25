import { useEffect, useMemo, useState } from 'react';
import { GAME_CONFIG } from '@/core/config';
import { t } from '@/core/i18n';
import { formatActionTokens } from '@/core/input/glyphs';
import {
  selectCanContinue,
  useGameStore,
  useMenuStore,
  useSaveStore,
} from '@/core/store';
import { DecoFrame } from './DecoFrame';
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
 * Ajustes (placeholder entry — the real screen lands in part 4; the nav
 * point is wired now) and Salir (`window.close()` best effort in browser).
 *
 * Keyboard/gamepad nav is deliberately basic (↑ ↓ + Enter, part 7 brings
 * the full focus system). All strings come from the i18n catalog
 * (`menu.*`, RF-109).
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
  const [showSettingsPlaceholder, setShowSettingsPlaceholder] = useState(false);
  const safeIndex = Math.min(index, options.length - 1);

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
        setShowSettingsPlaceholder(true);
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

  // Keyboard driver (basic nav — the full focus system lands in part 7).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (showSettingsPlaceholder) {
        if (event.code === 'Escape' || event.code === 'Enter') {
          event.preventDefault();
          setShowSettingsPlaceholder(false);
        }
        return;
      }
      switch (event.code) {
        case 'ArrowUp':
        case 'KeyW':
          event.preventDefault();
          setIndex((i) => (i <= 0 ? options.length - 1 : i - 1));
          break;
        case 'ArrowDown':
        case 'KeyS':
          event.preventDefault();
          setIndex((i) => (i + 1) % options.length);
          break;
        case 'Enter':
        case 'NumpadEnter':
        case 'Space':
          event.preventDefault();
          activate(options[Math.min(index, options.length - 1)].id);
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- options/index are stable per render; driver re-arms on changes
  }, [options, index, showSettingsPlaceholder, discardedReason, clearDiscarded]);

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

            <p className="main-menu__hint">{formatActionTokens(t('menu.hint.nav'))}</p>
          </div>
        </DecoFrame>
      </div>

      {showSettingsPlaceholder && (
        <div className="main-menu__settings" role="alertdialog" aria-modal="true">
          <DecoFrame>
            <div className="main-menu__settings-inner">
              <h2 className="main-menu__settings-title">{t('menu.settings')}</h2>
              <p className="main-menu__settings-text">{t('menu.settings.placeholder')}</p>
              <p className="main-menu__hint">{t('menu.back')} · Esc</p>
            </div>
          </DecoFrame>
        </div>
      )}
    </div>
  );
}
