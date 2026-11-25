/**
 * Pure harmony (Stability) system — SPEC 05 §1.
 *
 * Zero three.js / React / Rapier imports; rules only, state held by callers
 * (`harmonyStore`). Config values come from `core/config/harmony.config.ts`.
 *
 * No screen numbers ever (SPEC 05 §1): the returned feedback is a numeric
 * descriptor for the presentation layer (vignette / aberration / heartbeat),
 * never a displayed value.
 *
 * All functions are pure: they take explicit inputs and return explicit
 * results, never mutating arguments. Timers (electric re-application
 * cooldown, pulse immunity) are caller-owned clocks so everything stays
 * deterministic and unit-testable — same pattern as `frequency.ts`.
 */

import {
  HARMONY_CONFIG,
  HARMONY_DAMAGE_SOURCES,
  type HarmonyDamageSourceId,
  type HarmonyFeedbackTier,
} from '../config';

// ---------------------------------------------------------------------------
// Domain model (SPEC 05 §1)
// ---------------------------------------------------------------------------

/** Re-exported for consumer convenience (single source: config). */
export type DamageSourceId = HarmonyDamageSourceId;

/** Feedback snapshot derived from Stability (SPEC 05 §1.2). Pure function of it. */
export interface HarmonyFeedback {
  /** Index into `HARMONY_FEEDBACK_TIERS` (0 = full, 3 = critical). */
  tier: number;
  /** Vignette intensity 0–1 (linear ramp within the tier). */
  vignetteIntensity: number;
  /** Chromatic aberration in px (0 / 0.3 / 0.8 / 1.5 by tier). */
  aberrationPx: number;
  /** Heartbeat bpm (60→170, linear per tier). */
  heartbeatBpm: number;
  /** Irregular heartbeat — last tier only (SPEC 05 §1.2). */
  heartbeatIrregular: boolean;
}

/** Frame inputs for `tickHarmony`. All clocks are caller-owned. */
export interface HarmonyTickInput {
  /** Frame delta in seconds. */
  deltaS: number;
  /** Damage sources currently touching the player this frame. */
  sources: readonly DamageSourceId[];
  /** Seconds remaining of desync-zone pulse immunity (0 = none). */
  pulseImmunityRemainingS: number;
  /** Seconds since the last electric contact was APPLIED (≥ cooldown ⇒ ready). */
  electricContactElapsedS: number;
  /**
   * Seconds since the last HEAT-WAVE contact was APPLIED (boss F1, SPEC 08
   * §2; ≥ cooldown ⇒ ready). Optional — absent means "ready" so existing
   * callers and tests without the arena keep their exact behavior.
   */
  heatWaveContactElapsedS?: number;
}

/** Per-frame outcome of `tickHarmony`. */
export interface HarmonyTickResult {
  /** New Stability, clamped to [0, 100]. */
  stability: number;
  /** Total damage applied this frame (0 when clamped at 0 or no sources). */
  damageApplied: number;
  /** True when the electric one-shot was applied this frame (caller resets its clock). */
  electricContactApplied: boolean;
  /** True when the heat-wave one-shot was applied this frame (caller resets its clock). */
  heatWaveContactApplied: boolean;
  /** Damage actually applied per source this frame (after immunity/clamping). */
  appliedBySource: Partial<Record<DamageSourceId, number>>;
  /** Feedback snapshot derived from the NEW stability. */
  feedback: HarmonyFeedback;
}

// ---------------------------------------------------------------------------
// Clamping and timers
// ---------------------------------------------------------------------------

/** Clamp a Stability value to the internal 0–100 range (SPEC 05 §1). */
export function clampStability(value: number): number {
  return Math.min(HARMONY_CONFIG.maxStability, Math.max(0, value));
}

/**
 * Advance a caller-owned countdown clock by `dt`, clamped at 0. Used for
 * both the electric re-application cooldown and the pulse immunity window.
 */
export function advanceHarmonyTimer(remainingS: number, dt: number): number {
  return Math.max(0, remainingS - dt);
}

/** True when the electric one-shot may be re-applied (cooldown elapsed). */
export function isElectricContactReady(elapsedSinceContactS: number): boolean {
  return elapsedSinceContactS >= HARMONY_CONFIG.electric.reapplicationCooldownS;
}

/** True when the heat-wave one-shot may be re-applied (cooldown elapsed). */
export function isHeatWaveContactReady(elapsedSinceContactS: number): boolean {
  return elapsedSinceContactS >= HARMONY_CONFIG.heatWave.reapplicationCooldownS;
}

/** True while a Resonance Pulse still annuls the desync zone (8 s window). */
export function isDesyncImmune(pulseImmunityRemainingS: number): boolean {
  return pulseImmunityRemainingS > 0;
}

// ---------------------------------------------------------------------------
// Damage tick (SPEC 05 §1.1)
// ---------------------------------------------------------------------------

/**
 * Resolve the damage of one frame against `stability`.
 *
 * - Continuous sources contribute `rate × deltaS` (summed).
 * - The desync-zone source contributes NOTHING while pulse immunity is
 *   active (SPEC 05 §1.1 "Anulada 8 s por Pulso"); other sources ignore
 *   the immunity.
 * - Electric discharge is a ONE-SHOT: applied once when its source is
 *   active and the re-application cooldown has elapsed; the caller then
 *   resets its contact clock.
 * - There is NO passive regeneration (SPEC 05 §1.1): only the caller can
 *   raise Stability (Calibration Station / respawn), never this system.
 */
export function tickHarmony(
  stability: number,
  input: HarmonyTickInput,
): HarmonyTickResult {
  let damage = 0;
  let electricContactApplied = false;
  let heatWaveContactApplied = false;
  const appliedBySource: Partial<Record<DamageSourceId, number>> = {};

  for (const source of input.sources) {
    if (source === 'electric-discharge') {
      if (isElectricContactReady(input.electricContactElapsedS)) {
        damage += HARMONY_CONFIG.electric.damage;
        appliedBySource[source] = HARMONY_CONFIG.electric.damage;
        electricContactApplied = true;
      }
      continue;
    }
    if (source === 'heat-wave') {
      // Same one-shot model as electric (own cooldown clock, caller-owned).
      const elapsed = input.heatWaveContactElapsedS ?? Number.POSITIVE_INFINITY;
      if (isHeatWaveContactReady(elapsed)) {
        damage += HARMONY_CONFIG.heatWave.damage;
        appliedBySource[source] = HARMONY_CONFIG.heatWave.damage;
        heatWaveContactApplied = true;
      }
      continue;
    }
    if (source === 'desync-zone' && isDesyncImmune(input.pulseImmunityRemainingS)) {
      continue;
    }
    const def = HARMONY_DAMAGE_SOURCES.find((entry) => entry.id === source);
    if (def?.ratePerS != null) {
      damage += def.ratePerS * input.deltaS;
      appliedBySource[source] = def.ratePerS * input.deltaS;
    }
  }

  const next = clampStability(stability - damage);
  const applied = stability - next; // 0 when already at 0 (clamped).
  return {
    stability: next,
    damageApplied: applied,
    electricContactApplied: electricContactApplied && applied > 0,
    heatWaveContactApplied: heatWaveContactApplied && applied > 0,
    appliedBySource,
    feedback: deriveFeedback(next),
  };
}

// ---------------------------------------------------------------------------
// Feedback derivation (SPEC 05 §1.2) — pure, monotone, reversible
// ---------------------------------------------------------------------------

/**
 * Tier index lookup (SPEC 05 §1.2 boundaries, inclusive tops):
 * 100–75 → 0, 74–50 → 1, 49–25 → 2, 24–0 → 3. Tiers are ordered
 * descending, so the first tier whose range covers the value wins.
 */
export function feedbackTierIndexOf(stability: number): number {
  const tiers = HARMONY_CONFIG.feedbackTiers;
  for (let i = 0; i < tiers.length; i += 1) {
    const lowerBound = i + 1 < tiers.length ? tiers[i + 1].maxStability : -Infinity;
    if (stability >= lowerBound && stability <= tiers[i].maxStability) return i;
  }
  return tiers.length - 1;
}

/**
 * Derive the feedback snapshot from the CURRENT Stability (SPEC 05 §1.2 /
 * RF-035). The result depends ONLY on the current value, so it is monotone
 * (lower stability never yields softer feedback) and reversible (restoring
 * stability reproduces exactly the same snapshot) — no memory, no hysteresis.
 */
export function deriveFeedback(stability: number): HarmonyFeedback {
  const clamped = clampStability(stability);
  const tiers = HARMONY_CONFIG.feedbackTiers;
  const index = feedbackTierIndexOf(clamped);
  const tier: HarmonyFeedbackTier = tiers[index];

  // Linear ramp WITHIN the tier: 0 at the top boundary, 1 at the bottom
  // (i.e. the next tier's top). Tier 0 (100–75) is flat: no feedback.
  const top = tier.maxStability; // inclusive top of this tier.
  const bottom = index + 1 < tiers.length ? tiers[index + 1].maxStability : 0;
  const span = top - bottom;
  const progress = span > 0 ? (top - clamped) / span : 0;

  // Ramps start from the PREVIOUS tier's bottom value so the full curve
  // 100→0 is continuous (60→90→130→170 bpm, vignette 0→⅓→⅔→1).
  const prevBottomVignette = index > 0 ? tiers[index - 1].vignetteIntensity : tier.vignetteIntensity;
  const vignetteIntensity = prevBottomVignette + (tier.vignetteIntensity - prevBottomVignette) * progress;

  return {
    tier: index,
    vignetteIntensity,
    aberrationPx: tier.aberrationPx,
    heartbeatBpm: tier.bpmStart + (tier.bpmEnd - tier.bpmStart) * progress,
    heartbeatIrregular: tier.irregular,
  };
}
