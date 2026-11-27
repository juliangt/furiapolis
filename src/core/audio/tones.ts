/**
 * Pure tone-spec builders — SPEC 12 §2 synthesis rules (issue #4 part 8).
 *
 * Everything here is a declarative description of a sound (oscillator
 * voices + envelope + filter). Zero Web Audio / three.js / React imports:
 * the engine (`engine.ts`) renders a spec into nodes, which keeps the whole
 * synthesis layer unit-testable.
 *
 * Hz→pitch mapping lives in `BAND_TONES` (core/config/audio.config.ts) and
 * follows SPEC 12 §2 per-band multipliers; see that file's header comment.
 */

import {
  BAND_TONES,
  CHANNEL_TICK_CONFIG,
  HEARTBEAT_CONFIG,
  LOCOMOTION_AUDIO_CONFIG,
  STING_CONFIG,
  TONE_ENVELOPE,
  type BandToneDef,
} from '../config';

/** Band id, mirrors SPEC 03 §1.1 (kept structural to avoid core/systems import). */
export type ToneBand = 'baja' | 'media' | 'alta';

/**
 * One oscillator voice of a tone spec. `type: 'noise'` renders a looping
 * engine-generated brown-noise buffer instead of an oscillator (ambience
 * textures, SPEC 12 §3 — no shipped samples, RF-115).
 */
export interface ToneVoice {
  type: OscillatorType | 'noise';
  /** Oscillator frequency in Hz (already multiplied — the audible pitch).
   * Ignored for `type: 'noise'` (the buffer has no pitch). */
  freqHz: number;
  /** Voice gain relative to the tone. */
  gain: number;
  /** Detune in cents (second carrier layer, `media` band). */
  detuneCents?: number;
  /** AM tremolo rate in Hz + depth 0..1 (`baja` band). */
  amHz?: number;
  amDepth?: number;
  /** Optional pitch glide target in Hz (pulse boom drop). */
  glideToHz?: number;
}

/** Declarative one-shot sound: voices + envelope + optional lowpass. */
export interface ToneSpec {
  voices: readonly ToneVoice[];
  /** Total duration in seconds (from the end of `delayS`). */
  durationS: number;
  attackS: number;
  releaseS: number;
  /** Lowpass cutoff in Hz; omitted = unfiltered. */
  filterHz?: number;
  /** Overall gain 0..1 before the bus volume. */
  gain: number;
  /**
   * Leading silence in seconds before any voice starts (Armonía Cero's
   * literal 1 s of nothing, SPEC 12 §5). Schedules every node's start at
   * `now + delayS`; costs nothing while silent.
   */
  delayS?: number;
}

/**
 * Inverted-phase color (SPEC 12 §2): same note with inverted envelope and a
 * darker tone (lowpass −200 Hz). Applied whenever phase is −1.
 */
const PHASE_FILTER_OFFSET_HZ = 200;

/** Clamp helper (no Math import cost concerns; kept local for purity). */
function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Sustained band tone at exact Hz (SPEC 12 §2 / RF-110). `phase` −1 applies
 * the inverted-phase color. This is the `playBand(band, hz)` API payload.
 */
export function bandToneSpec(band: ToneBand, hz: number, phase: 1 | -1 = 1): ToneSpec {
  const def: BandToneDef = BAND_TONES[band];
  const carrierHz = hz * def.carrierMultiplier;
  const voices: ToneVoice[] = [
    { type: def.type, freqHz: carrierHz, gain: 1 },
  ];
  if (def.detuneCents !== 0) {
    voices.push({ type: def.type, freqHz: carrierHz, gain: 0.6, detuneCents: def.detuneCents });
  }
  if (def.harmonicMultiplier > 0 && def.harmonicGain > 0) {
    voices.push({ type: 'sine', freqHz: hz * def.harmonicMultiplier, gain: def.harmonicGain });
  }
  if (def.amMultiplier > 0 && def.amDepth > 0) {
    // AM at the REAL frequency f (not the carrier), per SPEC 12 §2 row 1.
    voices[0] = { ...voices[0], amHz: hz * def.amMultiplier, amDepth: def.amDepth };
  }
  return {
    voices,
    durationS: TONE_ENVELOPE.attackS + TONE_ENVELOPE.releaseS,
    attackS: TONE_ENVELOPE.attackS,
    releaseS: TONE_ENVELOPE.releaseS,
    filterHz: phase === -1 ? def.filterHz - PHASE_FILTER_OFFSET_HZ : def.filterHz,
    gain: def.gain,
  };
}

/**
 * Absorb channel-loop tick: a short blip whose pitch rises with progress
 * (cheap v0 stand-in for a continuous rising tone).
 */
export function channelTickSpec(band: ToneBand, hz: number, progress: number): ToneSpec {
  const def = BAND_TONES[band];
  const p = clamp01(progress);
  const multiplier =
    CHANNEL_TICK_CONFIG.carrierMultiplierStart +
    (CHANNEL_TICK_CONFIG.carrierMultiplierEnd - CHANNEL_TICK_CONFIG.carrierMultiplierStart) * p;
  return {
    voices: [{ type: def.type, freqHz: hz * multiplier, gain: 1 }],
    durationS: CHANNEL_TICK_CONFIG.durationS,
    attackS: 0.005,
    releaseS: CHANNEL_TICK_CONFIG.durationS - 0.005,
    gain: CHANNEL_TICK_CONFIG.gain,
  };
}

/** Capture completed: brief band chord (root + fifth of the harmonics, §5). */
export function captureCompletedSpec(band: ToneBand, hz: number): ToneSpec {
  const { durationS, fifthRatio, gain } = STING_CONFIG.captureCompleted;
  const def = BAND_TONES[band];
  return {
    voices: [
      { type: def.type, freqHz: hz * def.carrierMultiplier, gain: 1 },
      { type: def.type, freqHz: hz * def.carrierMultiplier * fifthRatio, gain: 0.6 },
    ],
    durationS,
    attackS: 0.01,
    releaseS: durationS - 0.01,
    gain,
  };
}

/** Injection accepted: dry attack + rising resolve (§5 "Inyección OK"). */
export function injectSuccessSpec(band: ToneBand, hz: number): ToneSpec {
  const { durationS, fifthRatio, gain } = STING_CONFIG.injectSuccess;
  const def = BAND_TONES[band];
  const root = hz * def.carrierMultiplier;
  return {
    voices: [
      { type: 'sine', freqHz: root, gain: 1 },
      { type: 'sine', freqHz: root * fifthRatio, gain: 0.7 },
    ],
    durationS,
    attackS: 0.005,
    releaseS: durationS - 0.005,
    gain,
  };
}

/**
 * Rejection: two detuned dissonant sines, 0.3 s (§5 "Rechazo"). Optional
 * `attemptedHz` (RF-110, E18 task 6) pitches the dissonance at the rejected
 * sample's own audible carrier — the player hears WHAT they tried, so a
 * wrong sample can be told from the emitter's sustained tone by ear alone.
 * Falls back to the config base pitch when the attempt carried no usable
 * Hz (empty slot / 0 Hz special samples).
 */
export function injectRejectedSpec(attemptedHz = 0, band: ToneBand = 'media'): ToneSpec {
  const { durationS, detuneHz, baseHz, gain } = STING_CONFIG.injectRejected;
  const carrier = attemptedHz > 0 ? attemptedHz * BAND_TONES[band].carrierMultiplier : baseHz;
  return {
    voices: [
      { type: 'sine', freqHz: carrier, gain: 1 },
      { type: 'sine', freqHz: carrier + detuneHz, gain: 1 },
    ],
    durationS,
    attackS: 0.01,
    releaseS: durationS - 0.01,
    gain,
  };
}

/** Invert toggle blip (short, dark: filtered so it reads as "phase flipped"). */
export function invertBlipSpec(band: ToneBand, hz: number): ToneSpec {
  const { durationS, gain } = STING_CONFIG.invertBlip;
  const spec = bandToneSpec(band, hz, -1);
  return { ...spec, durationS, attackS: 0.005, releaseS: durationS - 0.005, gain: gain * spec.gain };
}

/** Resonance pulse: low boom, pitch drop 120 → 40 Hz. */
export function pulseBoomSpec(): ToneSpec {
  const { durationS, startHz, endHz, gain } = STING_CONFIG.pulseBoom;
  return {
    voices: [{ type: 'sine', freqHz: startHz, gain: 1, glideToHz: endHz }],
    durationS,
    attackS: 0.01,
    releaseS: durationS - 0.01,
    gain,
  };
}

// ---------------------------------------------------------------------------
// Heartbeat + desync (SPEC 05 §1.2 / §1.3, E05 part 3)
// ---------------------------------------------------------------------------

/** Shared builder: a low sine thump with a fast pitch drop and dark lowpass. */
function heartbeatThumpSpec(
  def: typeof HEARTBEAT_CONFIG.lub | typeof HEARTBEAT_CONFIG.dub,
  intensity: number,
): ToneSpec {
  return {
    voices: [{ type: 'sine', freqHz: def.startHz, gain: 1, glideToHz: def.endHz }],
    durationS: def.durationS,
    attackS: def.attackS,
    releaseS: def.releaseS,
    filterHz: def.filterHz,
    gain: def.gain * clamp01(intensity),
  };
}

/** Heartbeat "lub": first, stronger thump (SPEC 05 §1.2). */
export function heartbeatLubSpec(intensity: number): ToneSpec {
  return heartbeatThumpSpec(HEARTBEAT_CONFIG.lub, intensity);
}

/** Heartbeat "dub": second, softer thump. */
export function heartbeatDubSpec(intensity: number): ToneSpec {
  return heartbeatThumpSpec(HEARTBEAT_CONFIG.dub, intensity);
}

/** "Desarme armónico" placeholder sting: detuned pair sliding down (§1.3). */
export function harmonicDisarmStingSpec(): ToneSpec {
  const { durationS, startHz, endHz, detuneHz, gain } = STING_CONFIG.harmonicDisarm;
  return {
    voices: [
      { type: 'sine', freqHz: startHz, gain: 1, glideToHz: endHz },
      { type: 'sine', freqHz: startHz + detuneHz, gain: 1, glideToHz: endHz + detuneHz },
    ],
    durationS,
    attackS: 0.01,
    releaseS: durationS - 0.05,
    gain,
  };
}

// ---------------------------------------------------------------------------
// Calibration Station (SPEC 05 §2, issue #6 part 4)
// ---------------------------------------------------------------------------

/**
 * Calibration bell ("campana grave", SPEC 05 §2): low fundamental plus three
 * stretched, inharmonic partials with fast decay per partial (higher
 * partials decay quicker), struck once when the station completes.
 */
export function calibrationBellSpec(): ToneSpec {
  const { durationS, baseHz, partialRatios, gain } = STING_CONFIG.calibrationBell;
  const partialGains = [1, 0.55, 0.3, 0.18];
  return {
    voices: partialRatios.map((ratio, index) => ({
      type: 'sine' as const,
      freqHz: baseHz * ratio,
      gain: partialGains[index] ?? 0.15,
    })),
    durationS,
    attackS: 0.005,
    releaseS: durationS - 0.01,
    // Dark lowpass keeps the "grave" read and tames the top partial.
    filterHz: 900,
    gain,
  };
}

// ---------------------------------------------------------------------------
// World emitters (RF-116, SPEC 12 §2 "Emisores en el mundo")
// ---------------------------------------------------------------------------

/**
 * A sustained (looped) voice recipe for one world emitter. Unlike a
 * `ToneSpec` (one-shot with envelope) this runs forever: no duration, no
 * envelope — loudness and stereo position are applied per frame by the
 * spatial mixer (`spatial.ts`) through the engine's spatial-voice nodes.
 * Built once per emitter id and cached by the caller (static data: band +
 * Hz never change).
 */
export interface SustainedVoiceSpec {
  /** Looping oscillator voices (same shape as `ToneSpec.voices`). */
  voices: readonly ToneVoice[];
  /** Optional static lowpass (band color). */
  filterHz?: number;
  /** Static band loudness; multiplied by the per-frame distance gain. */
  gain: number;
}

/**
 * Continuous band tone at exact Hz (SPEC 12 §2 synthesis rules, RF-110):
 * same per-band timbre mapping as `bandToneSpec` but as an endless drone —
 * the world emitter's signature while its mechanism is running.
 */
export function sustainedBandVoiceSpec(band: ToneBand, hz: number): SustainedVoiceSpec {
  const def: BandToneDef = BAND_TONES[band];
  const carrierHz = hz * def.carrierMultiplier;
  const voices: ToneVoice[] = [{ type: def.type, freqHz: carrierHz, gain: 1 }];
  if (def.detuneCents !== 0) {
    voices.push({ type: def.type, freqHz: carrierHz, gain: 0.6, detuneCents: def.detuneCents });
  }
  if (def.harmonicMultiplier > 0 && def.harmonicGain > 0) {
    voices.push({ type: 'sine', freqHz: hz * def.harmonicMultiplier, gain: def.harmonicGain });
  }
  if (def.amMultiplier > 0 && def.amDepth > 0) {
    voices[0] = { ...voices[0], amHz: hz * def.amMultiplier, amDepth: def.amDepth };
  }
  return { voices, filterHz: def.filterHz, gain: def.gain };
}

// ---------------------------------------------------------------------------
// Stratum ambience (SPEC 12 §3, D-16 — E18 task 2, issue #19)
// ---------------------------------------------------------------------------

/**
 * Structural ambience layer def (mirrors `AmbienceLayerDef` in
 * `core/config/audio.config.ts` — config cannot import from `core/audio`,
 * so the shapes are kept structurally identical).
 */
export interface AmbienceLayerInput {
  id: string;
  gain: number;
  voices: ReadonlyArray<ToneVoice>;
  filterHz?: number;
}

/**
 * Sustained drone layer for one stratum ambience preset: an endless voice
 * recipe rendered through the engine's ambient-voice nodes (same family as
 * the spatial emitters) whose gain the 3 s crossfade ramps. Built once per
 * layer id and cached by the scheduler.
 */
export function sustainedAmbienceLayerSpec(layer: AmbienceLayerInput): SustainedVoiceSpec {
  return { voices: layer.voices, filterHz: layer.filterHz, gain: 1 };
}

// ---------------------------------------------------------------------------
// Resonator echo (E14 / issue #15 part 1, SPEC 09 §N6)
// ---------------------------------------------------------------------------

/**
 * Resonator sustained echo tone: the node's band tone held for the whole
 * echo window (20 s base) with a slow attack and a gentle release tail, so
 * the temporal chain reads BY EAR (RF-110). This is the documented band-tone
 * fallback — stage E18's audio motor will replace it with a real sustain
 * voice; the spec shape (voices + envelope) stays the contract.
 */
export function resonatorEchoSpec(
  band: ToneBand,
  hz: number,
  durationS: number,
  gain: number,
  attackS: number,
  releaseS: number,
): ToneSpec {
  const base = bandToneSpec(band, hz);
  return {
    ...base,
    durationS,
    attackS,
    releaseS,
    gain,
  };
}

// ---------------------------------------------------------------------------
// Watcher shriek (SPEC 07 §1, E09 part 4)
// ---------------------------------------------------------------------------

/**
 * Watcher shriek: two detuned SAW voices gliding UP (an alarm contour —
 * every other sting resolves downward) through a bright lowpass. Plays on
 * the mechanics bus from the `watcher:shrieked` event (the same moment the
 * Diapasón lock lands, so the double feedback reads as fair).
 */
export function watcherShriekSpec(): ToneSpec {
  const { durationS, startHz, endHz, detuneHz, filterHz, gain } = STING_CONFIG.watcherShriek;
  return {
    voices: [
      { type: 'sawtooth', freqHz: startHz, gain: 1, glideToHz: endHz },
      { type: 'sawtooth', freqHz: startHz + detuneHz, gain: 0.8, glideToHz: endHz + detuneHz },
    ],
    durationS,
    attackS: 0.01,
    releaseS: durationS - 0.05,
    filterHz,
    gain,
  };
}

// ---------------------------------------------------------------------------
// Resonance chain (E14 / issue #15 part 2, SPEC 09 §N6)
// ---------------------------------------------------------------------------

/**
 * Correct-order echo mark: a soft short blip that stacks with each
 * resonator's own sustained echo tone — the "chord builds" read by ear
 * (RF-110), diegetic only. Pitched per step so the sequence is audible:
 * `stepIndex` raises the blip through the triad.
 */
export function chainProgressSpec(stepIndex: number): ToneSpec {
  const { durationS, baseHz, gain } = STING_CONFIG.chainProgress;
  const stepRatios = [1, 1.25, 1.5, 2];
  const ratio = stepRatios[Math.min(stepIndex, stepRatios.length - 1)] ?? 1;
  return {
    voices: [{ type: 'sine', freqHz: baseHz * ratio, gain: 1 }],
    durationS,
    attackS: 0.005,
    releaseS: durationS - 0.01,
    gain,
  };
}

/**
 * Chain soft reset (wrong order / timeout): a dissonant detuned pair sliding
 * down — informs without punishing (no damage, no checkpoint loss). Same
 * detune family as the rejection blip, longer and darker so a chain reset
 * reads as "the whole chord collapsed", not a single rejected injection.
 */
export function chainResetStingSpec(): ToneSpec {
  const { durationS, startHz, endHz, detuneHz, gain } = STING_CONFIG.chainReset;
  return {
    voices: [
      { type: 'sine', freqHz: startHz, gain: 1, glideToHz: endHz },
      { type: 'sine', freqHz: startHz + detuneHz, gain: 1, glideToHz: endHz + detuneHz },
    ],
    durationS,
    attackS: 0.01,
    releaseS: durationS - 0.05,
    filterHz: 1200,
    gain,
  };
}

/**
 * Chain solved — the acoustic door resolving open: a rising consonant triad
 * (the echoes "agree"), struck once on `chain:success`. The latch makes this
 * strictly once per session/campaign state.
 */
export function chainOpenChordSpec(): ToneSpec {
  const { durationS, ratios, baseHz, gain } = STING_CONFIG.chainOpen;
  const voiceGains = [1, 0.7, 0.55, 0.4];
  return {
    voices: ratios.map((ratio, index) => ({
      type: 'sine' as const,
      freqHz: baseHz * ratio,
      gain: voiceGains[index] ?? 0.3,
    })),
    durationS,
    attackS: 0.01,
    releaseS: durationS - 0.02,
    gain,
  };
}

// ---------------------------------------------------------------------------
// Dual-window gate (E14 / issue #15 part 4, SPEC 09 §N6 PUZ-06-C)
// ---------------------------------------------------------------------------

/**
 * Dual-gate first-injection mark: a soft short blip when the shared window
 * OPENS — "the interval started, bring the other band" — read by ear
 * (RF-110), diegetic only. Same family as the chain's progress blip but a
 * fixed pitch (the gate has no steps: one credit is one credit).
 */
export function dualGateProgressSpec(): ToneSpec {
  const { durationS, baseHz, gain } = STING_CONFIG.dualGateProgress;
  return {
    voices: [{ type: 'sine', freqHz: baseHz, gain: 1 }],
    durationS,
    attackS: 0.005,
    releaseS: durationS - 0.01,
    gain,
  };
}

/**
 * Dual-gate near-miss sting: a WIDER dissonance than the chain reset (a
 * tritone-flavored detune) sliding down — "you were close but the pair
 * clashed". Non-punitive by contract: it informs, it never damages.
 */
export function dualGateResetStingSpec(): ToneSpec {
  const { durationS, startHz, endHz, detuneHz, gain } = STING_CONFIG.dualGateReset;
  return {
    voices: [
      { type: 'sine', freqHz: startHz, gain: 1, glideToHz: endHz },
      { type: 'sine', freqHz: startHz + detuneHz, gain: 1, glideToHz: endHz + detuneHz },
    ],
    durationS,
    attackS: 0.01,
    releaseS: durationS - 0.05,
    filterHz: 1200,
    gain,
  };
}

/**
 * Dual-gate solved — the two bands agreeing: a consonant DYAD (fifth +
 * octave over the base, i.e. media + alta resolving together), struck once
 * on `gate:dual-success`. The RF-087 latch makes this strictly once per
 * campaign state.
 */
export function dualGateOpenSpec(): ToneSpec {
  const { durationS, ratios, baseHz, gain } = STING_CONFIG.dualGateOpen;
  const voiceGains = [1, 0.75, 0.5];
  return {
    voices: ratios.map((ratio, index) => ({
      type: 'sine' as const,
      freqHz: baseHz * ratio,
      gain: voiceGains[index] ?? 0.3,
    })),
    durationS,
    attackS: 0.01,
    releaseS: durationS - 0.02,
    gain,
  };
}

// ---------------------------------------------------------------------------
// Remaining §5 stings (E18 task 3, issue #19)
// ---------------------------------------------------------------------------

/**
 * Turret stop ("detención de torreta", SPEC 12 §5): the ENM-03 motor
 * winding down at the freeze edge (RF-063) — a saw carrier gliding DOWN
 * (decay read) over a low sine sub, dark lowpass. Once per `turret:frozen`.
 */
export function turretStopSpec(): ToneSpec {
  const { durationS, startHz, endHz, subHz, filterHz, gain } = STING_CONFIG.turretStop;
  return {
    voices: [
      { type: 'sawtooth', freqHz: startHz, gain: 1, glideToHz: endHz },
      { type: 'sine', freqHz: subHz, gain: 0.6 },
    ],
    durationS,
    attackS: 0.01,
    releaseS: durationS - 0.05,
    filterHz,
    gain,
  };
}

/**
 * Balanza confirmed ("Balanza confirmada", SPEC 12 §5): a pressure-air burst
 * (looping engine noise voice, RF-115 — no sample) with the metallic double
 * clack as two close inharmonic sine pairs — their interleaved beating reads
 * as two clacks without a second scheduled voice. Once per
 * `balance:decision-confirmed`.
 */
export function balanceConfirmedSpec(): ToneSpec {
  const { durationS, clackRatios, clackBaseHz, noiseGain, filterHz, gain } =
    STING_CONFIG.balanceConfirmed;
  const clackGains = [0.8, 0.5, 0.65, 0.35];
  return {
    voices: [
      { type: 'noise', freqHz: 0, gain: noiseGain },
      ...clackRatios.map((ratio, index) => ({
        type: 'sine' as const,
        freqHz: clackBaseHz * ratio,
        gain: clackGains[index] ?? 0.3,
      })),
    ],
    durationS,
    attackS: 0.005,
    releaseS: durationS - 0.02,
    filterHz,
    gain,
  };
}

/**
 * Armonía Cero (SPEC 12 §5): literally 1 s of silence (engine `delayS`) and
 * then a pure just-intonation major chord in 220 Hz — the game's first fully
 * consonant sonority, struck once on `boss:defeated`.
 */
export function harmonyZeroSpec(): ToneSpec {
  const { delayS, durationS, baseHz, ratios, gain } = STING_CONFIG.harmonyZero;
  const voiceGains = [1, 0.75, 0.6, 0.5];
  return {
    voices: ratios.map((ratio, index) => ({
      type: 'sine' as const,
      freqHz: baseHz * ratio,
      gain: voiceGains[index] ?? 0.3,
    })),
    durationS,
    attackS: 0.02,
    releaseS: 0.8,
    delayS,
    gain,
  };
}

/**
 * Diapasón lock ("bloqueo del Diapasón", SPEC 12 §5): the tuning fork
 * seizing — a short metallic noise burst with one inharmonic partial under
 * a mid lowpass. Once per `tool:locked`.
 */
export function diapasonLockSpec(): ToneSpec {
  const { durationS, partialHz, filterHz, gain } = STING_CONFIG.diapasonLock;
  return {
    voices: [
      { type: 'noise', freqHz: 0, gain: 0.8 },
      { type: 'sine', freqHz: partialHz, gain: 0.4 },
    ],
    durationS,
    attackS: 0.004,
    releaseS: durationS - 0.006,
    filterHz,
    gain,
  };
}

/**
 * Diapasón unlock ("desbloqueo del Diapasón", SPEC 12 §5): a tiny release
 * click — a short sine tick gliding slightly down, a fraction of the lock's
 * length so lock/unlock read as engage/release. Once per `tool:unlocked`.
 */
export function diapasonUnlockSpec(): ToneSpec {
  const { durationS, startHz, endHz, gain } = STING_CONFIG.diapasonUnlock;
  return {
    voices: [{ type: 'sine', freqHz: startHz, gain: 1, glideToHz: endHz }],
    durationS,
    attackS: 0.003,
    releaseS: durationS - 0.004,
    gain,
  };
}

// ---------------------------------------------------------------------------
// Locomotion cues (issue #188)
// ---------------------------------------------------------------------------

/** Shared step builder: a noise heel strike over a low pitch-dropping thump. */
function stepSpec(
  def:
    | typeof LOCOMOTION_AUDIO_CONFIG.footstep.walk
    | typeof LOCOMOTION_AUDIO_CONFIG.footstep.run
    | typeof LOCOMOTION_AUDIO_CONFIG.footstep.wade,
): ToneSpec {
  return {
    voices: [
      { type: 'noise', freqHz: 0, gain: def.noiseGain },
      { type: 'sine', freqHz: def.thumpHz, gain: 1, glideToHz: def.thumpEndHz },
    ],
    durationS: def.durationS,
    attackS: 0.004,
    releaseS: def.durationS - 0.006,
    filterHz: def.filterHz,
    gain: def.gain,
  };
}

/**
 * Footstep (issue #188): one footfall on a hard surface. `running` picks the
 * heavier run step; `wading` (SPEC 09 §N4 water rule) replaces it with a
 * splash-dominant step — brighter noise, wetter tail — so metal walkways and
 * shallow water are told apart by ear alone. Plays on the mechanics bus
 * (diegetic world sound) from `player:footstep`.
 */
export function footstepSpec(running: boolean, wading: boolean): ToneSpec {
  const cfg = LOCOMOTION_AUDIO_CONFIG.footstep;
  return stepSpec(wading ? cfg.wade : running ? cfg.run : cfg.walk);
}

/**
 * Jump takeoff (issue #188): a short filtered scuff with a rising low thump —
 * effort read, not a sting. Once per `player:jumped`.
 */
export function jumpTakeoffSpec(): ToneSpec {
  const { durationS, startHz, endHz, noiseGain, filterHz, gain } = LOCOMOTION_AUDIO_CONFIG.jump;
  return {
    voices: [
      { type: 'noise', freqHz: 0, gain: noiseGain },
      { type: 'sine', freqHz: startHz, gain: 1, glideToHz: endHz },
    ],
    durationS,
    attackS: 0.004,
    releaseS: durationS - 0.006,
    filterHz,
    gain,
  };
}

/**
 * Landing (issue #188): a low thump with a fast pitch drop plus a ground
 * debris burst, scaled by `impact01` (0..1, the normalized fall speed from
 * the `player:landed` payload) — a hop lands soft, a long fall lands heavy.
 */
export function landingSpec(impact01: number): ToneSpec {
  const { durationS, startHz, endHz, noiseGain, filterHz, gain } = LOCOMOTION_AUDIO_CONFIG.land;
  const impact = clamp01(impact01);
  return {
    voices: [
      { type: 'noise', freqHz: 0, gain: noiseGain * impact },
      { type: 'sine', freqHz: startHz, gain: 1, glideToHz: endHz },
    ],
    durationS,
    attackS: 0.004,
    releaseS: durationS - 0.006,
    filterHz,
    gain: gain * Math.max(0.3, impact),
  };
}
