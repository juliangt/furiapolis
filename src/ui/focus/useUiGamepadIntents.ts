import { useEffect, useRef } from 'react';
import { forceInputDevice, readGamepads } from '@/core/input';
import {
  UiIntentTracker,
  emptyUiSnapshot,
  readUiSnapshot,
  type UiIntent,
} from './uiFocus';

/**
 * Poll cadence for menu UI navigation (~15 Hz). Menus are DOM screens —
 * there is no frame loop here, and 15 Hz is far above human menu nav speed
 * while costing nothing.
 */
const UI_POLL_MS = 66;

export interface UiGamepadIntentsHandlers {
  onIntent: (intent: UiIntent) => void;
}

/**
 * React binding for gamepad-driven UI navigation (issue #20 part 7).
 *
 * Polls the connected gamepad at ~15 Hz with a `setInterval` (never inside
 * render, never per frame), edge-detects the UI buttons (D-pad + left stick
 * directions, A = activate, B = back, Start = pause) and dispatches
 * `UiIntent`s to the screen. Direction intents auto-repeat while held
 * (delay + cadence from `uiFocus.ts`).
 *
 * While disabled the poller keeps consuming snapshots WITHOUT dispatching,
 * so re-enabling can't fire stale presses from buttons held meanwhile.
 *
 * Keyboard parity (arrows / Enter / Esc) is NOT this hook's job: screens
 * keep their existing `keydown` drivers, which share the same intent
 * handlers.
 */
export function useUiGamepadIntents(
  handlers: UiGamepadIntentsHandlers,
  enabled: boolean,
): void {
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    const tracker = new UiIntentTracker();
    const poll = window.setInterval(() => {
      const pad = readGamepads().find((candidate) => candidate !== null) ?? null;
      const snapshot = pad !== null ? readUiSnapshot(pad) : emptyUiSnapshot();
      if (!enabled) {
        // Keep the held-history fresh without dispatching anything.
        tracker.update(emptyUiSnapshot(), performance.now());
        return;
      }
      const active =
        snapshot.up || snapshot.down || snapshot.left || snapshot.right ||
        snapshot.activate || snapshot.back || snapshot.start;
      // A real pad just drove the UI: swap the glyph family (SPEC 11 §4).
      if (active) forceInputDevice('gamepad');
      for (const intent of tracker.update(snapshot, performance.now())) {
        handlersRef.current.onIntent(intent);
      }
    }, UI_POLL_MS);
    return () => {
      window.clearInterval(poll);
      tracker.reset();
    };
  }, [enabled]);
}
