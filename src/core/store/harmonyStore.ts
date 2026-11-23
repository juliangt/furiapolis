import { create } from 'zustand';
import { gameEvents } from '../events';

/**
 * Minimal Stability slice (SPEC 02 §2.2: harmonyStore owns "Estabilidad
 * actual"). Issue #4 part 7 adds ONLY what the Resonance Pulse needs: the
 * value, a setter, and the `harmony:changed` emission.
 *
 * Deliberately NOT here yet (later issues): damage sources, checkpoints,
 * harmony:depleted / harmony:restored. Stability reaches 0 → the death flow
 * (E01) will consume the value directly; no depleted logic is invented here.
 */
export interface HarmonyState {
  /** Current Stability. Placeholder max 100 until E01 defines the real pool. */
  stability: number;
  /** Clamp to [0, 100] and emit `harmony:changed` only on a real change. */
  setStability: (value: number, source: string) => void;
}

export const useHarmonyStore = create<HarmonyState>()((set, get) => ({
  stability: 100,

  setStability: (value, source) => {
    const clamped = Math.min(100, Math.max(0, value));
    const previous = get().stability;
    if (clamped === previous) return;
    set({ stability: clamped });
    gameEvents.emit('harmony:changed', {
      value: clamped,
      delta: clamped - previous,
      source,
    });
  },
}));

/** Selector: current Stability (atomic). */
export const selectStability = (state: HarmonyState): number => state.stability;
