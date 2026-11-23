import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { isActionHeld } from '@/core/input';
import { useGameStore, useToolStore } from '@/core/store';
import { selectActiveSlot } from '@/core/store/toolStore';

/**
 * Frame-driven invert mode — SPEC 03 §3.3 / RF-017…RF-018 (issue #4 part 7).
 *
 * On the invert action's pressed edge while in invert mode with a FILLED
 * active slot: toggle the sample's `phase` via `toolStore.invertActivePhase`
 * (no cost) — the store emits `tool:invert-toggled`. Feedback: the HUD slot
 * icon mirrors `phase` from the store (definitive slot art is E19).
 *
 * An empty active slot is a no-op (toggle has nothing to invert; the slot
 * HUD already shows its emptiness). Zero React state — the pressed edge
 * lives in a ref.
 *
 * Pause (RF-137): there is no dt to scale here (the action is edge-driven),
 * but the phase mutation is gameplay, so it is gated while paused. Pressing
 * Q during a pause is swallowed; the edge history is reconciled on resume
 * (`suppressPressedEdges`), so it cannot fire then either.
 */
export function InvertSystem() {
  const prevHeldRef = useRef(false);

  useFrame(() => {
    const held = isActionHeld('invertPhase');
    const pressed = held && !prevHeldRef.current;
    prevHeldRef.current = held;
    if (!pressed) return;
    if (useGameStore.getState().phase === 'paused') return;

    const tool = useToolStore.getState();
    // NOTE: no `mode` gate — SPEC 03 §3 binds Invertir directly to Q
    // (part 9 full-loop fix: `mode` is informational HUD/audio state).
    if (selectActiveSlot(tool).kind !== 'filled') return;
    tool.invertActivePhase();
  });

  return null;
}
