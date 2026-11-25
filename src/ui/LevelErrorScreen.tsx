import { Component, type ErrorInfo, type ReactNode } from 'react';
import { t } from '@/core/i18n';
import { DecoFrame } from './DecoFrame';
import { SunburstDivider } from './SunburstDivider';
import './ui.css';

/**
 * Level error screen (RNF-008, SPEC 11 §3, issue #20 part 6): a friendly
 * full-screen plate shown when the level composition/boot throws (missing
 * or corrupt .glb, scene wiring bug, …). The app does NOT go down: the
 * player can retry the level (remounts the scene subtree through the
 * loading phase) or go back to the main menu.
 *
 * UI-only: actions write to `gameStore` phase — the scene remount and the
 * menu hand-over are driven by the same reactive seams every other screen
 * uses. No store or scene imports beyond core (dependency invariant).
 * Strings live in the i18n catalog (`levelError.*`, RF-109).
 */
export function LevelErrorScreen({
  onRetry,
  onBackToMenu,
}: {
  onRetry: () => void;
  onBackToMenu: () => void;
}) {
  return (
    <div className="level-error" role="alert">
      <DecoFrame variant="gold" className="level-error__panel">
        <span className="level-error__kicker">{t('levelError.kicker')}</span>
        <h2 className="level-error__title">{t('levelError.title')}</h2>
        <SunburstDivider variant="gold" className="level-error__divider" />
        <p className="level-error__line">{t('levelError.subtitle')}</p>
        <div className="level-error__actions">
          <button
            type="button"
            className="level-error__button level-error__button--primary"
            onClick={onRetry}
          >
            {t('levelError.retry')}
          </button>
          <button type="button" className="level-error__button" onClick={onBackToMenu}>
            {t('levelError.menu')}
          </button>
        </div>
      </DecoFrame>
    </div>
  );
}

interface SceneErrorBoundaryProps {
  /** Children (the Canvas subtree) remounted when the caller bumps `epoch`. */
  epoch: number;
  onRetry: () => void;
  onBackToMenu: () => void;
  children: ReactNode;
}

interface SceneErrorBoundaryState {
  error: Error | null;
}

/**
 * App-level React error boundary around the Canvas subtree (RNF-008).
 * Rendering the fallback INSTEAD of the canvas guarantees the broken level
 * is unmounted; `epoch` is a remount key — bumping it from App resets the
 * boundary (a fresh instance starts clean). Errors are logged in full
 * (console.error) per RNF-008's "log claro".
 */
export class SceneErrorBoundary extends Component<
  SceneErrorBoundaryProps,
  SceneErrorBoundaryState
> {
  state: SceneErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): SceneErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // RNF-008: clear log — component stack points at the failing subtree.
    console.error('[SceneErrorBoundary] level composition failed:', error, info.componentStack);
  }

  componentDidUpdate(previous: SceneErrorBoundaryProps): void {
    // Remount key changed (retry / back-to-menu): the parent remounts us,
    // but keep the reset robust if it is ever reused in place.
    if (previous.epoch !== this.props.epoch && this.state.error !== null) {
      this.setState({ error: null });
    }
  }

  render(): ReactNode {
    if (this.state.error !== null) {
      return (
        <LevelErrorScreen onRetry={this.props.onRetry} onBackToMenu={this.props.onBackToMenu} />
      );
    }
    return this.props.children;
  }
}
