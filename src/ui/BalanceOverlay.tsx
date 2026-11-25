import { useEffect } from 'react';
import type { BalanceEffectParamId } from '@/core/config';
import { BALANCE_CONFIG } from '@/core/config';
import { t } from '@/core/i18n';
import { formatActionTokens } from '@/core/input/glyphs';
import { useBalanceStore, useBalanceUiStore } from '@/core/store';
import { balanceTally } from '@/core/systems/balance';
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
 * Keyboard-driven plate (pointer stays LOCKED while playing): ← → / 1 2
 * (choose), E / Enter (confirm), Esc (back / close). All strings come from
 * the i18n catalog (`balance.*`, RF-109).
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

  // Array-ref subscription (a fresh-object selector would loop
  // useSyncExternalStore); the tally is derived outside the store.
  const decisions = useBalanceStore((state) => state.decisions);
  const tally = balanceTally(decisions);
  const decisionCount = decisions.length;

  // Keyboard driver (pointer stays locked while playing — see docstring).
  useEffect(() => {
    if (step === 'closed') return;
    const onKeyDown = (event: KeyboardEvent) => {
      switch (event.code) {
        case 'ArrowLeft':
        case 'KeyA':
        case 'Digit1':
          if (step === 'choose') choose('cristal');
          break;
        case 'ArrowRight':
        case 'KeyD':
        case 'Digit2':
          if (step === 'choose') choose('hierro');
          break;
        case 'Enter':
        case 'KeyE':
        case 'NumpadEnter':
          if (step === 'confirm') confirm();
          break;
        case 'Escape':
        case 'Backspace':
          event.preventDefault();
          if (step === 'confirm') back();
          else cancel();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, choose, back, confirm, cancel]);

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
                  onClick={() => choose('cristal')}
                >
                  <span className="balance-overlay__lever-side">{t('balance.side.cristal')}</span>
                  <span className="balance-overlay__lever-summary">
                    {t('balance.side.cristal.summary')}
                  </span>
                </button>
                <button
                  type="button"
                  className="balance-overlay__lever balance-overlay__lever--hierro"
                  onClick={() => choose('hierro')}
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
                  onClick={confirm}
                >
                  {t('balance.confirm')}
                </button>
                <button
                  type="button"
                  className="balance-overlay__button"
                  onClick={back}
                >
                  {t('balance.back')}
                </button>
              </div>
              <p className="balance-overlay__hint">{formatActionTokens(t('balance.hint.confirm'))}</p>
            </div>
          )}
        </DecoFrame>
      </div>
    </div>
  );
}
