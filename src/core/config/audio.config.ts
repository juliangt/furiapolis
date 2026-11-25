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

/**
 * Heartbeat (SPEC 05 §1.2 feedback, E05 part 3): synthesized lub-dub on the
 * AMBIENT bus — it is a continuous body-state cue, not a tool/UI action.
 * The base 60 bpm at FULL Stability stays audible but subtle (baseIntensity),
 * per SPEC 05 §1 ("60 ppm con estabilidad plena"), and the loudness follows
 * the feedback curve's vignette intensity as it rises toward Desynchronization.
 */
export const HEARTBEAT_CONFIG = {
  /** Bus the heartbeat plays on. */
  bus: 'ambient' as const,
  /** Scheduler poll interval in ms (beat lookahead granularity). */
  schedulerIntervalMs: 25,
  /** Lub-dub gap as a fraction of the beat period. */
  dubSpacingFraction: 0.28,
  /** Loudness at tier 0 (base 60 bpm, full Stability) — deliberately faint. */
  baseIntensity: 0.06,
  /** Loudness at tier 3 bottom (0 Stability). */
  maxIntensity: 1,
  /** "Lub" thump: sine with a fast pitch drop (first, stronger beat). */
  lub: { durationS: 0.12, startHz: 68, endHz: 48, attackS: 0.005, releaseS: 0.07, filterHz: 220, gain: 0.9 } as const,
  /** "Dub" thump: same timbre, slightly lower and softer. */
  dub: { durationS: 0.1, startHz: 60, endHz: 42, attackS: 0.005, releaseS: 0.06, filterHz: 220, gain: 0.6 } as const,
  /** Irregular heartbeat (last tier): relative lub-dub spacing jitter range. */
  irregularSpacingJitter: { min: 0.75, max: 1.25 } as const,
  /** Irregular heartbeat: relative beat-period jitter range. */
  irregularPeriodJitter: { min: 0.9, max: 1.1 } as const,
} as const;

/**
 * World emitters (RF-116, SPEC 12 §2 "Emisores en el mundo" / §6): every
 * ACTIVE emitter of the frequency node registry sounds continuously with
 * distance attenuation and stereo panning relative to the listener
 * (camera). Nearest-N wins the cap, so dense levels never exceed
 * `audibleCap` spatial voices.
 */
export const SPATIAL_EMITTERS_CONFIG = {
  /** Bus the spatial emitter voices play on (diegetic world sound). */
  bus: 'ambient' as const,
  /** Maximum simultaneously audible emitters (perf cap, SPEC 12 §6). */
  audibleCap: 4,
  /** Audible range in m: beyond this an emitter contributes nothing. */
  rangeM: 25,
  /**
   * Distance attenuation exponent: gain = (1 − d/range)^exponent. An
   * exponent of 2 approximates the logarithmic loudness fall of SPEC 12 §2
   * (perceptual loudness drops faster than linear distance).
   */
  rolloffExponent: 2,
  /** Extra loudness factor so one nearby emitter reads clearly. */
  masterGain: 0.5,
  /** Gain / pan smoothing time constant in s (click-free updates). */
  smoothingS: 0.08,
  /** Release tail in s after an emitter drops out of the audible set. */
  releaseTailS: 0.2,
  /** Distances under this (m) are treated as "at the emitter" (full gain). */
  minDistanceM: 0.5,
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
  /**
   * "Desarme armónico" placeholder sting (SPEC 05 §1.3, E05 part 3): a
   * detuned pair sliding down — harmonic collapse. The final Desynchronization
   * screen sound lands in E19; this stays the disarm-effect audio mark.
   */
  harmonicDisarm: { durationS: 0.6, startHz: 220, endHz: 90, detuneHz: 9, gain: 0.8 } as const,
  /**
   * Calibration Station "señal única de audio (campana grave)" (SPEC 05 §2,
   * issue #6 part 4): a low bell struck when the station restores Stability.
   * Inharmonic partials (bell-ish ratios above the fundamental) with a long
   * decay, played on the mechanics bus.
   */
  calibrationBell: {
    durationS: 1.4,
    baseHz: 110,
    /** Inharmonic partial ratios (near 2.0 / 2.7 / 4.1 — stretched, bell-like). */
    partialRatios: [1, 2.02, 2.71, 4.09],
    gain: 0.7,
  } as const,
  /**
   * Watcher shriek (SPEC 07 §1, E09 part 4): a harsh metallic cry — two
   * detuned saw voices gliding UP (the opposite contour of every other
   * sting reads as an alarm, not a resolution), bright lowpass. Placeholder
   * procedural sting; the definitive sample lands in E19.
   */
  watcherShriek: {
    durationS: 0.9,
    startHz: 620,
    endHz: 1180,
    detuneHz: 18,
    filterHz: 2600,
    gain: 0.7,
  } as const,
  /**
   * Resonance chain (E14 / issue #15 part 2, SPEC 09 §N6) — diegetic
   * feedback for the star mechanic (no HUD copy; the sound IS the message):
   * - `chainProgress`: a soft short blip per correct-order echo; the
   *   conductor's growing sense of "the chord builds" comes from each
   *   resonator's own sustained echo tone stacking (part 1) plus this mark.
   * - `chainReset`: the WRONG-ORDER / timeout soft reset — a dissonant
   *   detuned pair sliding down (same family as `harmonicDisarm`, darker
   *   and shorter). Non-punitive: it informs, it never damages.
   * - `chainOpen`: the acoustic door resolving open — a rising consonant
   *   triad (the chain "agrees"), played once on `chain:success`.
   */
  chainProgress: { durationS: 0.22, baseHz: 520, gain: 0.35 } as const,
  chainReset: { durationS: 0.5, startHz: 200, endHz: 80, detuneHz: 14, gain: 0.65 } as const,
  chainOpen: {
    durationS: 1.1,
    /** Rising major-triad ratios over the base (consonant resolve). */
    ratios: [1, 1.25, 1.5, 2],
    baseHz: 220,
    gain: 0.55,
  } as const,
  /**
   * Dual-window gate (E14 / issue #15 part 4, SPEC 09 §N6 `PUZ-06-C`) —
   * diegetic feedback for the skill check (no HUD copy):
   * - `dualGateProgress`: a soft blip when the FIRST injection opens the
   *   shared window — "the interval started, bring the other band".
   * - `dualGateReset`: the near-miss sting — a WIDER dissonance than the
   *   chain reset (a tritone-flavored detune) so "you were close but the
   *   pair clashed" reads without punishing (no damage, no checkpoint loss).
   * - `dualGateOpen`: the two-band CONFIRM — a consonant dyad (media + alta
   *   agreeing) struck once on `gate:dual-success`. Two voices, not four:
   *   the puzzle is exactly a pair, so the resolve is a pair.
   */
  dualGateProgress: { durationS: 0.22, baseHz: 520, gain: 0.35 } as const,
  dualGateReset: { durationS: 0.5, startHz: 240, endHz: 90, detuneHz: 26, gain: 0.6 } as const,
  dualGateOpen: {
    durationS: 1.0,
    /** Consonant dyad ratios over the base (fifth + octave = the pair agrees). */
    ratios: [1, 1.5, 2],
    baseHz: 260,
    gain: 0.55,
  } as const,
} as const;

/**
 * Character voice signatures (SPEC 10 §1.1 rule D-12, issue #41 part 4):
 * a short synthetic murmur runs under each displayed dialogue line — no
 * recorded voices, ever. One timbre per diegetic channel, loosely synced to
 * the line's RF-093 display duration (syllable count grows with text
 * length; the prosody contour is seeded deterministically from the beat id
 * so the same line always "speaks" the same way).
 *
 * All murmur voices go through `engine.playTone` on the AMBIENT bus (they
 * are diegetic world voices, not UI actions), so gesture gating, bus
 * volumes and no-op degradation apply unchanged — muting the ambient bus
 * (or the master) fully silences the characters.
 */
export const VOICE_MURMUR_CONFIG = {
  /** Bus the murmur voices play on (diegetic world sound). */
  bus: 'ambient' as const,
  /** Syllable metering (loose prosody sync with the line length). */
  syllable: {
    /** Rough characters of text per spoken syllable. */
    charsPerSyllable: 6,
    /** Never fewer syllables than this (short lines still "breathe"). */
    minCount: 3,
    /** Never more than this (long lines cap the chatter). */
    maxCount: 14,
    /** Fraction of the line's display time the murmur actually spans. */
    spanFraction: 0.6,
    /** Per-syllable duration range in seconds (deterministic jitter). */
    durationS: { min: 0.08, max: 0.14 } as const,
  },
  /** Per-channel timbre signatures (SPEC 10 §1.1: grave Vance, warm Clara). */
  channels: {
    // Warm, direct guide: soft triangle near speech pitch with a faint
    // octave partial and a gentle lowpass — "brass tube radio" warmth.
    'clara-tube': {
      baseHz: 196,
      type: 'triangle' as const,
      harmonicRatio: 2,
      harmonicGain: 0.25,
      /** Pitch contour range around baseHz (deterministic per syllable). */
      contourFraction: 0.14,
      filterHz: 1100,
      gain: 0.32,
    },
    // Cold bureaucratic liturgy: low sawtooth grumble through a dark
    // lowpass — big monochrome screen rumble, barely melodic.
    'vance-screen': {
      baseHz: 92,
      type: 'sawtooth' as const,
      harmonicRatio: 0,
      harmonicGain: 0,
      contourFraction: 0.08,
      filterHz: 340,
      gain: 0.3,
    },
    // Obsessive grandiloquence: nasal square mid-range, tighter contour,
    // bandpass-ish lowpass — lab speaker with filtered regret.
    'varga-speaker': {
      baseHz: 139,
      type: 'square' as const,
      harmonicRatio: 0,
      harmonicGain: 0,
      contourFraction: 0.11,
      filterHz: 620,
      gain: 0.26,
    },
  },
} as const;

/** Aggregate audio config, exported via the config barrel. */
export const AUDIO_CONFIG = {
  defaultVolumes: AUDIO_DEFAULT_VOLUMES,
  volumeClamp: AUDIO_VOLUME_CLAMP,
  bandTones: BAND_TONES,
  envelope: TONE_ENVELOPE,
  channelTick: CHANNEL_TICK_CONFIG,
  heartbeat: HEARTBEAT_CONFIG,
  stings: STING_CONFIG,
  voiceMurmur: VOICE_MURMUR_CONFIG,
  spatialEmitters: SPATIAL_EMITTERS_CONFIG,
} as const;
