import { create } from 'zustand';
import { HARMONY_CONFIG, type HarmonyDamageSourceId } from '../config';
import { gameEvents } from '../events';
import {
  advanceHarmonyTimer,
  deriveFeedback,
  tickHarmony,
  type HarmonyFeedback,
  type HarmonyTickInput,
} from '../systems/harmony';

/**
 * Stability store (SPEC 02 §2.2: harmonyStore owns "Estabilidad actual";
 * SPEC 05 §1: damage sources, feedback curves, Desynchronization).
 *
 * The store holds NO frame logic of its own: scene/entities code (part 2)
 * drives it per frame via `tickHarmony` with the active damage sources, and
 * the pure system (`core/systems/harmony.ts`) does all the math. Timers
 * (pulse immunity, electric contact clock) live here so callers only pass
 * sources + delta.
 *
 * To avoid render storms, writes are materiality-gated: `stability` is only
 * written on change, and the `feedback` snapshot only when values change
 * materially (tier change or quantized curve values shift).
 */
export interface HarmonyState {
  /** Current Stability, clamped 0–100 (SPEC 05 §1). */
  stability: number;
  /** Feedback snapshot derived from `stability` (SPEC 05 §1.2). */
  feedback: HarmonyFeedback;
  /** Seconds remaining of desync-zone pulse immunity (SPEC 05 §1.1). */
  pulseImmunityRemainingS: number;
  /**
   * Seconds since the last APPLIED electric contact. Initialized at the
   * cooldown so the first contact in a life applies immediately.
   */
  electricContactElapsedS: number;
  /** Seconds since the last boss heat-wave contact was APPLIED (≥ cooldown ⇒ ready). */
  heatWaveContactElapsedS: number;
  /** True while `harmony:desynced` has fired and not been reset (death flow). */
  desynced: boolean;

  /** Clamp to [0, 100] and emit `harmony:changed` only on a real change. */
  setStability: (value: number, source: string) => void;
  /**
   * Advance the frame: consume damage from `sources`, run the feedback
   * derivation, update timers. Emits `harmony:damaged` per damaging
   * source and `harmony:desynced` once on the 0-crossing.
   */
  tickHarmony: (input: Pick<HarmonyTickInput, 'deltaS' | 'sources'>) => void;
  /** Grant the 8 s desync-zone immunity window (Resonance Pulse release). */
  grantPulseImmunity: () => void;
  /** Restore to 100 (Calibration Station / respawn, SPEC 05 §1–§2). */
  restore: () => void;
}

/** Quantization step for materiality-gated feedback writes (render-storm guard). */
const FEEDBACK_EPSILON = 0.005;

function feedbackChanged(a: HarmonyFeedback, b: HarmonyFeedback): boolean {
  return (
    a.tier !== b.tier ||
    Math.abs(a.vignetteIntensity - b.vignetteIntensity) > FEEDBACK_EPSILON ||
    a.aberrationPx !== b.aberrationPx ||
    Math.round(a.heartbeatBpm) !== Math.round(b.heartbeatBpm) ||
    a.heartbeatIrregular !== b.heartbeatIrregular
  );
}

export const useHarmonyStore = create<HarmonyState>()((set, get) => ({
  stability: 100,
  feedback: deriveFeedback(100),
  pulseImmunityRemainingS: 0,
  electricContactElapsedS: HARMONY_CONFIG.electric.reapplicationCooldownS,
  heatWaveContactElapsedS: HARMONY_CONFIG.heatWave.reapplicationCooldownS,
  desynced: false,

  setStability: (value, source) => {
    const clamped = Math.min(100, Math.max(0, value));
    const previous = get().stability;
    if (clamped === previous) return;
    set({ stability: clamped, feedback: deriveFeedback(clamped) });
    gameEvents.emit('harmony:changed', {
      value: clamped,
      delta: clamped - previous,
      source,
    });
    if (clamped === 0 && previous > 0 && !get().desynced) {
      set({ desynced: true });
      gameEvents.emit('harmony:desynced', { value: 0 });
    }
  },

  tickHarmony: ({ deltaS, sources }: { deltaS: number; sources: readonly HarmonyDamageSourceId[] }) => {
    const state = get();
    const result = tickHarmony(state.stability, {
      deltaS,
      sources,
      pulseImmunityRemainingS: state.pulseImmunityRemainingS,
      electricContactElapsedS: state.electricContactElapsedS,
      heatWaveContactElapsedS: state.heatWaveContactElapsedS,
    });

    // Advance caller-owned clocks (pure helpers, clamped at 0).
    const nextImmunity = advanceHarmonyTimer(state.pulseImmunityRemainingS, deltaS);
    const nextContact = result.electricContactApplied
      ? 0
      : state.electricContactElapsedS + deltaS;
    const nextHeatContact = result.heatWaveContactApplied
      ? 0
      : state.heatWaveContactElapsedS + deltaS;

    const patch: Partial<HarmonyState> = {
      pulseImmunityRemainingS: nextImmunity,
      electricContactElapsedS: nextContact,
      heatWaveContactElapsedS: nextHeatContact,
    };
    if (result.stability !== state.stability) {
      patch.stability = result.stability;
    }
    if (feedbackChanged(state.feedback, result.feedback)) {
      patch.feedback = result.feedback;
    }
    set(patch);

    if (result.damageApplied > 0) {
      gameEvents.emit('harmony:changed', {
        value: result.stability,
        delta: -result.damageApplied,
        source: 'tick',
      });
      for (const [source, amount] of Object.entries(result.appliedBySource)) {
        gameEvents.emit('harmony:damaged', {
          source,
          amount: amount ?? 0,
          value: result.stability,
        });
      }
    }
    if (result.stability === 0 && state.stability > 0 && !state.desynced) {
      set({ desynced: true });
      gameEvents.emit('harmony:desynced', { value: 0 });
    }
  },

  grantPulseImmunity: () => {
    set({ pulseImmunityRemainingS: HARMONY_CONFIG.pulseImmunityS });
  },

  restore: () => {
    set({
      stability: HARMONY_CONFIG.maxStability,
      feedback: deriveFeedback(HARMONY_CONFIG.maxStability),
      pulseImmunityRemainingS: 0,
      electricContactElapsedS: HARMONY_CONFIG.electric.reapplicationCooldownS,
      heatWaveContactElapsedS: HARMONY_CONFIG.heatWave.reapplicationCooldownS,
      desynced: false,
    });
  },
}));

/** Selector: current Stability (atomic). */
export const selectStability = (state: HarmonyState): number => state.stability;

/** Selector: current feedback snapshot (atomic). */
export const selectHarmonyFeedback = (state: HarmonyState): HarmonyFeedback => state.feedback;
