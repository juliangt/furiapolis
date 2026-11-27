import { useEffect, useState } from 'react';
import {
  BALANCE_CONFIG,
  CREDITS_CONFIG,
  ENDING_SCENES_CONFIG,
  type BalanceSide,
  type EndingSceneId,
} from '@/core/config';
import { t } from '@/core/i18n';
import { useBalanceStore, useEndingFlowStore, useEndingStore } from '@/core/store';
import { balanceTally } from '@/core/systems/balance';
import { buildEndingSummary } from '@/core/systems/endings';
import { formatUiTokens, nextIndex, type UiIntent } from './focus/uiFocus';
import { useUiGamepadIntents } from './focus/useUiGamepadIntents';
import { useLastInputDevice } from './useLastInputDevice';
import { DecoFrame } from './DecoFrame';
import { SunburstDivider } from './SunburstDivider';
import './ui.css';

/**
 * Post-ending flow overlay (E17 part 5, issue #18 / SPEC 10 §4 + SPEC 05
 * §4.3) — three screens driven by `endingFlowStore.stage`:
 *
 *   summary     final title (the Part-4 card text) + the 8-decision summary
 *               of the ACTUAL played run (`balanceStore.decisions` via the
 *               pure `buildEndingSummary`; RF-042/SPEC 05 §5 diegetic tally)
 *   credits     data-driven scroll (keys in `credits.config.ts`, final
 *               copy since issue #126) — auto-advances, skippable
 *   postCredits "Nueva partida / Continuar" — Continue keeps the save
 *               (post-game state, decisions survive, SPEC 05 §4.3 / RF-044);
 *               New game wipes it and boots level 1 clean. NG+ is out of
 *               scope (E17 plan).
 *
 * UI reads stores ONLY (reactive stage — no bus subscription, no per-frame
 * work). The pointer is released on mount so the buttons are clickable even
 * if the ending cinematic left the pointer locked; everything is also
 * keyboard-driven (E / Enter advance, 1 / 2 choose on the final screen), the
 * same contract as `BalanceOverlay`, and fully gamepad-navigable (issue #20
 * part 7): A / Start advances or activates the focused option, B skips the
 * credits, ↑↓ moves the post-credits choice. No Spanish literals: every
 * string is a catalog key (RF-109).
 */
export function EndingFlowOverlay() {
  const stage = useEndingFlowStore((s) => s.stage);
  const showCredits = useEndingFlowStore((s) => s.showCredits);
  const showPostCredits = useEndingFlowStore((s) => s.showPostCredits);
  const continuePostGame = useEndingFlowStore((s) => s.continuePostGame);
  const startNewGame = useEndingFlowStore((s) => s.startNewGame);

  const sceneId = useEndingStore((s) => s.sceneId);
  const decisions = useBalanceStore((s) => s.decisions);
  const device = useLastInputDevice();

  // Roving focus on the post-credits choice (defaults to Continuar — the
  // save-keeping option is the safe default). The reset happens at the
  // explicit stage transition (see `goPostCredits`) — no effect, no
  // cascading renders.
  const [postCreditsIndex, setPostCreditsIndex] = useState(1);
  /** Enter the post-credits stage with the focus reset to Continuar. */
  const goPostCredits = () => {
    setPostCreditsIndex(1);
    showPostCredits();
  };

  // Release the pointer while any flow screen is up (the cinematic camera
  // hand-over does not unlock it) — buttons need real clicks.
  useEffect(() => {
    if (stage === 'idle') return;
    try {
      document.exitPointerLock();
    } catch {
      // Unavailable lock API: keyboard still drives the whole flow.
    }
  }, [stage]);

  // Gamepad intents (issue #20 part 7): A/Start advances on the linear
  // stages and activates the focused choice on post-credits; B skips the
  // credits; ↑↓ moves the post-credits focus.
  useUiGamepadIntents(
    {
      onIntent: (intent: UiIntent) => {
        if (stage === 'idle') return;
        switch (intent) {
          case 'up':
            if (stage === 'postCredits') setPostCreditsIndex((i) => nextIndex(i, 2, -1));
            break;
          case 'down':
            if (stage === 'postCredits') setPostCreditsIndex((i) => nextIndex(i, 2, 1));
            break;
          case 'activate':
          case 'start':
            if (stage === 'summary') showCredits();
            else if (stage === 'credits') goPostCredits();
            else if (stage === 'postCredits') {
              if (postCreditsIndex === 0) startNewGame();
              else continuePostGame();
            }
            break;
          case 'back':
            if (stage === 'credits') goPostCredits();
            break;
          default:
            break;
        }
      },
    },
    stage !== 'idle',
  );

  // Keyboard driver (same contract as BalanceOverlay).
  useEffect(() => {
    if (stage === 'idle') return;
    const onKeyDown = (event: KeyboardEvent) => {
      switch (event.code) {
        case 'Enter':
        case 'NumpadEnter':
        case 'KeyE':
          if (stage === 'summary') showCredits();
          else if (stage === 'credits') showPostCredits();
          else if (stage === 'postCredits') continuePostGame();
          break;
        case 'Digit1':
          if (stage === 'postCredits') startNewGame();
          break;
        case 'Digit2':
          if (stage === 'postCredits') continuePostGame();
          break;
        case 'Escape':
          if (stage === 'credits') goPostCredits();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- wrappers are stable per render
  }, [stage, showCredits, showPostCredits, continuePostGame, startNewGame]);

  if (stage === 'idle' || sceneId === null) return null;

  if (stage === 'summary') {
    return (
      <EndingSummaryScreen
        sceneId={sceneId}
        decisions={decisions}
        onContinue={showCredits}
      />
    );
  }
  if (stage === 'credits') {
    return <CreditsScreen onEnd={goPostCredits} />;
  }
  return (
    <div className="ending-flow ending-flow--postcredits" role="dialog" aria-modal="true">
      <DecoFrame variant="gold" className="ending-flow__panel">
        <span className="ending-flow__kicker">{t('ending.postcredits.kicker')}</span>
        <h2 className="ending-flow__title">{t('ending.postcredits.title')}</h2>
        <SunburstDivider variant="gold" className="ending-flow__divider" />
        <p className="ending-flow__subtitle">{t('ending.postcredits.subtitle')}</p>
        <div className="ending-flow__actions">
          <button
            type="button"
            className="ending-flow__button ending-flow__button--primary"
            data-ui-focus={postCreditsIndex === 0}
            onMouseEnter={() => setPostCreditsIndex(0)}
            onClick={startNewGame}
          >
            {t('ending.postcredits.newGame')}
          </button>
          <button
            type="button"
            className="ending-flow__button"
            data-ui-focus={postCreditsIndex === 1}
            onMouseEnter={() => setPostCreditsIndex(1)}
            onClick={continuePostGame}
          >
            {t('ending.postcredits.continue')}
          </button>
        </div>
        <p className="ending-flow__hint">{formatUiTokens(t('ending.postcredits.hint'), device)}</p>
      </DecoFrame>
    </div>
  );
}

/**
 * Déco variant per computed ending (issue #20 part 6): the scene id minus
 * its `ending-` prefix names the modifier class — `mediador` (brass/gold),
 * `torre-cristal` (cyan) and `subsuelo-hierro` (crimson) — so each of the
 * three endings gets its own accent (SPEC 11 §3 definitive EndScreen).
 */
function endingVariantClass(sceneId: EndingSceneId): string {
  return `ending-flow--${sceneId.replace('ending-', '')}`;
}

/**
 * Atomic decisions array (`useSyncExternalStore` loops on fresh-object
 * selectors — same pattern as BalanceOverlay).
 */
function EndingSummaryScreen({
  sceneId,
  decisions,
  onContinue,
}: {
  sceneId: EndingSceneId;
  decisions: readonly BalanceSide[];
  onContinue: () => void;
}) {
  const config = ENDING_SCENES_CONFIG[sceneId];
  const summary = buildEndingSummary(decisions);
  const tally = balanceTally(decisions);
  const device = useLastInputDevice();
  if (summary === null) return null; // Fewer than 8 decisions — caller bug.

  return (
    <div
      className={`ending-flow ending-flow--summary ${endingVariantClass(sceneId)}`}
      role="dialog"
      aria-modal="true"
    >
      <DecoFrame className="ending-flow__panel">
        <span className="ending-flow__kicker">{t('ending.kicker')}</span>
        <h2 className="ending-flow__title">{t(config.titleKey)}</h2>
        <p className="ending-flow__subtitle">{t(config.subtitleKey)}</p>
        <SunburstDivider className="ending-flow__divider" />
        <p className="ending-flow__tally">
          {t('balance.tally', { cristal: tally.cristal, hierro: tally.hierro })}
          <span className="ending-flow__count"> ({summary.length}/{BALANCE_CONFIG.totalDecisions})</span>
        </p>
        <ol className="ending-flow__summary">
          {summary.map((entry) => (
            <li key={entry.index} className="ending-flow__row">
              <span className="ending-flow__row-index">
                {t('ending.summary.decision', { index: entry.index })}
              </span>
              <span className="ending-flow__row-level">{entry.levelName}</span>
              <span className={`ending-flow__row-side ending-flow__row-side--${entry.side}`}>
                {t(`balance.side.${entry.side}`)}
              </span>
            </li>
          ))}
        </ol>
        <div className="ending-flow__actions">
          <button
            type="button"
            className="ending-flow__button ending-flow__button--primary"
            data-ui-focus="true"
            onClick={onContinue}
          >
            {t('ending.summary.continue')}
          </button>
        </div>
        <p className="ending-flow__hint">
          {formatUiTokens(t('ending.hint.advance'), device)}
        </p>
      </DecoFrame>
    </div>
  );
}

function CreditsScreen({ onEnd }: { onEnd: () => void }) {
  const device = useLastInputDevice();
  // Auto-advance when the scroll finishes (+ hold); the skip button and the
  // keyboard reach the same store transition earlier.
  useEffect(() => {
    const timer = setTimeout(onEnd, CREDITS_CONFIG.scrollMs + CREDITS_CONFIG.holdMs);
    return () => clearTimeout(timer);
  }, [onEnd]);

  return (
    <div className="ending-flow ending-flow--credits" role="status">
      <div className="ending-flow__credits-viewport">
        <div
          className="ending-flow__credits-scroll"
          style={{ animationDuration: `${CREDITS_CONFIG.scrollMs}ms` }}
          onAnimationEnd={onEnd}
        >
          <h2 className="ending-flow__title">{t('game.title')}</h2>
          <p className="ending-flow__subtitle">{t('game.tagline')}</p>
          {CREDITS_CONFIG.sections.map((section) => (
            <section key={section.headingKey} className="ending-flow__credits-section">
              <h3 className="ending-flow__credits-heading">{t(section.headingKey)}</h3>
              {section.lineKeys.map((lineKey) => (
                <p key={lineKey} className="ending-flow__credits-line">
                  {t(lineKey)}
                </p>
              ))}
            </section>
          ))}
        </div>
      </div>
      <button
        type="button"
        className="ending-flow__skip"
        data-ui-focus="true"
        onClick={onEnd}
      >
        {t('credits.skip')}
      </button>
      <p className="ending-flow__hint ending-flow__hint--skip">
        {formatUiTokens(t('credits.hint.skip'), device)}
      </p>
    </div>
  );
}
