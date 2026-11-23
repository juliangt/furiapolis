/**
 * Audio tunables — SPEC 12 (audio procedural, RF-110…RF-115 start).
 *
 * All volume / synthesis numbers MUST live here; `core/audio` consumes this
 * config without hardcoding values (SPEC 12 §6: "Todo parámetro (ganancias,
 * filtros, alcance) en `audio.config.ts`").
 *
 * Hz→pitch mapping (SPEC 12 §2): the spec defines per-band harmonic
 * multipliers, not a single formula. Game frequencies are sub-audio
 * (10–25 Hz) or non-musical, so each band synthesizes a carrier in the
 * audible range at f×N while preserving the exact Hz ratio (two samples of
 * the same band with different Hz sound as different notes, RF-110):
 * - Baja  10–25  Hz → sine carrier at f×8 (80–200 Hz), AM tremolo at the
 *   real frequency f, sub oscillator at f×2 (§2 row 1).
 * - Media 30–60  Hz → triangle carrier at f×4 (120–240 Hz), slightly detuned
 *   copy (§2 row 2).
 * - Alta  70–120 Hz → sine carrier at f×8 (560–960 Hz) + harmonic at f×16
 *   mixed low (§2 row 3).
 *
 * Pure constants; no three.js / React / Rapier dependencies (core/config is
 * leaf-level).
 */

/** Mixer buses (SPEC 12 §1: Ambiente / Mecánica / UI → maestro → salida). */
export type AudioBusId = 'ambient' | 'mechanics' | 'ui';

/** Every configurable bus including the master (volume settings keys). */
export const AUDIO_BUS_IDS = ['ambient', 'mechanics', 'ui'] as const;

/** Default bus volumes, 0..1 (RF-113: per-bus volumes in settings). */
export const AUDIO_DEFAULT_VOLUMES: Record<AudioBusId | 'master', number> = {
  master: 0.8,
  ambient: 0.7,
  mechanics: 0.9,
  ui: 0.8,
};

/** Hard clamp applied to any volume value (settings sliders, math safety). */
export const AUDIO_VOLUME_CLAMP: { min: number; max: number } = { min: 0, max: 1 };

/** Per-band synthesis table (SPEC 12 §2). Distinct timbre per band. */
export interface BandToneDef {
  id: 'baja' | 'media' | 'alta';
  /** Carrier waveform (band timbre). */
  type: OscillatorType;
  /** Carrier frequency multiplier: carrierHz = f × this (see header mapping). */
  carrierMultiplier: number;
  /** Detune of a second carrier copy in cents (0 = no detune layer). */
  detuneCents: number;
  /** Extra harmonic as f × this mixed at `harmonicGain` (0 = none). */
  harmonicMultiplier: number;
  harmonicGain: number;
  /** AM tremolo rate multiplier (AM at the real f) and depth, 0 = none. */
  amMultiplier: number;
  amDepth: number;
  /** Base lowpass cutoff in Hz (inverted phase darkens it by −200, §2). */
  filterHz: number;
  /** Relative gain so the three bands sit at a similar loudness. */
  gain: number;
}

export const BAND_TONES: Record<'baja' | 'media' | 'alta', BandToneDef> = {
  // §2 row 1: "Seno en f×8 con AM a la frecuencia real f + sub en f×2".
  baja: {
    id: 'baja',
    type: 'sine',
    carrierMultiplier: 8,
    detuneCents: 0,
    harmonicMultiplier: 2, // sub at f×2
    harmonicGain: 0.4,
    amMultiplier: 1, // tremolo at the real frequency
    amDepth: 0.6,
    filterHz: 900,
    gain: 0.9,
  },
  // §2 row 2: "Triangular en f×4 con leve detune".
  media: {
    id: 'media',
    type: 'triangle',
    carrierMultiplier: 4,
    detuneCents: 8,
    harmonicMultiplier: 0,
    harmonicGain: 0,
    amMultiplier: 0,
    amDepth: 0,
    filterHz: 1400,
    gain: 0.7,
  },
  // §2 row 3: "Seno f×8 + armónico f×16 bajo en volumen".
  alta: {
    id: 'alta',
    type: 'sine',
    carrierMultiplier: 8,
    detuneCents: 0,
    harmonicMultiplier: 16,
    harmonicGain: 0.25,
    amMultiplier: 0,
    amDepth: 0,
    filterHz: 2400,
    gain: 0.6,
  },
} as const;

/** Tone envelope defaults (seconds) for sustained band tones. */
export const TONE_ENVELOPE = { attackS: 0.02, releaseS: 0.12 } as const;

/** Absorb channel loop tick (progress-pitched blip, cheap v0 substitute). */
export const CHANNEL_TICK_CONFIG = {
  /** Minimum seconds between ticks (throttle; ~11 ticks per 0.8 s channel). */
  intervalS: 0.07,
  /** Tick duration. */
  durationS: 0.05,
  /** Carrier multiplier range as progress goes 0 → 1 (pitched rise). */
  carrierMultiplierStart: 8,
  carrierMultiplierEnd: 12,
  gain: 0.35,
} as const;

/** Tool sting specs (SPEC 12 §5 subset realized in v0). */
export const STING_CONFIG = {
  /** Injection accepted: dry attack + rising resolve (root → fifth). */
  injectSuccess: { durationS: 0.25, fifthRatio: 1.5, gain: 0.7 } as const,
  /** Rejection: two detuned dissonant sines, 0.3 s (§5 "Rechazo"). */
  injectRejected: { durationS: 0.3, detuneHz: 12, baseHz: 220, gain: 0.5 } as const,
  /** Invert toggle: very short phase-flip blip at the slot's tone. */
  invertBlip: { durationS: 0.1, gain: 0.5 } as const,
  /** Resonance pulse: low boom with pitch drop 120 → 40 Hz. */
  pulseBoom: { durationS: 0.8, startHz: 120, endHz: 40, gain: 1 } as const,
  /** Capture completed: brief band chord (root + fifth of the harmonics, §5). */
  captureCompleted: { durationS: 0.35, fifthRatio: 1.5, gain: 0.6 } as const,
} as const;

/** Aggregate audio config, exported via the config barrel. */
export const AUDIO_CONFIG = {
  defaultVolumes: AUDIO_DEFAULT_VOLUMES,
  volumeClamp: AUDIO_VOLUME_CLAMP,
  bandTones: BAND_TONES,
  envelope: TONE_ENVELOPE,
  channelTick: CHANNEL_TICK_CONFIG,
  stings: STING_CONFIG,
} as const;
