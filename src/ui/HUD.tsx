import { useEffect, useRef } from 'react';
import {
  useBalanceUiStore,
  useDebugStore,
  useEndingFlowStore,
  useGameStore,
  useKeymapStore,
  usePauseMenuStore,
} from '@/core/store';
import { t } from '@/core/i18n';
import {
  getInteractionSnapshot,
  subscribeInteraction,
} from '@/core/systems/interaction';
import {
  getTargetingSnapshot,
  subscribeTargeting,
} from '@/core/systems/targeting';
import { formatUiTokens } from './focus/uiFocus';
import { useUiGamepadIntents } from './focus/useUiGamepadIntents';
import { useLastInputDevice } from './useLastInputDevice';
import { Reticle } from './Reticle';
import { VisionStateLabel } from './VisionStateLabel';
import { FrequencySlots } from './FrequencySlots';
import { StabilityEdge } from './StabilityEdge';
import { InteractionPrompt } from './InteractionPrompt';
import { InteractionMarkers } from './InteractionMarkers';
import { BalanceMarker } from './BalanceMarker';
import { LevelCompletedOverlay } from './LevelCompletedOverlay';
import { BalanceOverlay } from './BalanceOverlay';
import { Subtitles } from './Subtitles';
import { InterludeOverlay } from './InterludeOverlay';
import { KeymapOverlay } from './KeymapOverlay';
import './ui.css';

/** Idle fade threshold (SPEC 11 §2): 5 s without relevant input → 40%. */
const IDLE_FADE_MS = 5000;
/** Poll cadence for the idle check — DOM-only, well under frame cost. */
const IDLE_CHECK_INTERVAL_MS = 500;

/**
 * Dev-only debug toggle (issue #119, SPEC 11 §2): development tool, excluded
 * from production. The gate lives at MODULE scope on a raw
 * `import.meta.env.DEV` check so the bundler replaces it with `false` and
 * minification drops the button (and its `debugStore` usage) from the
 * production bundle entirely.
 */
const debugToggleButton = import.meta.env.DEV && (
  <button
    type="button"
    className="hud__button hud__debug-toggle"
    onClick={() => useDebugStore.getState().togglePanel()}
  >
    {t('hud.debugToggle')}
  </button>
);

/**
 * HTML layer over the canvas. The container is transparent to pointer
 * events (pointer-events: none); only the controls capture input. All
 * interaction flows through zustand stores — `scene/` never imports `ui/`.
 *
 * Definitive HUD composition (issue #20 part 2): reticle, frequency slots,
 * stability edge, interaction prompt and balance marker, all token-styled.
 * The whole frame fades to 40% opacity after 5 s without relevant input and
 * wakes on the next change — implemented as a class toggle via direct DOM
 * writes (no React re-renders, AGENTS.md rule 1).
 *
 * Scaffold chrome removal (issue #119, SPEC 11 §0/§2): the brand header,
 * the phase chip, the quality label and the camera-mode buttons were
 * scaffold placeholders and are gone. Debug controls (button + panel) are
 * DEV-only; production keeps pause and the keymap entry point.
 */
export function HUD() {
  const phase = useGameStore((state) => state.phase);
  const setPhase = useGameStore((state) => state.setPhase);
  const toggleKeymap = useKeymapStore((state) => state.toggle);
  const device = useLastInputDevice();

  const rootRef = useRef<HTMLDivElement>(null);

  // Gamepad Start = pause toggle (issue #20 part 7, RF-105): works while
  // playing AND paused, but never while a modal screen owns the pad (keymap
  // overlay, Balanza valve, ending flow). B is deliberately NOT a pause
  // control: B/circle is the Run hold in gameplay (SPEC 06 §3).
  useUiGamepadIntents(
    {
      onIntent: (intent) => {
        if (intent !== 'start') return;
        const currentPhase = useGameStore.getState().phase;
        if (currentPhase !== 'playing' && currentPhase !== 'paused') return;
        if (useKeymapStore.getState().open) return;
        if (useBalanceUiStore.getState().step !== 'closed') return;
        if (useEndingFlowStore.getState().stage !== 'idle') return;
        // The pause menu's embedded settings sub-screen owns the pad while
        // up (issue #20 part 8): Start must not toggle the phase underneath.
        if (usePauseMenuStore.getState().settingsOpen) return;
        setPhase(currentPhase === 'paused' ? 'playing' : 'paused');
      },
    },
    phase === 'playing' || phase === 'paused',
  );

  // HUD idle fade (SPEC 11 §2): track "relevant input" — real pointer/
  // keyboard activity plus HUD-relevant state changes (targeting and
  // interaction snapshots). A low-rate interval compares timestamps and
  // toggles `hud--dim` on the container; opacity transitions in CSS.
  useEffect(() => {
    let lastActivity = performance.now();
    const touch = () => {
      lastActivity = performance.now();
    };
    const events: Array<[keyof WindowEventMap, () => void]> = [
      ['pointermove', touch],
      ['pointerdown', touch],
      ['keydown', touch],
    ];
    for (const [type, handler] of events) window.addEventListener(type, handler, { passive: true });
    // Snapshot CHANGES are event-rate; seed with the current snapshot so a
    // change already settled before mount still pokes the timer once.
    touch();
    getTargetingSnapshot();
    getInteractionSnapshot();
    const offTargeting = subscribeTargeting(touch);
    const offInteraction = subscribeInteraction(touch);
    const interval = setInterval(() => {
      const root = rootRef.current;
      if (!root) return;
      const dim = performance.now() - lastActivity > IDLE_FADE_MS;
      root.classList.toggle('hud--dim', dim);
    }, IDLE_CHECK_INTERVAL_MS);
    return () => {
      for (const [type, handler] of events) window.removeEventListener(type, handler);
      offTargeting();
      offInteraction();
      clearInterval(interval);
    };
  }, []);

  return (
    <div ref={rootRef} className="hud">
      {/* Frequency reticle (RF-101): visible only during gameplay. */}
      {phase === 'playing' && <Reticle />}
      {/* Diapasón slots (RF-011/018/019): gameplay only, same convention. */}
      {phase === 'playing' && <FrequencySlots />}
      {/* Stability edge framing (RF-103): no numbers ever. */}
      {phase === 'playing' && <StabilityEdge />}
      {/* Interaction prompt (RF-007/RF-102): gameplay only. */}
      {phase === 'playing' && <InteractionPrompt />}
      {/* Persistent interactable markers (issue #91 AC1): gameplay only. */}
      {phase === 'playing' && <InteractionMarkers />}
      {/* Balance tally marker (RF-042): gameplay only. */}
      {phase === 'playing' && <BalanceMarker />}
      {/* Story subtitles (RF-093, issue #41 part 3): gameplay only. */}
      {phase === 'playing' && <Subtitles />}
      {/* Schematic Vision state label (issue #123, SPEC 11 §2): gameplay
          only, fades with the HUD idle rule above. */}
      {phase === 'playing' && <VisionStateLabel />}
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

      {/* Dev-only debug toggle (issue #119, SPEC 11 §2) — see the
          module-scope constant for the gating rationale. */}
      {debugToggleButton}

      <footer className="hud__controls">
        <div className="hud__cluster">
          {(phase === 'playing' || phase === 'paused') && (
            <span className="hud__chip hud__chip--hint">
              {formatUiTokens(t('hud.hint.pause'), device)}
            </span>
          )}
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
        </div>
      </footer>
    </div>
  );
}
