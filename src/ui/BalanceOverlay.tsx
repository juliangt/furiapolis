import { useEffect } from 'react';
import type { BalanceEffectParamId } from '@/core/config';
import { BALANCE_CONFIG } from '@/core/config';
import { t } from '@/core/i18n';
import { useBalanceStore, useBalanceUiStore } from '@/core/store';
import { balanceTally } from '@/core/systems/balance';

/**
 * Balance screen v1 (E08 part 4, RF-104 / SPEC 11 §3): the diegetic 2-step
 * decision overlay opened by the level-end `BalanceValve` entity through
 * `balanceUiStore` (the scene never imports UI — store only).
 *
 * Step 1 (choose): the two levers — CRISTAL (left) / HIERRO (right) — with
 * a one-line diegetic summary and the current tally ("2 Cristal · 1
 * Hierro", RF-042/SPEC 05 §5). Step 2 (confirm): consequence preview for
 * the chosen lever, one sentence per effect-matrix parameter (SPEC 05 §5:
 * diegetic language, no interface jargon) + confirm.
 *
 * v1 is a keyboard-driven plate: the pointer stays LOCKED while playing, so
 * the flow runs on ← → / 1 2 (choose), E / Enter (confirm) and Esc (back /
 * close). The definitive diegetic camera composition lands in E19. All
 * strings come from the i18n catalog (`balance.*`, RF-109).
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

  const consequences: Array<{ id: BalanceEffectParamId; text: string }> | null =
    step === 'confirm' && chosen
      ? BALANCE_CONFIG.effectParamIds.map((id) => ({
          id,
          text: t(`balance.consequence.${id}.${chosen}`),
        }))
      : null;

  return (
    <div className="balance-overlay" role="dialog" aria-modal="true">
      <div className="balance-overlay__panel">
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
                <li key={id} className="balance-overlay__consequence">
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
            <p className="balance-overlay__hint">{t('balance.hint.confirm')}</p>
          </div>
        )}
      </div>
    </div>
  );
}
