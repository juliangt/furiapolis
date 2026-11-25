/**
 * Harmony (Stability) tunables — SPEC 05 §1 (normative values + allowed
 * tuning ranges). All harmony numbers MUST live here; the pure system
 * (`core/systems/harmony.ts`) consumes this config without hardcoding
 * values, and the feedback pipeline reads the curve tables verbatim.
 *
 * Pure constants; no three.js / React / Rapier dependencies (core/config
 * must stay leaf-level).
 */

import type { TuningRange } from './player.config';

/**
 * Damage sources (SPEC 05 §1.1). Fall to the void is NOT a damage source:
 * it triggers respawn at full Stability (RF-004), modeled by the
 * `player:fell` event, never by a damage rate.
 */
export type HarmonyDamageSourceId =
  | 'desync-zone'
  | 'steam-jet'
  | 'electric-discharge'
  | 'turret-beam'
  | 'watcher-cone'
  | 'heat-wave'
  | 'boss-laser';

interface DamageSourceDef {
  id: HarmonyDamageSourceId;
  /**
   * Damage per second while the source is active. `null` = one-shot per
   * contact (electric discharge) with its own re-application cooldown.
   */
  ratePerS: number | null;
  /** Tunable range from SPEC 05 §1.1 (for dev overlays / tuning tools). */
  tunable: TuningRange;
}

const DESYNC_ZONE_RANGE: TuningRange = { min: 3, max: 10 };
const STEAM_JET_RANGE: TuningRange = { min: 15, max: 30 };
const ELECTRIC_RANGE: TuningRange = { min: 20, max: 40 };
const ELECTRIC_COOLDOWN_RANGE: TuningRange = { min: 0.5, max: 2 };
const TURRET_BEAM_RANGE: TuningRange = { min: 15, max: 35 };
const WATCHER_CONE_RANGE: TuningRange = { min: 10, max: 25 };
const HEAT_RANGE: TuningRange = { min: 20, max: 40 };
const HEAT_COOLDOWN_RANGE: TuningRange = { min: 0.5, max: 2 };
const BOSS_LASER_RANGE: TuningRange = { min: 15, max: 35 };

/** Damage table (SPEC 05 §1.1). Initial rates, all tunable. */
export const HARMONY_DAMAGE_SOURCES: readonly DamageSourceDef[] = [
  {
    id: 'desync-zone',
    ratePerS: 5,
    tunable: DESYNC_ZONE_RANGE,
  },
  { id: 'steam-jet', ratePerS: 20, tunable: STEAM_JET_RANGE },
  {
    id: 'electric-discharge',
    ratePerS: null, // 30 per contact, 1 s re-application cooldown.
    tunable: ELECTRIC_RANGE,
  },
  { id: 'turret-beam', ratePerS: 25, tunable: TURRET_BEAM_RANGE },
  { id: 'watcher-cone', ratePerS: 15, tunable: WATCHER_CONE_RANGE },
  // Boss Phase-1 heat-wave ring (SPEC 08 §2): 30 per contact, own
  // re-application cooldown (same one-shot model as electric discharge).
  { id: 'heat-wave', ratePerS: null, tunable: HEAT_RANGE },
  // Boss Phase-2 core laser (RF-071, SPEC 08 §3): 25/s while the beam
  // touches the capsule — real-raycast occlusion (tilted rings stop it).
  { id: 'boss-laser', ratePerS: 25, tunable: BOSS_LASER_RANGE },
] as const;

/**
 * Continuous damage rates (damage/s). Electric discharge is one-shot and
 * lives in `electric` below.
 */
export const HARMONY_DAMAGE_RATES = {
  /** Desynchronized zone volume (range 3–10). Annulled 8 s by the Pulse. */
  desyncZone: 5,
  /** Pressurized steam jet, visible volumetric hitbox (range 15–30). */
  steamJet: 20,
  /** Reflector Turret beam drain while touching (range 15–35). */
  turretBeam: 25,
  /** Vigía detection cone held on the player after alert (range 10–25). */
  watcherCone: 15,
  /** Boss Phase-2 core laser drain while touching (range 15–35). */
  bossLaser: 25,
} as const;

/** Electric discharge (one-shot per contact). */
export const HARMONY_ELECTRIC_CONFIG = {
  /** Damage per contact (range 20–40). */
  damage: 30,
  /** Re-application cooldown in s (range 0.5–2). */
  reapplicationCooldownS: 1,
} as const;

/** Boss heat-wave ring contact (one-shot per contact, SPEC 08 §2). */
export const HARMONY_HEAT_WAVE_CONFIG = {
  /** Damage per contact (RF-070: 30 per contact). */
  damage: 30,
  /** Re-application cooldown in s (own recharge, same family as electric). */
  reapplicationCooldownS: 1,
} as const;

/**
 * Desynchronized-zone immunity granted by a Resonance Pulse (SPEC 05 §1.1
 * "Anulada 8 s por Pulso"). Only the desync-zone source is annulled; the
 * other sources keep damaging (the pulse stuns automatons separately, E09).
 */
export const HARMONY_PULSE_IMMUNITY_S = 8;

/**
 * "Desarme armónico" death effect duration (SPEC 05 §1.3): input disabled,
 * 1.2 s effect, then the Desynchronization screen (RF-108).
 */
export const HARMONY_DEATH_EFFECT_S = 1.2;

/**
 * Feedback tiers (SPEC 05 §1.2). `maxStability` is the inclusive upper
 * bound of the tier (100–75 / 74–50 / 49–25 / 24–0); derivation from the
 * current Stability is a pure function (monotone + reversible, RF-035).
 * Pulsing of the strong vignette and shadow distortion are presentation
 * concerns (scene layer); this table only carries the intensity targets.
 */
export interface HarmonyFeedbackTier {
  /** Inclusive upper Stability bound of the tier. */
  maxStability: number;
  /** Qualitative vignette level (no numbers on screen, SPEC 05 §1). */
  vignetteLevel: 'none' | 'light' | 'medium' | 'strong-pulsing';
  /** Target vignette intensity 0–1 at the BOTTOM of the tier (curves interpolate to it). */
  vignetteIntensity: number;
  /** Chromatic aberration in px (accessibility "reduce aberration" scales this 50%). */
  aberrationPx: number;
  /** Heartbeat bpm at the TOP of the tier. */
  bpmStart: number;
  /** Heartbeat bpm at the BOTTOM of the tier (linear within the tier). */
  bpmEnd: number;
  /** Irregular heartbeat (last tier only). */
  irregular: boolean;
}

/**
 * Tier table, ordered from full Stability down to 0. Within a tier the
 * vignette intensity and bpm ramp LINEARLY from the previous tier's bottom
 * value to this tier's bottom value, so the full curve 100→0 is continuous,
 * monotone and reversible.
 */
export const HARMONY_FEEDBACK_TIERS: readonly HarmonyFeedbackTier[] = [
  {
    maxStability: 100,
    vignetteLevel: 'none',
    vignetteIntensity: 0,
    aberrationPx: 0,
    bpmStart: 60,
    bpmEnd: 60,
    irregular: false,
  },
  {
    maxStability: 75,
    vignetteLevel: 'light',
    vignetteIntensity: 1 / 3,
    aberrationPx: 0.3,
    bpmStart: 60,
    bpmEnd: 90,
    irregular: false,
  },
  {
    maxStability: 50,
    vignetteLevel: 'medium',
    vignetteIntensity: 2 / 3,
    aberrationPx: 0.8,
    bpmStart: 90,
    bpmEnd: 130,
    irregular: false,
  },
  {
    maxStability: 25,
    vignetteLevel: 'strong-pulsing',
    vignetteIntensity: 1,
    aberrationPx: 1.5,
    bpmStart: 130,
    bpmEnd: 170,
    irregular: true,
  },
] as const;

/**
 * Calibration Station tunables (SPEC 05 §2): E interaction starts a 2 s
 * channel (Kael rests the Diapasón on the altar), then Stability restores
 * to 100 and the checkpoint save is requested. During the channel the player
 * movement is locked (controller pin `interacting`); damage keeps ticking —
 * the restore happens at the END of the channel.
 */
export const HARMONY_CALIBRATION_CONFIG = {
  /** Channel duration in s ("2 s de animación", SPEC 05 §2). */
  channelDurationS: 2,
  /** Max distance (m) player ↔ station for the E interaction to register. */
  interactRadiusM: 2.5,
} as const;

/** Aggregate harmony config, exported via the config barrel. */
export const HARMONY_CONFIG = {
  /** Internal Stability range is 0–100 (SPEC 05 §1). */
  maxStability: 100,
  damage: HARMONY_DAMAGE_RATES,
  electric: HARMONY_ELECTRIC_CONFIG,
  heatWave: HARMONY_HEAT_WAVE_CONFIG,
  pulseImmunityS: HARMONY_PULSE_IMMUNITY_S,
  deathEffectS: HARMONY_DEATH_EFFECT_S,
  feedbackTiers: HARMONY_FEEDBACK_TIERS,
  calibration: HARMONY_CALIBRATION_CONFIG,
} as const;

/** Tuning ranges so dev overlays / tuning tools can validate against SPEC 05 §1.1. */
export const HARMONY_SPEC_RANGES = {
  desyncZone: DESYNC_ZONE_RANGE,
  steamJet: STEAM_JET_RANGE,
  electric: ELECTRIC_RANGE,
  electricCooldown: ELECTRIC_COOLDOWN_RANGE,
  heatWave: HEAT_RANGE,
  heatWaveCooldown: HEAT_COOLDOWN_RANGE,
  turretBeam: TURRET_BEAM_RANGE,
  watcherCone: WATCHER_CONE_RANGE,
} as const;
