import { useEffect, useState } from 'react';
import type { BalanceEffectParamId } from '@/core/config';
import { BALANCE_CONFIG } from '@/core/config';
import { t } from '@/core/i18n';
import { useBalanceStore, useBalanceUiStore } from '@/core/store';
import { balanceTally } from '@/core/systems/balance';
import { formatUiTokens, nextIndex, type UiIntent } from './focus/uiFocus';
import { useUiGamepadIntents } from './focus/useUiGamepadIntents';
import { useLastInputDevice } from './useLastInputDevice';
import { DecoFrame } from './DecoFrame';
import { SunburstDivider } from './SunburstDivider';
import './ui.css';

/**
 * Distinct glyph per effect-matrix parameter — the SHAPE channel of the
 * double-channel principle (SPEC 11 §3): color alone never carries meaning,
 * so each consequence row pairs a unique symbol with the side accent bar.
 * Pure data; extend alongside `BALANCE_CONFIG.effectParamIds`.
 */
const CONSEQUENCE_ICONS: Record<BalanceEffectParamId, string> = {
  'watcher-patrols': '❖',
  turrets: '▲',
  'steam-leaks': '≋',
  'platform-cycle': '↻',
  'timer-window': '◷',
};

/**
 * Balance screen — DEFINITIVE (E19 part 3, issue #20 / RF-104, SPEC 11 §3):
 * the diegetic 2-step decision overlay opened by the level-end
 * `BalanceValve` entity through `balanceUiStore` (the scene never imports
 * UI — store only).
 *
 * Step 1 (choose): the two levers — CRISTAL (left) / HIERRO (right) — with
 * a one-line diegetic summary and the current tally ("2 Cristal · 1
 * Hierro", RF-042/SPEC 05 §5). Step 2 (confirm): consequence preview for
 * the chosen lever computed BEFORE the irreversible confirm, one sentence
 * per effect-matrix parameter (SPEC 05 §5 diegetic language) with
 * double-channel identity (glyph + side color). The flow stays strictly
 * 2 steps and the confirmed decision is irreversible (RF-044 —
 * `balanceStore.confirmDecision` checkpoint behavior unchanged).
 *
 * Gamepad + keyboard driven plate (pointer stays LOCKED while playing).
 * Choose step: ← → / 1 2 pick a lever directly (keyboard) or move the
 * roving lever focus (gamepad) with A confirming; B / Esc cancels. Confirm
 * step: ← → moves between Confirmar / Volver (gamepad roving focus), A /
 * Enter confirms the focused button, B / Esc goes back a step. All strings
 * come from the i18n catalog (`balance.*`, RF-109).
 */
export function BalanceOverlay() {
  const step = useBalanceUiStore((state) => state.step);
  const levelId = useBalanceUiStore((state) => state.levelId);
  const chosen = useBalanceUiStore((state) => state.chosen);
  const decisionIndex = useBalanceUiStore((state) => state.decisionIndex);
  const choose = useBalanceUiStore((state) => state.choose);
  const back = useBalanceUiStore((state) => state.back);
  const confirm = useBalanceUiStore((state) => state.confirm);
  const cancel = useBalanceUiStore((state) => state.cancel);
  const device = useLastInputDevice();

  // Array-ref subscription (a fresh-object selector would loop
  // useSyncExternalStore); the tally is derived outside the store.
  const decisions = useBalanceStore((state) => state.decisions);
  const tally = balanceTally(decisions);
  const decisionCount = decisions.length;

  // Roving focus for the gamepad-driven steps (issue #20 part 7): choose
  // step focuses one of the two levers (cristal first); confirm step
  // focuses one of the two action buttons (Confirmar first, the safe
  // default). Resets happen at the explicit step transitions (see callers)
  // instead of an effect — no cascading renders.
  const [leverIndex, setLeverIndex] = useState(0);
  const [actionIndex, setActionIndex] = useState(0);
  /** choose() + focus reset for the step hand-over. */
  const pickLever = (side: 'cristal' | 'hierro') => {
    setActionIndex(0);
    choose(side);
  };
  /** back() + focus reset for the return to the choose step. */
  const backToChoose = () => {
    setLeverIndex(0);
    back();
  };

  // Gamepad + keyboard intent driver (pointer stays locked while playing).
  useEffect(() => {
    if (step === 'closed') return;
    const onKeyDown = (event: KeyboardEvent) => {
      switch (event.code) {
        case 'ArrowLeft':
        case 'KeyA':
        case 'Digit1':
          if (step === 'choose') pickLever('cristal');
          break;
        case 'ArrowRight':
        case 'KeyD':
        case 'Digit2':
          if (step === 'choose') pickLever('hierro');
          break;
        case 'Enter':
        case 'KeyE':
        case 'NumpadEnter':
          if (step === 'confirm') confirm();
          break;
        case 'Escape':
        case 'Backspace':
          event.preventDefault();
          if (step === 'confirm') backToChoose();
          else cancel();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- wrappers are stable per render
  }, [step, choose, back, confirm, cancel]);

  // Gamepad focus navigation (issue #20 part 7): B = back/cancel (same
  // contract as Esc), A activates the focused lever/button, ←→ moves the
  // roving focus, Start is inert here (the valve screen owns the game).
  useUiGamepadIntents(
    {
      onIntent: (intent: UiIntent) => {
        if (step === 'choose') {
          switch (intent) {
            case 'left':
              setLeverIndex((i) => nextIndex(i, 2, -1));
              break;
            case 'right':
              setLeverIndex((i) => nextIndex(i, 2, 1));
              break;
            case 'activate':
              pickLever(leverIndex === 1 ? 'hierro' : 'cristal');
              break;
            case 'back':
              cancel();
              break;
            default:
              break;
          }
        } else if (step === 'confirm') {
          switch (intent) {
            case 'left':
              setActionIndex((i) => nextIndex(i, 2, -1));
              break;
            case 'right':
              setActionIndex((i) => nextIndex(i, 2, 1));
              break;
            case 'activate':
              if (actionIndex === 1) backToChoose();
              else confirm();
              break;
            case 'back':
              backToChoose();
              break;
            default:
              break;
          }
        }
      },
    },
    step !== 'closed',
  );

  if (step === 'closed' || !levelId || decisionIndex === null) return null;

  // Consequence preview (SPEC 11 §3: BEFORE confirm) — computed from the
  // E05 effect-matrix catalog text per parameter, never from run state.
  const consequences: Array<{
    id: BalanceEffectParamId;
    text: string;
  }> | null =
    step === 'confirm' && chosen
      ? BALANCE_CONFIG.effectParamIds.map((id) => ({
          id,
          text: t(`balance.consequence.${id}.${chosen}`),
        }))
      : null;

  return (
    <div className="balance-overlay" role="dialog" aria-modal="true">
      <div className="balance-overlay__panel">
        <DecoFrame variant="gold">
          <header className="balance-overlay__head">
            <h2 className="balance-overlay__title">{t('balance.screen.title')}</h2>
            <p className="balance-overlay__subtitle">{t('balance.screen.subtitle')}</p>
            <p className="balance-overlay__tally">
              {t('balance.tally', { cristal: tally.cristal, hierro: tally.hierro })}
              <span className="balance-overlay__count">
                {' '}
                ({decisionCount}/{BALANCE_CONFIG.totalDecisions})
              </span>
            </p>
            <SunburstDivider />
          </header>

          {step === 'choose' && (
            <div className="balance-overlay__body">
              <p className="balance-overlay__prompt">{t('balance.step.choose')}</p>
              <div className="balance-overlay__levers">
                <button
                  type="button"
                  className="balance-overlay__lever balance-overlay__lever--cristal"
                  data-ui-focus={leverIndex === 0}
                  onMouseEnter={() => setLeverIndex(0)}
                  onClick={() => pickLever('cristal')}
                >
                  <span className="balance-overlay__lever-side">{t('balance.side.cristal')}</span>
                  <span className="balance-overlay__lever-summary">
                    {t('balance.side.cristal.summary')}
                  </span>
                </button>
                <button
                  type="button"
                  className="balance-overlay__lever balance-overlay__lever--hierro"
                  data-ui-focus={leverIndex === 1}
                  onMouseEnter={() => setLeverIndex(1)}
                  onClick={() => pickLever('hierro')}
                >
                  <span className="balance-overlay__lever-side">{t('balance.side.hierro')}</span>
                  <span className="balance-overlay__lever-summary">
                    {t('balance.side.hierro.summary')}
                  </span>
                </button>
              </div>
              <p className="balance-overlay__hint">{t('balance.hint.choose')}</p>
            </div>
          )}

          {step === 'confirm' && chosen && (
            <div className="balance-overlay__body">
              <p className="balance-overlay__prompt">{t('balance.step.confirm')}</p>
              <p className={`balance-overlay__chosen balance-overlay__chosen--${chosen}`}>
                {t(`balance.side.${chosen}`)}
              </p>
              <ul className="balance-overlay__consequences">
                {consequences?.map(({ id, text }) => (
                  <li
                    key={id}
                    className={`balance-overlay__consequence balance-overlay__consequence--${chosen}`}
                  >
                    <span className="balance-overlay__consequence-icon" aria-hidden="true">
                      {CONSEQUENCE_ICONS[id]}
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
              <div className="balance-overlay__actions">
                <button
                  type="button"
                  className="balance-overlay__button balance-overlay__button--confirm"
                  data-ui-focus={actionIndex === 0}
                  onMouseEnter={() => setActionIndex(0)}
                  onClick={confirm}
                >
                  {t('balance.confirm')}
                </button>
                <button
                  type="button"
                  className="balance-overlay__button"
                  data-ui-focus={actionIndex === 1}
                  onMouseEnter={() => setActionIndex(1)}
                  onClick={backToChoose}
                >
                  {t('balance.back')}
                </button>
              </div>
              <p className="balance-overlay__hint">{formatUiTokens(t('balance.hint.confirm'), device)}</p>
            </div>
          )}
        </DecoFrame>
      </div>
    </div>
  );
}
