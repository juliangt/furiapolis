import { useEffect, useRef } from 'react';
import { HARMONY_CONFIG } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useHarmonyStore } from '@/core/store';
import { setPlayerControllerState } from '@/entities/playerRuntime';

/**
 * Desynchronization death flow placeholder (SPEC 05 §1.3, E05 part 3).
 *
 * On `harmony:desynced` (fired once by `harmonyStore` on the 0-crossing):
 * 1. Player input is disabled for `deathEffectS` (1.2 s) by pinning the
 *    controller state to `dead` — the same pin the KillVolume respawn flow
 *    uses, so the two paths compose and neither breaks the other.
 * 2. The "desarme armónico" effect runs for that window: the visual spike
 *    (vignette + aberration) lives in `PostFX`'s harmony driver and the audio
 *    sting + heartbeat stop live in `core/audio` hooks — all subscribe to the
 *    same event independently (decoupled layers, no cross-imports).
 * 3. When the window elapses, Stability is restored to full and the pin is
 *    released. This restore is a PLACEHOLDER so the test room stays playable
 *    and reversible; the real Desynchronization screen + checkpoint respawn
 *    lands in E19 and will replace it.
 */
export function HarmonyDeathSystem() {
  const pinnedRef = useRef(false);

  useEffect(
    () =>
      gameEvents.on('harmony:desynced', () => {
        if (pinnedRef.current) return;
        pinnedRef.current = true;
        setPlayerControllerState('dead');
        window.setTimeout(() => {
          pinnedRef.current = false;
          setPlayerControllerState(null);
          // Placeholder recovery (see docstring): the E19 death screen takes over.
          useHarmonyStore.getState().restore();
        }, HARMONY_CONFIG.deathEffectS * 1000);
      }),
    [],
  );

  return null;
}
