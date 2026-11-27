/**
 * Diapasón (frequency tool) tunables — SPEC 03 (normative values + allowed
 * tuning ranges). All frequency numbers MUST live here; the pure system
 * (`core/systems/frequency.ts`) consumes this config without hardcoding
 * values.
 *
 * Pure constants; no three.js / React / Rapier dependencies (core/config must
 * stay leaf-level).
 */

import { t } from '@/core/i18n';

import type { TuningRange } from './player.config';

/** Frequency bands (SPEC 03 §1.1). Derivation of `band` from `hz` is pure. */
export type Band = 'baja' | 'media' | 'alta';

/** Phase of a captured sample: 1 = normal, -1 = inverted (SPEC 03 §3.3). */
export type Phase = 1 | -1;

/**
 * Colorblind distinguishing pattern per band (SPEC 04 §6: tramas
 * discontinua / punteada / doble-línea). Pure descriptor — the scene layer
 * turns it into canvas textures / material overlays:
 * - `baja`  → dashed      (discontinuous strokes).
 * - `media` → dotted      (round dots).
 * - `alta`  → double-line (two parallel strokes).
 */
export type BandPattern = 'dashed' | 'dotted' | 'double';

interface BandDef {
  id: Band;
  /** Inclusive lower bound in Hz. */
  minHz: number;
  /** Inclusive upper bound in Hz. */
  maxHz: number;
  /** HUD / outline color for the band (SPEC 03 §1.1). Single chromatic source. */
  color: string;
  /** Secondary color, only used by the `alta` gradient (carmesí→violeta). */
  colorAlt?: string;
  /** Colorblind-mode distinguishing pattern (SPEC 04 §6). */
  pattern: BandPattern;
}

/**
 * Pure geometry of each pattern (SPEC 04 §6), in pixels on the tile the
 * scene-side generator rasterizes. One descriptor per `BandPattern`; the
 * pattern itself (which band uses which) comes from the band table.
 * - dashed: horizontal stroke `strokePx` long, gap `gapPx`.
 * - dotted: round dot `dotPxDiameter`, spacing `gapPx`.
 * - double: two parallel horizontal strokes `strokePx` thick separated
 *   by `innerGapPx` (single-line `gapPx` on each side of the pair).
 */
export const BAND_PATTERN_DESCRIPTORS: Record<
  BandPattern,
  { strokePx: number; gapPx: number; dotPxDiameter?: number; innerGapPx?: number }
> = {
  dashed: { strokePx: 9, gapPx: 5 },
  dotted: { strokePx: 3, gapPx: 5, dotPxDiameter: 3 },
  double: { strokePx: 2, gapPx: 4, innerGapPx: 3 },
} as const;

const CHANNEL_DURATION_RANGE: TuningRange = { min: 0.5, max: 1.5 };
const ABSORB_RANGE_RANGE: TuningRange = { min: 8, max: 16 };
const AIM_TOLERANCE_RANGE: TuningRange = { min: 4, max: 10 };
const INJECT_CAST_RANGE: TuningRange = { min: 0.2, max: 0.6 };
const INJECT_COOLDOWN_RANGE: TuningRange = { min: 0.3, max: 1.0 };
const PULSE_COST_RANGE: TuningRange = { min: 15, max: 35 };
const PULSE_RADIUS_RANGE: TuningRange = { min: 8, max: 14 };
const PULSE_STUN_RANGE: TuningRange = { min: 3, max: 8 };
const PULSE_REVEAL_RANGE: TuningRange = { min: 1, max: 3 };

/** Band table (SPEC 03 §1.1). Out-of-band Hz values classify as `null`. */
export const FREQUENCY_BANDS: readonly BandDef[] = [
  { id: 'baja', minHz: 10, maxHz: 25, color: '#E8A33D', pattern: 'dashed' },
  { id: 'media', minHz: 30, maxHz: 60, color: '#45C8D8', pattern: 'dotted' },
  {
    id: 'alta',
    minHz: 70,
    maxHz: 120,
    color: '#C84B5A',
    colorAlt: '#8A4BC8',
    pattern: 'double',
  },
] as const;

/** HUD / visual color of a band (SPEC 03 §1.1). Fallback: first band color. */
export function bandColor(band: Band): string {
  const def = FREQUENCY_BANDS.find((entry) => entry.id === band);
  return def?.color ?? FREQUENCY_BANDS[0].color;
}

/**
 * Color of SPECIAL samples (SPEC 03 §1.2): the 0 Hz braking sample (RF-017)
 * and out-of-band values render in WHITE — they belong to no band and the
 * single chromatic source reserves white for them.
 */
export const SPECIAL_SAMPLE_COLOR = '#FFFFFF';

/**
 * Visual color of a sample band, `null` = special sample (SPEC 03 §1.2):
 * 0 Hz / out-of-band samples render in white instead of a band color.
 */
export function sampleBandColor(band: Band | null): string {
  return band === null ? SPECIAL_SAMPLE_COLOR : bandColor(band);
}

/**
 * Colorblind pattern of a sample band; special samples (`null`, SPEC 03
 * §1.2) belong to no band and carry no pattern.
 */
export function sampleBandPattern(band: Band | null): BandPattern | null {
  return band === null ? null : bandPattern(band);
}

/** Secondary color of a band (SPEC 03 §1.1 `alta` gradient). Falls back to `color`. */
export function bandColorAlt(band: Band): string {
  const def = FREQUENCY_BANDS.find((entry) => entry.id === band);
  return def?.colorAlt ?? bandColor(band);
}

/**
 * Colorblind pattern of a band (SPEC 04 §6). Fallback: first band's pattern.
 */
export function bandPattern(band: Band): BandPattern {
  const def = FREQUENCY_BANDS.find((entry) => entry.id === band);
  return def?.pattern ?? FREQUENCY_BANDS[0].pattern;
}

/**
 * Absorber mode (SPEC 03 §3.1). Channeling is cancellable at any moment
 * without cost (movement / range loss / emitter stopping mid-channel).
 */
export const ABSORB_CONFIG = {
  /** Raycast reach in m (range 8–16). */
  range: 12,
  /** Channeling duration in s (range 0.5–1.5). */
  channelDuration: 0.8,
  /** Aim angular tolerance in degrees (range 4–10). */
  aimToleranceDeg: 6,
} as const;

/** Inject mode (SPEC 03 §3.2). */
export const INJECT_CONFIG = {
  /** Raycast reach in m (range 8–16). */
  range: 12,
  /** Cast time in s (range 0.2–0.6). */
  castTime: 0.3,
  /** Cooldown after a successful injection, in s (range 0.3–1.0). */
  cooldown: 0.5,
} as const;

/**
 * Resonance Pulse (SPEC 03 §3.4). `stunDuration` is the automaton lock
 * duration; the pulse NEVER touches Diapasón slots (SPEC 03 §7 case 4).
 */
export const PULSE_CONFIG = {
  /** Hold time to charge the pulse, in s (fixed by spec: 0.6 s). */
  holdTime: 0.6,
  /** Stability cost (range 15–35). */
  cost: 25,
  /** Hemisphere radius in m (range 8–14). */
  radius: 10,
  /** Automaton paralysis (lock) duration in s (range 3–8). */
  stunDuration: 5,
  /** Dense fog dissipation duration in s (range 5–12). */
  fogDissipation: 8,
  /** Internal recharge after a pulse, in s (range 1–4). */
  internalCooldown: 2,
  /**
   * Effect ④ (SPEC 03 §3.4 / issue #121): the pulse reveals the outline of
   * interactable mechanisms inside the radius for this long (game clock).
   */
  revealDuration: 1.5,
  /** Outline fade-out tail AFTER `revealDuration`, in s. */
  revealFade: 0.35,
} as const;

/**
 * Diapasón lock by the Vigía screech (SPEC 03 §3.2 `locked-diapason` /
 * §5 "Bloqueo"). While locked, injection is rejected; expiry is 5 s from the
 * unlock moment.
 */
export const LOCK_CONFIG = {
  /** Lock duration in s (range 3–8, mirrors the Vigía screech table). */
  duration: 5,
} as const;

/**
 * Aim-offset tunable for the reticle/aim ray (issue #178, not spec-normative):
 * with mouse gameplay input disabled the camera pitch sits at 0 and the raw
 * aim ray reads high (pivots at `PLAYER_CAMERA_CONFIG.targetHeight`), so lower
 * frequency nodes fall outside the aim cone. A small downward default pitch
 * lowers the ray; the DOM reticle mirrors it. This offset is a constant
 * resting bias — the pointer NEVER moves it (deliverable 3's mouse-driven
 * movement was reverted in deliverable 4, replaced by `RETICLE_MAGNET_CONFIG`).
 */
export const AIM_OFFSET_CONFIG = {
  /** Default downward aim pitch in rad (≈ 4°: reticle starts slightly below center). */
  defaultDownRad: 4 * (Math.PI / 180),
  /** Safety clamp for the resting offset, in rad each way. */
  maxRad: 30 * (Math.PI / 180),
} as const;

/**
 * Reticle magnet mode (issue #178 deliverable 4, modeled on the #163
 * interaction magnet): when the targeting system has a picked node, the
 * DOM reticle visually eases toward the node's projected screen position —
 * "attracted" feedback that helps players read where the acquisition cone
 * actually points. Pure presentation-feel tuning: it NEVER moves the aim
 * ray (the 6° cone, range, LOS and ranking are untouched) and its strength
 * eases to 0 with no target, off-screen or behind-camera nodes.
 */
export const RETICLE_MAGNET_CONFIG = {
  /**
   * Magnet envelope in rad from the aim ray (slightly larger than the 6°
   * acquisition cone): strength is 1 dead-on and smoothsteps to 0 here.
   * Beyond the cone no node is picked at all, so this mostly shapes how the
   * strength falls off across the inside of the cone.
   */
  snapRadiusRad: 8 * (Math.PI / 180),
  /** Exponential approach rate for the reticle glide (1/s of the remaining offset). */
  approachRate: 12,
  /** Strength above which the `reticle--magnet` visual class activates. */
  minStrength: 0.15,
} as const;

/**
 * Resonator (E14 / issue #15 part 1, SPEC 09 §N6): special receiver that
 * keeps a visible/audible ECHO after an accepted injection — the temporal
 * chain puzzle's diegetic timer. Duration is the 20 s base fixed by the
 * stage plan; Part 2's chain logic applies the Balanza ±10 % matrix on top
 * of this base (the floor from SPEC 05 §4.2 is never crossed below).
 */
export const RESONATOR_CONFIG = {
  /** Echo duration in s (stage plan base: 20; Balanza adjusts ±10 %). */
  echoDurationS: 20,
  /** Echo ring visual: outer scale the decaying ring grows to. */
  ringMaxScale: 2.4,
  /** Echo ring visual: emissive intensity at echo start. */
  ringStartIntensity: 1.4,
  /** Echo ring visual: emissive intensity just before expiry. */
  ringEndIntensity: 0.12,
  /** Echo sustained tone overall gain (quieter than stings: it lasts 20 s). */
  echoToneGain: 0.35,
  /** Echo sustained tone attack (fade-in) in s. */
  echoToneAttackS: 0.15,
  /** Echo sustained tone release (fade-out tail) in s. */
  echoToneReleaseS: 1.5,
} as const;

/**
 * Resonance chain (E14 / issue #15 part 2, SPEC 09 §N6): the acoustic chain
 * puzzle tunables. The echo window itself lives in `RESONATOR_CONFIG`
 * (20 s base); the Balanza `timer-window` matrix (SPEC 05 §4.2, ×0.9
 * cristal / ×1.1 hierro) scales it, NEVER below `timerWindowFloorS` — the
 * spec's guaranteed minimum solvable window (issue #15 risk: timer fairness).
 */
export const RESONANCE_CHAIN_CONFIG = {
  /** Floor in s for the Balanza-scaled chain window (SPEC 05 §4.2): 20 × 0.9. */
  timerWindowFloorS: 18,
} as const;

/**
 * Dual-window gate (E14 / issue #15 part 4, SPEC 09 §N6 `PUZ-06-C`): two
 * receivers (media + alta) share ONE acceptance window — the skill check
 * for slot switching (slot 3 unlocks at N5). The base window is generous
 * (the challenge is the switch + aim, not raw reflexes); the Balanza
 * `timer-window` matrix (SPEC 05 §4.2, ×0.9 cristal / ×1.1 hierro) scales
 * it, NEVER below `windowFloorS` — the guaranteed minimum solvable window
 * (same floor discipline as the chain, issue #15 risk: timer fairness).
 */
export const RESONANCE_DUAL_GATE_CONFIG = {
  /** Shared acceptance window in s (base; Balanza adjusts ±10 %). */
  windowBaseS: 5,
  /** Floor in s for the Balanza-scaled window (SPEC 05 §4.2): 5 × 0.9. */
  windowFloorS: 4.5,
} as const;

/** Diapasón slots (SPEC 03 §2). */
export const SLOT_CONFIG = {
  /** Total slots: `slot 0..2`. */
  count: 3,
  /**
   * Unlock rules: slot 0 available from N1; slot 1 unlocks after completing
   * N2; slot 2 after N5 (delivered diegetically in the Confitería del
   * Molino Aéreo).
   */
  unlockAtNode: ['N1', 'N2', 'N5'] as readonly string[],
} as const;

/**
 * Slot HUD labels (SPEC 03 §2 / §5 "Bloqueo") — resolved from the i18n
 * catalog (RF-109); the config API stays stable for its consumers.
 */
export const TOOL_HUD_LABELS = {
  /** Operation-mode labels, keyed by `ToolMode`. */
  modes: {
    absorb: t('tool.mode.absorb'),
    inject: t('tool.mode.inject'),
    invert: t('tool.mode.invert'),
    pulse: t('tool.mode.pulse'),
  },
  /** Locked slot caption + reason (`unlockAtNode` milestone, RF-019). */
  slotLocked: t('tool.slot.locked'),
  slotLockedReason: (milestone: string) => t('tool.slot.lockedReason', { milestone }),
  slotEmpty: t('tool.slot.empty'),
  /** Phase indicator captions (RF-018 slot icon). */
  phaseNormal: t('tool.phase.normal'),
  phaseInverted: t('tool.phase.inverted'),
  /** Channel progress caption (absorb / pulse hold). */
  channeling: t('tool.channeling'),
  /** Diapasón locked (Vigía screech) HUD caption. */
  lockLabel: t('tool.lock.label'),
  hzUnit: t('tool.hzUnit'),
} as const;

/** Aggregate frequency config, exported via the config barrel. */
export const FREQUENCY_CONFIG = {
  bands: FREQUENCY_BANDS,
  absorb: ABSORB_CONFIG,
  inject: INJECT_CONFIG,
  pulse: PULSE_CONFIG,
  lock: LOCK_CONFIG,
  slots: SLOT_CONFIG,
  resonator: RESONATOR_CONFIG,
  chain: RESONANCE_CHAIN_CONFIG,
  dualGate: RESONANCE_DUAL_GATE_CONFIG,
  aimOffset: AIM_OFFSET_CONFIG,
  magnet: RETICLE_MAGNET_CONFIG,
} as const;

/** Tuning ranges so dev overlays / tuning tools can validate against SPEC 03. */
export const FREQUENCY_SPEC_RANGES = {
  channelDuration: CHANNEL_DURATION_RANGE,
  absorbRange: ABSORB_RANGE_RANGE,
  aimTolerance: AIM_TOLERANCE_RANGE,
  injectCast: INJECT_CAST_RANGE,
  injectCooldown: INJECT_COOLDOWN_RANGE,
  pulseCost: PULSE_COST_RANGE,
  pulseRadius: PULSE_RADIUS_RANGE,
  pulseStun: PULSE_STUN_RANGE,
  pulseReveal: PULSE_REVEAL_RANGE,
} as const;

/**
 * Rejection feedback labels (SPEC 03 §3.2 / §5 "Rechazo") — resolved from
 * the i18n catalog (RF-109); the config API stays stable.
 */
export const REJECTION_REASON_LABELS: Record<string, string> = {
  'not-emitter': t('rejection.not-emitter'),
  'not-receptor': t('rejection.not-receptor'),
  'inactive-emitter': t('rejection.inactive-emitter'),
  busy: t('rejection.busy'),
  'band-mismatch': t('rejection.band-mismatch'),
  'out-of-range': t('rejection.out-of-range'),
  'empty-slot': t('rejection.empty-slot'),
  '0hz': t('rejection.0hz'),
  'invalid-frequency': t('rejection.invalid-frequency'),
  'locked-diapason': t('rejection.locked-diapason'),
  'insufficient-stability': t('rejection.insufficient-stability'),
  blocked: t('rejection.blocked'),
} as const;
