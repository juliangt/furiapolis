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

/**
 * Default MUSIC volume (issue #181): the tango porteño layer starts OFF —
 * the player only hears it after explicitly raising the music slider in
 * settings. Separate from the ambient bus so muting music never silences
 * diegetic ambience.
 */
export const AUDIO_MUSIC_DEFAULT_VOLUME = 0;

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

/**
 * Voice budget (SPEC 12 §6, E18 task 5): hard cap of simultaneous synthesis
 * voices. A "voice" = one entry of a `ToneSpec`/`SustainedVoiceSpec` `voices`
 * array (sustained emitters and ambience layers count all their voices;
 * one-shots count theirs for their whole duration). When a new voice needs
 * budget that is occupied, the engine steals the LOWEST-priority voices
 * first (oldest first within a tier); same-or-higher priority is never
 * stolen — an allocation that cannot fit even after evicting every
 * strictly-lower-priority voice is dropped.
 */
export const VOICE_BUDGET_CONFIG = {
  /** Simultaneous-voice hard cap (SPEC 12 §6: "Límite de 24 voces"). */
  maxVoices: 24,
} as const;

/**
 * Bus-volume smoothing time constant in s for `setTargetAtTime` (click-free
 * settings changes, RF-113). Short enough to feel instant on a slider,
 * long enough that no sample discontinuity is scheduled.
 */
export const AUDIO_VOLUME_SMOOTHING_S = 0.05;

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
  /**
   * Turret stop ("detención de torreta", SPEC 12 §5, E18 task 3): the ENM-03
   * motor winding down when an absorb freezes it (RF-063) — a saw carrier at
   * the motor's media carrier (~48 Hz × 4) gliding DOWN with a dark lowpass,
   * plus a low sine sub. Plays once on the `turret:frozen` edge.
   */
  turretStop: {
    durationS: 1.2,
    startHz: 192,
    endHz: 52,
    subHz: 48,
    filterHz: 800,
    gain: 0.65,
  } as const,
  /**
   * Balanza confirmed ("Balanza confirmada", SPEC 12 §5, E18 task 3): a
   * pressure-air burst (engine noise voice, no sample) with a metallic
   * double-clack read — two close inharmonic sine pairs whose beating
   * interleaves like two clacks. Once per `balance:decision-confirmed`.
   */
  balanceConfirmed: {
    durationS: 0.5,
    /** Inharmonic clack partial ratios over the clack base. */
    clackRatios: [1, 2.71, 1.13, 3.07],
    clackBaseHz: 420,
    noiseGain: 0.5,
    filterHz: 3200,
    gain: 0.6,
  } as const,
  /**
   * Armonía Cero (SPEC 12 §5, E18 task 3): 1 s of TRUE silence (engine-level
   * `delayS` — no nodes sound) and then a pure major chord in 220 Hz, struck
   * once on `boss:defeated`. The resolution after the whole game's detuning.
   */
  harmonyZero: {
    /** Silence before the chord (SPEC §5: "silencio de 1 s"). */
    delayS: 1.0,
    durationS: 2.5,
    baseHz: 220,
    /** Pure major triad + octave (just intonation — "puro"). */
    ratios: [1, 1.25, 1.5, 2],
    gain: 0.6,
  } as const,
  /**
   * Diapasón lock ("Bloqueo del Diapasón", SPEC 12 §5, E18 task 3): a short
   * metallic noise burst with one inharmonic partial — the tuning fork
   * seizing. Once per `tool:locked`.
   */
  diapasonLock: {
    durationS: 0.18,
    /** Inharmonic partial above the burst (metallic color, near the 2.71 bell ratio). */
    partialHz: 1180,
    filterHz: 1600,
    gain: 0.55,
  } as const,
  /**
   * Diapasón unlock ("Desbloqueo del Diapasón", SPEC 12 §5, E18 task 3): a
   * tiny release click — a short sine tick gliding slightly down, a fraction
   * of the lock's length so lock/unlock read as engage/release. Once per
   * `tool:unlocked`.
   */
  diapasonUnlock: {
    durationS: 0.08,
    startHz: 700,
    endHz: 620,
    gain: 0.45,
  } as const,
} as const;

/**
 * Locomotion audio (issue #188): procedural footstep / jump / landing cues
 * wired to the `player:footstep` / `player:jumped` / `player:landed` bus
 * events. All synthesis parameters for the `core/audio` tone builders live
 * here (config stays leaf-level; `core/audio` reads, never writes).
 */
export const LOCOMOTION_AUDIO_CONFIG = {
  /**
   * Footsteps (stride-distance cadence): one cue per footfall, detected by
   * traveled distance so the cadence stays locked to the feet at any
   * playback speed.
   */
  footstep: {
    /**
     * Distance per footfall while WALKING, in m (tuning 0.7–1.0): at walk
     * cruise 3.2 m/s this is ~3.6 steps/s.
     */
    strideWalkM: 0.9,
    /**
     * Distance per footfall while RUNNING, in m (tuning 1.1–1.6): at run
     * cruise 6.0 m/s this is ~4.3 steps/s — faster but longer strides.
     */
    strideRunM: 1.4,
    /**
     * Minimum ground speed (m/s) for a step to count: below this the player
     * is idle shuffling / pushing against a wall and no cue plays.
     */
    minSpeedMps: 0.5,
    /** Dry footstep on a hard surface (metal walkway / stone): noise heel + low thump. */
    walk: { durationS: 0.12, thumpHz: 95, thumpEndHz: 55, noiseGain: 0.4, filterHz: 900, gain: 0.35 } as const,
    /** Running footstep: heavier, lower, louder than the walk step. */
    run: { durationS: 0.14, thumpHz: 75, thumpEndHz: 42, noiseGain: 0.5, filterHz: 1100, gain: 0.5 } as const,
    /** Wading footstep (SPEC 09 §N4 water rule): splash-dominant, brighter, wetter tail. */
    wade: { durationS: 0.3, thumpHz: 120, thumpEndHz: 70, noiseGain: 0.85, filterHz: 1800, gain: 0.45 } as const,
  },
  /** Jump takeoff: a short filtered scuff with a rising thump — effort, not a sting. */
  jump: { durationS: 0.18, startHz: 95, endHz: 150, noiseGain: 0.35, filterHz: 1400, gain: 0.4 } as const,
  /**
   * Landing: a low thump whose loudness scales with the fall impact (0..1,
   * normalized against `terminalFallRefMps`).
   */
  land: {
    durationS: 0.32,
    startHz: 130,
    endHz: 50,
    noiseGain: 0.5,
    filterHz: 800,
    gain: 0.7,
    /**
     * Vertical fall speed (m/s) that maps to impact 1.0 — the controller's
     * terminal fall speed (JUMP_CONFIG.terminalFallSpeedMps).
     */
    terminalFallRefMps: 30,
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

// ---------------------------------------------------------------------------
// Stratum ambiences (SPEC 12 §3, D-16 — E18 task 2, issue #19)
// ---------------------------------------------------------------------------

/**
 * Canonical stratum ids (SPEC 12 §3). `levels.config.ts` declares the SAME
 * union as `StratumId` — the two must stay in sync (the ambience preset
 * table is keyed by it). N1/N2 → `abisal`, N3/N4 → `portuario`,
 * N5/N6 → `civico`, N7/N8 → `celeste`.
 */
export type AmbienceStratumId = 'abisal' | 'portuario' | 'civico' | 'celeste';

/**
 * One continuous drone layer of an ambience preset. Rendered by the engine
 * as a SUSTAINED voice (same node family as the spatial emitters, ambient
 * bus, no pan) whose gain the crossfade ramps over `crossfadeS`.
 *
 * `type: 'noise'` renders a looping brown-noise buffer (engine-generated,
 * zero samples shipped) through the layer lowpass — the spec's filtered
 * noise textures (SPEC 12 §3 "ruido marrón/rosa", "viento") without any
 * audio files (RF-115 budget).
 */
export interface AmbienceLayerDef {
  /** Stable layer id — engine voice key is `ambience:<id>`. */
  id: string;
  /** Steady-state layer loudness (the crossfade target gain). */
  gain: number;
  voices: Array<{
    type: OscillatorType | 'noise';
    /** Oscillator frequency in Hz (ignored for noise). */
    freqHz?: number;
    /** Voice gain relative to the layer. */
    gain: number;
    /** Detune in cents (second carrier copy). */
    detuneCents?: number;
    /** AM tremolo rate in Hz + depth 0..1 (turbine rumble, wind gusts). */
    amHz?: number;
    amDepth?: number;
  }>;
  /** Static lowpass in Hz (noise color / drone darkness). */
  filterHz?: number;
}

/**
 * One procedural timed event: a one-shot spec (same shape as `ToneSpec`)
 * re-fired at random intervals in `[minIntervalS, maxIntervalS)`. Pure
 * data — the scheduler jitters only the interval and the gain.
 */
export interface AmbienceEventDef {
  /** Stable event id (diagnostics / tests). */
  id: string;
  minIntervalS: number;
  maxIntervalS: number;
  /** Loudness jitter range (multiplied over `spec.gain` per occurrence). */
  gainJitter?: { min: number; max: number };
  /** One-shot spec: voices + envelope + optional lowpass. */
  spec: {
    durationS: number;
    attackS: number;
    releaseS: number;
    filterHz?: number;
    gain: number;
    voices: Array<{
      type: OscillatorType | 'noise';
      freqHz?: number;
      gain: number;
      detuneCents?: number;
      glideToHz?: number;
      amHz?: number;
      amDepth?: number;
    }>;
  };
}

/** Stratum ambience presets (SPEC 12 §3, D-16). */
export const AMBIENCE_CONFIG = {
  /** Bus every ambience voice and event plays on. */
  bus: 'ambient' as const,
  /**
   * Stratum crossfade in s (SPEC 12 §3: "crossfade de 3 s"). Engine gain
   * ramps use a `setTargetAtTime` time constant of crossfade/3, which
   * reaches ~95% of the target at exactly `crossfadeS` — click-free by
   * construction (no discontinuities, only exponential approaches).
   */
  crossfadeS: 3,
  /** Event scheduler poll interval in ms (heartbeat-scheduler precedent). */
  schedulerIntervalMs: 250,
  /**
   * Resonance Pulse ambience duck (SPEC 12 §3, RF-114: the pulse "silences
   * the ambience 0.5 s (suction) before the low hit"). The duck starts when
   * the pulse charge starts (`toolStore.pulseCharge` active edge): ambience
   * ramps to zero over `rampInS`, holds full silence for `silenceS` and ramps
   * back over `rampOutS` right after the hit. `rampInS + silenceS` equals
   * the pulse charge hold time (0.6 s, `PULSE_CONFIG.holdTime`), so the
   * 0.5 s of silence ends exactly on the boom.
   */
  pulseDuck: {
    /** Suction ramp-in to zero (s). */
    rampInS: 0.1,
    /** Full silence immediately before the hit (s) — fixed by spec. */
    silenceS: 0.5,
    /** Restore ramp back to the stratum gains after the hit (s). */
    rampOutS: 1.5,
  },

  /** Abisal (N1, N2): subterranean vaults — dark filtered noise + turbine
   * rumble; steam bursts, metal drips, distant shift bells. */
  abisal: {
    layers: [
      {
        id: 'abisal-noise',
        gain: 0.4,
        filterHz: 110,
        voices: [{ type: 'noise', freqHz: 0, gain: 1 }],
      },
      {
        id: 'abisal-turbine',
        gain: 0.35,
        filterHz: 300,
        voices: [
          { type: 'sine', freqHz: 55, gain: 1, amHz: 0.4, amDepth: 0.5 },
          { type: 'sine', freqHz: 110, gain: 0.3 },
        ],
      },
    ],
    events: [
      {
        id: 'steam-burst',
        minIntervalS: 6,
        maxIntervalS: 13,
        gainJitter: { min: 0.5, max: 1 },
        spec: {
          durationS: 1.1,
          attackS: 0.18,
          releaseS: 0.7,
          filterHz: 900,
          gain: 0.35,
          voices: [{ type: 'noise', freqHz: 0, gain: 1 }],
        },
      },
      {
        id: 'metal-drip',
        minIntervalS: 2.5,
        maxIntervalS: 7,
        gainJitter: { min: 0.4, max: 1 },
        spec: {
          durationS: 0.22,
          attackS: 0.005,
          releaseS: 0.18,
          filterHz: 1400,
          gain: 0.28,
          voices: [{ type: 'sine', freqHz: 920, gain: 1, glideToHz: 340 }],
        },
      },
      {
        id: 'shift-bell',
        minIntervalS: 22,
        maxIntervalS: 44,
        spec: {
          durationS: 1.6,
          attackS: 0.01,
          releaseS: 1.4,
          filterHz: 700,
          gain: 0.16,
          voices: [
            { type: 'sine', freqHz: 208, gain: 1 },
            { type: 'sine', freqHz: 313, gain: 0.4 },
          ],
        },
      },
    ],
  },

  /** Portuario (N3, N4): wet dock exterior — hissing rain bed + foghorn
   * drone; rain showers, horns, crane chains, rail clicks. */
  portuario: {
    layers: [
      {
        id: 'portuario-rain',
        gain: 0.3,
        filterHz: 4200,
        voices: [
          { type: 'noise', freqHz: 0, gain: 1, amHz: 0.25, amDepth: 0.35 },
        ],
      },
      {
        id: 'portuario-foghorn',
        gain: 0.28,
        filterHz: 400,
        voices: [{ type: 'sine', freqHz: 110, gain: 1, amHz: 0.12, amDepth: 0.55 }],
      },
    ],
    events: [
      {
        id: 'rain-shower',
        minIntervalS: 5,
        maxIntervalS: 11,
        gainJitter: { min: 0.5, max: 1.1 },
        spec: {
          durationS: 2.2,
          attackS: 0.6,
          releaseS: 1.2,
          filterHz: 3000,
          gain: 0.3,
          voices: [{ type: 'noise', freqHz: 0, gain: 1 }],
        },
      },
      {
        id: 'horn',
        minIntervalS: 17,
        maxIntervalS: 34,
        spec: {
          durationS: 1.9,
          attackS: 0.25,
          releaseS: 1.2,
          filterHz: 320,
          gain: 0.4,
          voices: [
            { type: 'sine', freqHz: 82, gain: 1 },
            { type: 'sine', freqHz: 164, gain: 0.3 },
          ],
        },
      },
      {
        id: 'crane-chain',
        minIntervalS: 9,
        maxIntervalS: 21,
        gainJitter: { min: 0.5, max: 1 },
        spec: {
          durationS: 0.5,
          attackS: 0.01,
          releaseS: 0.4,
          filterHz: 1100,
          gain: 0.3,
          voices: [
            { type: 'square', freqHz: 145, gain: 1, glideToHz: 92 },
            { type: 'square', freqHz: 151, gain: 0.7, glideToHz: 97 },
          ],
        },
      },
      {
        id: 'rail-click',
        minIntervalS: 6,
        maxIntervalS: 15,
        gainJitter: { min: 0.4, max: 1 },
        spec: {
          durationS: 0.09,
          attackS: 0.004,
          releaseS: 0.07,
          filterHz: 2200,
          gain: 0.24,
          voices: [{ type: 'triangle', freqHz: 680, gain: 1 }],
        },
      },
    ],
  },

  /** Cívico (N5, N6): monumental civic avenue + auditorium — medium drone +
   * 50 Hz electrical murmur with harmonics; streetlamp swells, trams,
   * gallery echoes, spotlight sweeps. */
  civico: {
    layers: [
      {
        id: 'civico-drone',
        gain: 0.22,
        filterHz: 500,
        voices: [
          { type: 'triangle', freqHz: 98, gain: 1 },
          { type: 'triangle', freqHz: 100, gain: 0.6, detuneCents: 8 },
        ],
      },
      {
        id: 'civico-murmur',
        gain: 0.26,
        filterHz: 260,
        voices: [
          { type: 'sine', freqHz: 50, gain: 1 },
          { type: 'sine', freqHz: 100, gain: 0.35 },
          { type: 'sine', freqHz: 150, gain: 0.15, amHz: 0.3, amDepth: 0.5 },
        ],
      },
    ],
    events: [
      {
        id: 'streetlamp-swell',
        minIntervalS: 11,
        maxIntervalS: 24,
        spec: {
          durationS: 2.4,
          attackS: 1.0,
          releaseS: 1.2,
          filterHz: 480,
          gain: 0.24,
          voices: [{ type: 'sine', freqHz: 100, gain: 1 }],
        },
      },
      {
        id: 'tram-pass',
        minIntervalS: 14,
        maxIntervalS: 30,
        gainJitter: { min: 0.6, max: 1 },
        spec: {
          durationS: 2.8,
          attackS: 0.9,
          releaseS: 1.4,
          filterHz: 620,
          gain: 0.3,
          voices: [{ type: 'sawtooth', freqHz: 175, gain: 1, glideToHz: 118 }],
        },
      },
      {
        id: 'gallery-echo',
        minIntervalS: 8,
        maxIntervalS: 18,
        gainJitter: { min: 0.4, max: 0.9 },
        spec: {
          durationS: 0.9,
          attackS: 0.02,
          releaseS: 0.8,
          filterHz: 1300,
          gain: 0.2,
          voices: [{ type: 'triangle', freqHz: 322, gain: 1, glideToHz: 296 }],
        },
      },
      {
        id: 'spotlight-sweep',
        minIntervalS: 10,
        maxIntervalS: 22,
        spec: {
          durationS: 1.6,
          attackS: 0.7,
          releaseS: 0.8,
          filterHz: 900,
          gain: 0.18,
          voices: [{ type: 'triangle', freqHz: 402, gain: 1, glideToHz: 254 }],
        },
      },
    ],
  },

  /** Celeste (N7, N8): dome top — gusting wind (noise, slow tremolo) over a
   * faint tense sub; thunder, coil sparks, the Heart's distant beat. */
  celeste: {
    layers: [
      {
        id: 'celeste-wind',
        gain: 0.34,
        filterHz: 650,
        voices: [{ type: 'noise', freqHz: 0, gain: 1, amHz: 0.1, amDepth: 0.7 }],
      },
      {
        id: 'celeste-heart',
        gain: 0.14,
        filterHz: 160,
        voices: [{ type: 'sine', freqHz: 60, gain: 1, amHz: 0.08, amDepth: 0.6 }],
      },
    ],
    events: [
      {
        id: 'thunder',
        minIntervalS: 24,
        maxIntervalS: 52,
        gainJitter: { min: 0.6, max: 1 },
        spec: {
          durationS: 2.8,
          attackS: 0.12,
          releaseS: 2.2,
          filterHz: 140,
          gain: 0.55,
          voices: [{ type: 'noise', freqHz: 0, gain: 1 }],
        },
      },
      {
        id: 'coil-spark',
        minIntervalS: 4,
        maxIntervalS: 10,
        gainJitter: { min: 0.35, max: 0.8 },
        spec: {
          durationS: 0.14,
          attackS: 0.004,
          releaseS: 0.11,
          filterHz: 3200,
          gain: 0.22,
          voices: [{ type: 'square', freqHz: 1360, gain: 1, glideToHz: 980 }],
        },
      },
      {
        id: 'heart-beat',
        minIntervalS: 8,
        maxIntervalS: 16,
        spec: {
          durationS: 0.24,
          attackS: 0.006,
          releaseS: 0.2,
          filterHz: 220,
          gain: 0.3,
          voices: [{ type: 'sine', freqHz: 70, gain: 1, glideToHz: 46 }],
        },
      },
    ],
  },
} as const;

// ---------------------------------------------------------------------------
// Tango porteño music layer (issue #172 — SPEC 12 §7)
// ---------------------------------------------------------------------------

/**
 * Canonical music preset ids. Levels reference them via the `music` field on
 * `LevelDefinition` (`levels.config.ts`); menu/interludes/endings map to
 * presets in `core/audio/hooks.ts` over the event bus (no ui/ ↔ scene/
 * imports). `ending-*` ids intentionally mirror `EndingSceneId`.
 */
export type MusicPresetId =
  | 'menu'
  | 'confiteria'
  | 'docks'
  | 'avenue'
  | 'theater'
  | 'ending-mediador'
  | 'ending-torre-cristal'
  | 'ending-subsuelo-hierro'
  | 'subte';

/**
 * One scheduled note of a music track, in 2×4 (milonga/tango) meter: the
 * loop is a grid of EIGHTH-note steps (`loopSteps` per preset, one bar =
 * 4 steps). `semitones` is the interval over the preset root (just as
 * sounding pitch: freq = rootHz × 2^(semitones/12), computed in
 * `core/audio/musicMath.ts`). Pure data — zero logic.
 */
export interface MusicNoteDef {
  /** Eighth-note step inside the loop (0-based, wrapped at `loopSteps`). */
  step: number;
  /** Semitones over the preset root (12 = octave). */
  semitones: number;
  /** Note length in eighth-note steps (staccato marcato = 1). */
  durationSteps: number;
  /** Optional per-note gain multiplier over the track gain (default 1). */
  gain?: number;
}

/** One instrument track of a preset (bandoneón / guitars / double bass). */
export interface MusicTrackDef {
  notes: readonly MusicNoteDef[];
  /** Track loudness multiplier over the preset gain. */
  gain: number;
}

/**
 * Sustained harmonic bed of a preset (faded chord pad): what actually
 * crossfades when the music scene changes — the one-shot tracks above ring
 * out naturally, the pad ramps like an ambience layer. Rendered by the
 * engine as a sustained voice keyed `music:pad` (ambient bus).
 */
export interface MusicPadDef {
  /** Chord voicing, semitones over the preset root. */
  semitones: readonly number[];
  /** Bed loudness (the crossfade target gain). */
  gain: number;
}

/** One scene's music preset (issue #172): a procedural tango porteño loop. */
export interface MusicPresetDef {
  /** Tempo in BPM (quarter note). */
  tempoBpm: number;
  /** Root pitch in Hz. Ending presets sit on 220 Hz — `harmonyZero`'s pure
   * major chord — so the ending music harmonically extends Armonía Cero. */
  rootHz: number;
  /** Loop length in eighth-note steps (8 bars × 4 steps = 32 by default). */
  loopSteps: number;
  /** Bandoneón lead (melodic identity of the scene). */
  melody: MusicTrackDef;
  /** Guitar marcato (2×4 staccato chord stabs). */
  guitar: MusicTrackDef;
  /** Double bass pulse (one note per bar). */
  bass: MusicTrackDef;
  /** Optional sustained pad (crossfade bed — see `MusicPadDef`). */
  pad?: MusicPadDef;
  /** Overall preset loudness before the bus volume. */
  gain: number;
  /** Scene color lowpass in Hz (the distant `subte` flavor is very dark). */
  filterHz: number;
}

/**
 * Music scheduler tunables (SPEC 12 §7, issue #172). All presets play on the
 * AMBIENT bus (diegetic world music layered ON TOP of the stratum ambience —
 * D-16 stays intact) with priority `ambience`: heartbeat/stings/murmur steal
 * from music first, distant spatial emitters are still stolen before it.
 */
export const MUSIC_CONFIG = {
  /** Bus the music layer plays on (layered over the stratum ambience). */
  bus: 'ambient' as const,
  /** Voice-budget tier of every music voice (see `VoicePriority`). */
  priority: 'ambience' as const,
  /** Scene crossfade in s (pad ramp time constant = crossfade / 3). */
  crossfadeS: 2,
  /** Look-ahead in s: notes scheduled this far ahead of audio time. */
  lookaheadS: 0.3,
  /** Scheduler poll interval in ms (granularity of note scheduling). */
  schedulerIntervalMs: 60,
  /** Never schedule a one-shot further than this in the future (s) — keeps
   * pause/resume gaps from queueing stale notes. */
  maxScheduleAheadS: 0.75,
  /**
   * Pulse duck: music ducks under the Resonance Pulse exactly like the
   * ambience (RF-114) — same timings, driven by the same pulse-charge store
   * edges, so the whole soundscape breathes as one.
   */
  duckWithAmbience: true,

  /**
   * Scene presets. Melodies are A-minor/A-major tango phrases over 220 Hz
   * (A3) so every scene shares the game's harmonic identity and the ending
   * presets resolve INTO `harmonyZero`'s pure A-major chord (220 Hz).
   */
  presets: {
    /** Main menu — solo bandoneón theme: the game's identity motif, slow
     * (84 bpm) and sparse (no bass pulse; just reed + guitar sighs). */
    menu: {
      tempoBpm: 84,
      rootHz: 220,
      loopSteps: 32,
      gain: 0.5,
      filterHz: 1800,
      melody: {
        gain: 0.9,
        notes: [
          { step: 0, semitones: 0, durationSteps: 1 },
          { step: 1, semitones: 2, durationSteps: 1 },
          { step: 2, semitones: 3, durationSteps: 2 },
          { step: 4, semitones: 7, durationSteps: 2 },
          { step: 6, semitones: 12, durationSteps: 2 },
          { step: 8, semitones: 11, durationSteps: 3 },
          { step: 11, semitones: 7, durationSteps: 1 },
          { step: 12, semitones: 8, durationSteps: 1 },
          { step: 13, semitones: 7, durationSteps: 3 },
          { step: 16, semitones: 5, durationSteps: 1 },
          { step: 17, semitones: 7, durationSteps: 1 },
          { step: 18, semitones: 8, durationSteps: 2 },
          { step: 20, semitones: 3, durationSteps: 2 },
          { step: 22, semitones: 2, durationSteps: 1 },
          { step: 23, semitones: 3, durationSteps: 1 },
          { step: 24, semitones: 0, durationSteps: 4 },
          { step: 28, semitones: 10, durationSteps: 2 },
          { step: 30, semitones: 0, durationSteps: 2 },
        ],
      },
      guitar: {
        gain: 0.35,
        notes: [
          { step: 0, semitones: 0, durationSteps: 1 },
          { step: 2, semitones: 7, durationSteps: 1 },
          { step: 8, semitones: 0, durationSteps: 1 },
          { step: 10, semitones: 8, durationSteps: 1 },
          { step: 16, semitones: 5, durationSteps: 1 },
          { step: 18, semitones: 0, durationSteps: 1 },
          { step: 24, semitones: 7, durationSteps: 1 },
          { step: 26, semitones: 12, durationSteps: 1 },
        ],
      },
      bass: { gain: 0.5, notes: [{ step: 0, semitones: -12, durationSteps: 3 }] },
      pad: { semitones: [0, 12, 15], gain: 0.16 },
    },

    /** Confitería del Molino Aéreo interludes (RF-088) — milonga: quick
     * (116 bpm), bright, syncopated marcato; diegetic to the confitería. */
    confiteria: {
      tempoBpm: 116,
      rootHz: 220,
      loopSteps: 32,
      gain: 0.55,
      filterHz: 2200,
      melody: {
        gain: 0.85,
        notes: [
          { step: 0, semitones: 12, durationSteps: 1 },
          { step: 1, semitones: 10, durationSteps: 1 },
          { step: 2, semitones: 12, durationSteps: 1 },
          { step: 3, semitones: 15, durationSteps: 1 },
          { step: 4, semitones: 12, durationSteps: 2 },
          { step: 6, semitones: 7, durationSteps: 2 },
          { step: 8, semitones: 8, durationSteps: 1 },
          { step: 9, semitones: 10, durationSteps: 1 },
          { step: 10, semitones: 11, durationSteps: 2 },
          { step: 12, semitones: 12, durationSteps: 2 },
          { step: 14, semitones: 7, durationSteps: 2 },
          { step: 16, semitones: 5, durationSteps: 1 },
          { step: 17, semitones: 8, durationSteps: 1 },
          { step: 18, semitones: 12, durationSteps: 2 },
          { step: 20, semitones: 10, durationSteps: 1 },
          { step: 21, semitones: 8, durationSteps: 1 },
          { step: 22, semitones: 7, durationSteps: 2 },
          { step: 24, semitones: 3, durationSteps: 1 },
          { step: 25, semitones: 5, durationSteps: 1 },
          { step: 26, semitones: 7, durationSteps: 2 },
          { step: 28, semitones: 0, durationSteps: 4 },
        ],
      },
      guitar: {
        gain: 0.45,
        notes: [
          // Marcato 2×4: staccato chord stabs on every quarter (steps 0/2 per
          // bar), Am — Am — Dm — Dm — E7 — E7 — Am — Am.
          { step: 0, semitones: 0, durationSteps: 1 },
          { step: 0, semitones: 12, durationSteps: 1 },
          { step: 2, semitones: 8, durationSteps: 1 },
          { step: 4, semitones: 0, durationSteps: 1 },
          { step: 4, semitones: 12, durationSteps: 1 },
          { step: 6, semitones: 8, durationSteps: 1 },
          { step: 8, semitones: 5, durationSteps: 1 },
          { step: 8, semitones: 17, durationSteps: 1 },
          { step: 10, semitones: 12, durationSteps: 1 },
          { step: 12, semitones: 5, durationSteps: 1 },
          { step: 12, semitones: 17, durationSteps: 1 },
          { step: 14, semitones: 12, durationSteps: 1 },
          { step: 16, semitones: 7, durationSteps: 1 },
          { step: 16, semitones: 19, durationSteps: 1 },
          { step: 18, semitones: 16, durationSteps: 1 },
          { step: 20, semitones: 7, durationSteps: 1 },
          { step: 20, semitones: 19, durationSteps: 1 },
          { step: 22, semitones: 16, durationSteps: 1 },
          { step: 24, semitones: 0, durationSteps: 1 },
          { step: 24, semitones: 12, durationSteps: 1 },
          { step: 26, semitones: 8, durationSteps: 1 },
          { step: 28, semitones: 0, durationSteps: 1 },
          { step: 30, semitones: 7, durationSteps: 1 },
        ],
      },
      bass: {
        gain: 0.55,
        notes: [
          { step: 0, semitones: -12, durationSteps: 3 },
          { step: 8, semitones: -7, durationSteps: 3 },
          { step: 16, semitones: -5, durationSteps: 3 },
          { step: 24, semitones: -12, durationSteps: 3 },
        ],
      },
      pad: { semitones: [0, 12, 16], gain: 0.14 },
    },

    /** N3 — Los Diques y el Puente Transbordador: dawn at the docks, bandoneón
     * + guitar 2×4 over the `portuario` ambience (which stays audible). */
    docks: {
      tempoBpm: 92,
      rootHz: 220,
      loopSteps: 32,
      gain: 0.45,
      filterHz: 1400,
      melody: {
        gain: 0.8,
        notes: [
          { step: 0, semitones: 7, durationSteps: 1 },
          { step: 1, semitones: 8, durationSteps: 1 },
          { step: 2, semitones: 7, durationSteps: 2 },
          { step: 4, semitones: 3, durationSteps: 2 },
          { step: 6, semitones: 0, durationSteps: 2 },
          { step: 8, semitones: 2, durationSteps: 1 },
          { step: 9, semitones: 3, durationSteps: 1 },
          { step: 10, semitones: 7, durationSteps: 2 },
          { step: 12, semitones: 8, durationSteps: 1 },
          { step: 13, semitones: 7, durationSteps: 3 },
          { step: 16, semitones: 12, durationSteps: 2 },
          { step: 18, semitones: 11, durationSteps: 2 },
          { step: 20, semitones: 8, durationSteps: 2 },
          { step: 22, semitones: 7, durationSteps: 2 },
          { step: 24, semitones: 5, durationSteps: 3 },
          { step: 27, semitones: 3, durationSteps: 1 },
          { step: 28, semitones: 0, durationSteps: 4 },
        ],
      },
      guitar: {
        gain: 0.4,
        notes: [
          { step: 0, semitones: 0, durationSteps: 1 },
          { step: 2, semitones: 7, durationSteps: 1 },
          { step: 4, semitones: 0, durationSteps: 1 },
          { step: 6, semitones: 3, durationSteps: 1 },
          { step: 8, semitones: 5, durationSteps: 1 },
          { step: 10, semitones: 12, durationSteps: 1 },
          { step: 12, semitones: 5, durationSteps: 1 },
          { step: 14, semitones: 8, durationSteps: 1 },
          { step: 16, semitones: 7, durationSteps: 1 },
          { step: 18, semitones: 16, durationSteps: 1 },
          { step: 20, semitones: 7, durationSteps: 1 },
          { step: 22, semitones: 12, durationSteps: 1 },
          { step: 24, semitones: 5, durationSteps: 1 },
          { step: 26, semitones: 12, durationSteps: 1 },
          { step: 28, semitones: 0, durationSteps: 1 },
          { step: 30, semitones: 7, durationSteps: 1 },
        ],
      },
      bass: {
        gain: 0.5,
        notes: [
          { step: 0, semitones: -12, durationSteps: 3 },
          { step: 8, semitones: -7, durationSteps: 3 },
          { step: 16, semitones: -5, durationSteps: 3 },
          { step: 24, semitones: -12, durationSteps: 3 },
        ],
      },
      pad: { semitones: [0, 7, 12], gain: 0.12 },
    },

    /** N5 — Las Galerías de la Avenida Colosal: night street-bandoneón
     * lament under the Obelisco backdrop (slow, harmonic-minor color). */
    avenue: {
      tempoBpm: 76,
      rootHz: 220,
      loopSteps: 32,
      gain: 0.42,
      filterHz: 1500,
      melody: {
        gain: 0.85,
        notes: [
          { step: 0, semitones: 3, durationSteps: 3 },
          { step: 3, semitones: 2, durationSteps: 1 },
          { step: 4, semitones: 0, durationSteps: 4 },
          { step: 8, semitones: 8, durationSteps: 3 },
          { step: 11, semitones: 7, durationSteps: 1 },
          { step: 12, semitones: 8, durationSteps: 2 },
          { step: 14, semitones: 10, durationSteps: 2 },
          { step: 16, semitones: 11, durationSteps: 4 },
          { step: 20, semitones: 8, durationSteps: 2 },
          { step: 22, semitones: 7, durationSteps: 2 },
          { step: 24, semitones: 5, durationSteps: 3 },
          { step: 27, semitones: 4, durationSteps: 1 },
          { step: 28, semitones: 0, durationSteps: 4 },
        ],
      },
      guitar: {
        gain: 0.3,
        notes: [
          { step: 0, semitones: 0, durationSteps: 1 },
          { step: 2, semitones: 7, durationSteps: 1 },
          { step: 8, semitones: 3, durationSteps: 1 },
          { step: 10, semitones: 10, durationSteps: 1 },
          { step: 16, semitones: 4, durationSteps: 1 },
          { step: 18, semitones: 11, durationSteps: 1 },
          { step: 24, semitones: 5, durationSteps: 1 },
          { step: 26, semitones: 0, durationSteps: 1 },
        ],
      },
      bass: {
        gain: 0.45,
        notes: [
          { step: 0, semitones: -12, durationSteps: 7 },
          { step: 8, semitones: -9, durationSteps: 7 },
          { step: 16, semitones: -8, durationSteps: 7 },
          { step: 24, semitones: -12, durationSteps: 7 },
        ],
      },
      pad: { semitones: [0, 7, 12, 15], gain: 0.15 },
    },

    /** N6 — El Teatro Colón Mecánico: the fullest arrangement (melody +
     * dense marcato + bass + wide pad), tempo tied to the auditorium's
     * momentum; the `chainOpen` triad resolves inside this harmony. */
    theater: {
      tempoBpm: 104,
      rootHz: 220,
      loopSteps: 32,
      gain: 0.55,
      filterHz: 2600,
      melody: {
        gain: 0.9,
        notes: [
          { step: 0, semitones: 0, durationSteps: 1 },
          { step: 1, semitones: 4, durationSteps: 1 },
          { step: 2, semitones: 7, durationSteps: 1 },
          { step: 3, semitones: 12, durationSteps: 1 },
          { step: 4, semitones: 16, durationSteps: 3 },
          { step: 7, semitones: 15, durationSteps: 1 },
          { step: 8, semitones: 16, durationSteps: 2 },
          { step: 10, semitones: 19, durationSteps: 2 },
          { step: 12, semitones: 16, durationSteps: 2 },
          { step: 14, semitones: 12, durationSteps: 2 },
          { step: 16, semitones: 11, durationSteps: 1 },
          { step: 17, semitones: 12, durationSteps: 1 },
          { step: 18, semitones: 14, durationSteps: 1 },
          { step: 19, semitones: 16, durationSteps: 1 },
          { step: 20, semitones: 19, durationSteps: 3 },
          { step: 23, semitones: 16, durationSteps: 1 },
          { step: 24, semitones: 12, durationSteps: 2 },
          { step: 26, semitones: 8, durationSteps: 2 },
          { step: 28, semitones: 7, durationSteps: 4 },
        ],
      },
      guitar: {
        gain: 0.5,
        notes: [
          // Marcato on every quarter, A — A — D — D — E — E — A — A.
          { step: 0, semitones: 0, durationSteps: 1 },
          { step: 0, semitones: 12, durationSteps: 1 },
          { step: 2, semitones: 8, durationSteps: 1 },
          { step: 4, semitones: 0, durationSteps: 1 },
          { step: 4, semitones: 12, durationSteps: 1 },
          { step: 6, semitones: 8, durationSteps: 1 },
          { step: 8, semitones: 5, durationSteps: 1 },
          { step: 8, semitones: 17, durationSteps: 1 },
          { step: 10, semitones: 12, durationSteps: 1 },
          { step: 12, semitones: 5, durationSteps: 1 },
          { step: 12, semitones: 17, durationSteps: 1 },
          { step: 14, semitones: 12, durationSteps: 1 },
          { step: 16, semitones: 7, durationSteps: 1 },
          { step: 16, semitones: 19, durationSteps: 1 },
          { step: 18, semitones: 16, durationSteps: 1 },
          { step: 20, semitones: 7, durationSteps: 1 },
          { step: 20, semitones: 19, durationSteps: 1 },
          { step: 22, semitones: 16, durationSteps: 1 },
          { step: 24, semitones: 0, durationSteps: 1 },
          { step: 24, semitones: 12, durationSteps: 1 },
          { step: 26, semitones: 8, durationSteps: 1 },
          { step: 28, semitones: 0, durationSteps: 1 },
          { step: 30, semitones: 7, durationSteps: 1 },
        ],
      },
      bass: {
        gain: 0.6,
        notes: [
          { step: 0, semitones: -12, durationSteps: 3 },
          { step: 4, semitones: -12, durationSteps: 3 },
          { step: 8, semitones: -7, durationSteps: 3 },
          { step: 12, semitones: -7, durationSteps: 3 },
          { step: 16, semitones: -5, durationSteps: 3 },
          { step: 20, semitones: -5, durationSteps: 3 },
          { step: 24, semitones: -12, durationSteps: 3 },
          { step: 28, semitones: -12, durationSteps: 3 },
        ],
      },
      pad: { semitones: [0, 12, 16, 19], gain: 0.18 },
    },

    /** Ending — El Mediador ("Amanecer en el Obelisco"): bittersweet A-major
     * resolution extending `harmonyZero`'s pure major chord (same 220 Hz
     * root, same just-intonation triad as the pad voicing). */
    'ending-mediador': {
      tempoBpm: 88,
      rootHz: 220,
      loopSteps: 32,
      gain: 0.5,
      filterHz: 2000,
      melody: {
        gain: 0.85,
        notes: [
          { step: 0, semitones: 16, durationSteps: 3 },
          { step: 3, semitones: 12, durationSteps: 1 },
          { step: 4, semitones: 16, durationSteps: 4 },
          { step: 8, semitones: 19, durationSteps: 2 },
          { step: 10, semitones: 16, durationSteps: 2 },
          { step: 12, semitones: 12, durationSteps: 4 },
          { step: 16, semitones: 14, durationSteps: 2 },
          { step: 18, semitones: 16, durationSteps: 2 },
          { step: 20, semitones: 12, durationSteps: 2 },
          { step: 22, semitones: 9, durationSteps: 2 },
          { step: 24, semitones: 7, durationSteps: 4 },
          { step: 28, semitones: 9, durationSteps: 2 },
          { step: 30, semitones: 12, durationSteps: 2 },
        ],
      },
      guitar: {
        gain: 0.4,
        notes: [
          { step: 0, semitones: 0, durationSteps: 1 },
          { step: 2, semitones: 16, durationSteps: 1 },
          { step: 8, semitones: 7, durationSteps: 1 },
          { step: 10, semitones: 19, durationSteps: 1 },
          { step: 16, semitones: 5, durationSteps: 1 },
          { step: 18, semitones: 17, durationSteps: 1 },
          { step: 24, semitones: 0, durationSteps: 1 },
          { step: 26, semitones: 16, durationSteps: 1 },
        ],
      },
      bass: {
        gain: 0.5,
        notes: [
          { step: 0, semitones: -12, durationSteps: 7 },
          { step: 8, semitones: -5, durationSteps: 7 },
          { step: 16, semitones: -7, durationSteps: 7 },
          { step: 24, semitones: -12, durationSteps: 7 },
        ],
      },
      // The harmonyZero chord itself: [1, 1.25, 1.5, 2] over 220 Hz
      // = semitones [0, 4, 7, 12] (+ octave) — the ending resolves into it.
      pad: { semitones: [0, 4, 7, 12], gain: 0.18 },
    },

    /** Ending — La Torre de Cristal: brighter major milonga (glassy,
     * forward motion). */
    'ending-torre-cristal': {
      tempoBpm: 100,
      rootHz: 220,
      loopSteps: 32,
      gain: 0.5,
      filterHz: 2400,
      melody: {
        gain: 0.85,
        notes: [
          { step: 0, semitones: 12, durationSteps: 1 },
          { step: 1, semitones: 16, durationSteps: 1 },
          { step: 2, semitones: 19, durationSteps: 2 },
          { step: 4, semitones: 21, durationSteps: 2 },
          { step: 6, semitones: 19, durationSteps: 2 },
          { step: 8, semitones: 16, durationSteps: 4 },
          { step: 12, semitones: 14, durationSteps: 2 },
          { step: 14, semitones: 12, durationSteps: 2 },
          { step: 16, semitones: 9, durationSteps: 2 },
          { step: 18, semitones: 12, durationSteps: 2 },
          { step: 20, semitones: 16, durationSteps: 2 },
          { step: 22, semitones: 19, durationSteps: 2 },
          { step: 24, semitones: 21, durationSteps: 4 },
          { step: 28, semitones: 19, durationSteps: 2 },
          { step: 30, semitones: 16, durationSteps: 2 },
        ],
      },
      guitar: {
        gain: 0.45,
        notes: [
          { step: 0, semitones: 0, durationSteps: 1 },
          { step: 0, semitones: 16, durationSteps: 1 },
          { step: 2, semitones: 12, durationSteps: 1 },
          { step: 4, semitones: 0, durationSteps: 1 },
          { step: 4, semitones: 16, durationSteps: 1 },
          { step: 6, semitones: 12, durationSteps: 1 },
          { step: 8, semitones: 5, durationSteps: 1 },
          { step: 8, semitones: 21, durationSteps: 1 },
          { step: 10, semitones: 17, durationSteps: 1 },
          { step: 12, semitones: 5, durationSteps: 1 },
          { step: 12, semitones: 21, durationSteps: 1 },
          { step: 14, semitones: 17, durationSteps: 1 },
          { step: 16, semitones: 7, durationSteps: 1 },
          { step: 16, semitones: 23, durationSteps: 1 },
          { step: 18, semitones: 19, durationSteps: 1 },
          { step: 20, semitones: 7, durationSteps: 1 },
          { step: 20, semitones: 23, durationSteps: 1 },
          { step: 22, semitones: 19, durationSteps: 1 },
          { step: 24, semitones: 0, durationSteps: 1 },
          { step: 24, semitones: 16, durationSteps: 1 },
          { step: 26, semitones: 12, durationSteps: 1 },
          { step: 28, semitones: 0, durationSteps: 1 },
          { step: 30, semitones: 12, durationSteps: 1 },
        ],
      },
      bass: {
        gain: 0.55,
        notes: [
          { step: 0, semitones: -12, durationSteps: 3 },
          { step: 8, semitones: -7, durationSteps: 3 },
          { step: 16, semitones: -9, durationSteps: 3 },
          { step: 24, semitones: -12, durationSteps: 3 },
        ],
      },
      pad: { semitones: [0, 4, 7, 12], gain: 0.16 },
    },

    /** Ending — El Subsuelo de Hierro: minor milonga variant (dark resolve,
     * harmonic minor over A). */
    'ending-subsuelo-hierro': {
      tempoBpm: 96,
      rootHz: 220,
      loopSteps: 32,
      gain: 0.45,
      filterHz: 1600,
      melody: {
        gain: 0.85,
        notes: [
          { step: 0, semitones: 12, durationSteps: 2 },
          { step: 2, semitones: 11, durationSteps: 2 },
          { step: 4, semitones: 8, durationSteps: 4 },
          { step: 8, semitones: 7, durationSteps: 2 },
          { step: 10, semitones: 8, durationSteps: 2 },
          { step: 12, semitones: 11, durationSteps: 4 },
          { step: 16, semitones: 12, durationSteps: 2 },
          { step: 18, semitones: 15, durationSteps: 2 },
          { step: 20, semitones: 14, durationSteps: 2 },
          { step: 22, semitones: 12, durationSteps: 2 },
          { step: 24, semitones: 11, durationSteps: 3 },
          { step: 27, semitones: 8, durationSteps: 1 },
          { step: 28, semitones: 7, durationSteps: 4 },
        ],
      },
      guitar: {
        gain: 0.4,
        notes: [
          { step: 0, semitones: 0, durationSteps: 1 },
          { step: 2, semitones: 12, durationSteps: 1 },
          { step: 8, semitones: 3, durationSteps: 1 },
          { step: 10, semitones: 15, durationSteps: 1 },
          { step: 16, semitones: 5, durationSteps: 1 },
          { step: 18, semitones: 17, durationSteps: 1 },
          { step: 24, semitones: 0, durationSteps: 1 },
          { step: 26, semitones: 12, durationSteps: 1 },
        ],
      },
      bass: {
        gain: 0.55,
        notes: [
          { step: 0, semitones: -12, durationSteps: 7 },
          { step: 8, semitones: -9, durationSteps: 7 },
          { step: 16, semitones: -7, durationSteps: 7 },
          { step: 24, semitones: -12, durationSteps: 7 },
        ],
      },
      pad: { semitones: [0, 3, 7, 12], gain: 0.16 },
    },

    /** N1 (optional flavor) — Las Bóvedas del Subte Profundo: the menu
     * theme heard DISTANT and heavily filtered, as if leaking from a subnet
     * café two levels up. Same melody, darker filter, quieter. */
    subte: {
      tempoBpm: 84,
      rootHz: 220,
      loopSteps: 32,
      gain: 0.22,
      filterHz: 520,
      melody: {
        gain: 0.7,
        notes: [
          { step: 0, semitones: 0, durationSteps: 1 },
          { step: 1, semitones: 2, durationSteps: 1 },
          { step: 2, semitones: 3, durationSteps: 2 },
          { step: 4, semitones: 7, durationSteps: 2 },
          { step: 6, semitones: 12, durationSteps: 2 },
          { step: 8, semitones: 11, durationSteps: 3 },
          { step: 11, semitones: 7, durationSteps: 1 },
          { step: 12, semitones: 8, durationSteps: 1 },
          { step: 13, semitones: 7, durationSteps: 3 },
          { step: 16, semitones: 5, durationSteps: 1 },
          { step: 17, semitones: 7, durationSteps: 1 },
          { step: 18, semitones: 8, durationSteps: 2 },
          { step: 20, semitones: 3, durationSteps: 2 },
          { step: 22, semitones: 2, durationSteps: 1 },
          { step: 23, semitones: 3, durationSteps: 1 },
          { step: 24, semitones: 0, durationSteps: 4 },
        ],
      },
      guitar: {
        gain: 0.25,
        notes: [
          { step: 0, semitones: 0, durationSteps: 1 },
          { step: 2, semitones: 7, durationSteps: 1 },
          { step: 16, semitones: 5, durationSteps: 1 },
          { step: 18, semitones: 0, durationSteps: 1 },
        ],
      },
      bass: { gain: 0.3, notes: [{ step: 0, semitones: -12, durationSteps: 3 }] },
      pad: { semitones: [0, 7, 12], gain: 0.08 },
    },
  },
} as const;

/** Aggregate audio config, exported via the config barrel. */
export const AUDIO_CONFIG = {
  defaultVolumes: AUDIO_DEFAULT_VOLUMES,
  volumeClamp: AUDIO_VOLUME_CLAMP,
  musicVolumeDefault: AUDIO_MUSIC_DEFAULT_VOLUME,
  bandTones: BAND_TONES,
  envelope: TONE_ENVELOPE,
  channelTick: CHANNEL_TICK_CONFIG,
  heartbeat: HEARTBEAT_CONFIG,
  stings: STING_CONFIG,
  voiceMurmur: VOICE_MURMUR_CONFIG,
  spatialEmitters: SPATIAL_EMITTERS_CONFIG,
  ambience: AMBIENCE_CONFIG,
  music: MUSIC_CONFIG,
  voiceBudget: VOICE_BUDGET_CONFIG,
  locomotion: LOCOMOTION_AUDIO_CONFIG,
  volumeSmoothingS: AUDIO_VOLUME_SMOOTHING_S,
} as const;
