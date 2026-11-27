import { useEffect } from 'react';
import { KEYBOARD_KEYMAP_TOGGLE, KEYBOARD_MAP, KEYBOARD_MOVE_MAP, MOUSE_MAP } from '@/core/config';
import { t } from '@/core/i18n';
import {
  actionGlyph,
  keyboardKeyLabel,
  slotGlyphs,
  suppressActionEdge,
  type InputDeviceId,
} from '@/core/input';
import { isEditableTarget, resolveKeymapEsc } from './keymapEsc';
import { useGameStore, useKeymapStore } from '@/core/store';
import { useUiGamepadIntents } from './focus/useUiGamepadIntents';
import { useLastInputDevice } from './useLastInputDevice';
import './ui.css';

/** Mouse button index → glyph label (glyph names, not player sentences). */
const MOUSE_BUTTON_GLYPHS: Record<number, string> = { 0: 'LMB', 2: 'RMB' };

/** Row ids order (SPEC 06 §3 table order). */
const ACTION_ROWS = [
  'run',
  'jump',
  'interact',
  'absorb',
  'inject',
  'invertPhase',
  'pulse',
  'discardSample',
  'vision',
  'pause',
  'keymap',
] as const;

type RowId = (typeof ACTION_ROWS)[number] | 'move' | 'slots' | 'camera';

/**
 * Keymap overlay (issue #70 / SPEC 06 §3, SPEC 11 §4): the full controls
 * ayuda-memoria. Toggled with `H` (works while `playing` AND `paused` — the
 * listener lives here, not in the per-frame input poll, so it does not
 * depend on the scene loop) and from the HUD pause-controls button.
 *
 * Device-aware glyphs (SPEC 11 §4): both columns are listed and the LAST
 * used device's column is highlighted; labels are i18n catalog keys only.
 */
export function KeymapOverlay() {
  const phase = useGameStore((state) => state.phase);
  const open = useKeymapStore((state) => state.open);
  const close = useKeymapStore((state) => state.close);
  const device = useLastInputDevice();

  const visible = open && (phase === 'playing' || phase === 'paused');

  // H toggles in the reachable phases regardless of the frame loop or of
  // whether the overlay is currently open (the listener must be live to
  // OPEN it, not only while it is open). The overlay closes itself if the
  // phase leaves playing/paused. ESC with the overlay open closes it too
  // (issue #98) and consumes the `pause` edge so the global ESC→pause
  // binding does not double-fire; the phase is untouched, so `playing`
  // resumes gameplay and `paused` returns to the pause menu.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const editable = isEditableTarget(event.target);
      // Issue #98: ESC closes the open overlay instead of pausing.
      if (
        resolveKeymapEsc(event.code, useKeymapStore.getState().open, editable) === 'close'
      ) {
        event.preventDefault();
        suppressActionEdge('pause');
        useKeymapStore.getState().close();
        return;
      }
      if (!KEYBOARD_KEYMAP_TOGGLE.includes(event.code)) return;
      // Never hijack typing (e.g. the dev-only DebugPanel text input).
      if (editable) return;
      const currentPhase = useGameStore.getState().phase;
      if (currentPhase !== 'playing' && currentPhase !== 'paused') return;
      event.preventDefault();
      useKeymapStore.getState().toggle();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!visible) close();
  }, [visible, close]);

  // Gamepad: B closes the overlay (issue #20 part 7); H stays keyboard-only.
  useUiGamepadIntents(
    {
      onIntent: (intent) => {
        if (intent === 'back') close();
      },
    },
    visible,
  );

  if (!visible) return null;

  const kb = (row: RowId): string => {
    switch (row) {
      case 'move':
        return `${keyboardKeyLabel(KEYBOARD_MOVE_MAP.forward[0])}${keyboardKeyLabel(
          KEYBOARD_MOVE_MAP.left[0],
        )}${keyboardKeyLabel(KEYBOARD_MOVE_MAP.back[0])}${keyboardKeyLabel(
          KEYBOARD_MOVE_MAP.right[0],
        )} · ${keyboardKeyLabel(KEYBOARD_MOVE_MAP.forward[1])}${keyboardKeyLabel(
          KEYBOARD_MOVE_MAP.left[1],
        )}${keyboardKeyLabel(KEYBOARD_MOVE_MAP.back[1])}${keyboardKeyLabel(
          KEYBOARD_MOVE_MAP.right[1],
        )}`;
      case 'slots':
        return `${slotGlyphs('keyboard').join(' / ')} · ${t('keymap.slot.wheel')}`;
      case 'keymap':
        return KEYBOARD_KEYMAP_TOGGLE.map((code) => keyboardKeyLabel(code)).join(' / ');
      case 'camera':
        // Not a semantic InputAction (core/config): camera orbit is drag /
        // pointer-lock + right stick, described in the catalog.
        return t('keymap.camera.kb');
      case 'absorb':
      case 'inject': {
        // Mouse glyph from MOUSE_MAP + keyboard glyph from KEYBOARD_MAP
        // (issue #178: Z / C alternates), both single-sourced in core/config.
        const button = MOUSE_MAP[row];
        const mouse = (button !== undefined && MOUSE_BUTTON_GLYPHS[button]) || null;
        const keys = KEYBOARD_MAP[row].map((code) => keyboardKeyLabel(code));
        return [...(mouse ? [mouse] : []), ...keys].join(' / ') || '—';
      }
      default:
        return actionGlyph(row, 'keyboard') ?? '—';
    }
  };

  const gp = (row: RowId): string => {
    switch (row) {
      case 'move':
        return 'LS';
      case 'camera':
        return 'RS';
      case 'slots':
        return slotGlyphs('gamepad').join(' / ');
      case 'keymap':
        return '—'; // keyboard-only convenience binding
      default:
        return actionGlyph(row, 'gamepad') ?? '—';
    }
  };

  const columnClass = (column: InputDeviceId): string =>
    column === device
      ? 'keymap__col keymap__col--active'
      : 'keymap__col';

  return (
    <div className="keymap" role="dialog" aria-label={t('keymap.title')}>
      <div className="keymap__panel">
        <h2 className="keymap__title">{t('keymap.title')}</h2>
        <div className="keymap__head">
          <span className={columnClass('keyboard')}>{t('keymap.device.keyboard')}</span>
          <span className={columnClass('gamepad')}>{t('keymap.device.gamepad')}</span>
        </div>
        <div className="keymap__rows">
          <div className="keymap__row">
            <span className="keymap__action">
              <span className="keymap__label">{t('keymap.action.move')}</span>
              <span className="keymap__desc">{t('keymap.action.move.desc')}</span>
            </span>
            <span className={columnClass('keyboard')}>{kb('move')}</span>
            <span className={columnClass('gamepad')}>{gp('move')}</span>
          </div>
          {ACTION_ROWS.map((row) => (
            <div className="keymap__row" key={row}>
              <span className="keymap__action">
                <span className="keymap__label">{t(`keymap.action.${row}`)}</span>
                <span className="keymap__desc">{t(`keymap.action.${row}.desc`)}</span>
              </span>
              <span className={columnClass('keyboard')}>{kb(row)}</span>
              <span className={columnClass('gamepad')}>{gp(row)}</span>
            </div>
          ))}
          <div className="keymap__section">{t('keymap.section.camera')}</div>
          <div className="keymap__row">
            <span className="keymap__action">
              <span className="keymap__label">{t('keymap.action.camera')}</span>
              <span className="keymap__desc">{t('keymap.action.camera.desc')}</span>
            </span>
            <span className={columnClass('keyboard')}>{kb('camera')}</span>
            <span className={columnClass('gamepad')}>{gp('camera')}</span>
          </div>
          <p className="keymap__note">{t('keymap.camera.note')}</p>
        </div>
        <button type="button" className="keymap__close" data-ui-focus="true" onClick={close}>
          {t('keymap.close')}
        </button>
      </div>
    </div>
  );
}
