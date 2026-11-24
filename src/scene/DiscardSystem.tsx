import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { isActionHeld } from '@/core/input';
import { useGameStore, useToolStore } from '@/core/store';

/**
 * Frame-driven discard action — SPEC 03 §2.1 / RF-058 (issue #12 part 4).
 *
 * On the discard action's pressed edge (`X` keyboard / `D-pad ↑` gamepad):
 * empty the ACTIVE slot, discarding its captured content (no cost, no
 * cooldown). An empty or locked active slot is a no-op. Feedback: the HUD
 * slot flashes and shows empty, the reticle blinks as in inversion, and
 * `tool:sample-discarded` feeds the audio hooks.
 *
 * Zero React state — the pressed edge lives in a ref. The action is
 * gameplay, so it is gated while paused (RF-137): pressing X during a pause
 * is swallowed and the edge history is reconciled on resume
 * (`suppressPressedEdges`), so it cannot fire then either.
 */
export function DiscardSystem() {
  const prevHeldRef = useRef(false);

  useFrame(() => {
    const held = isActionHeld('discardSample');
    const pressed = held && !prevHeldRef.current;
    prevHeldRef.current = held;
    if (!pressed) return;
    if (useGameStore.getState().phase === 'paused') return;

    useToolStore.getState().discardActiveSlot();
  });

  return null;
}
