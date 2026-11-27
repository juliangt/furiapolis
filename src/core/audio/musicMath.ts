/**
 * Pure music-scheduling math (issue #172, SPEC 12 §7) — the `*Math.ts`
 * pattern: zero Web Audio / engine imports, fully unit-testable.
 *
 * The music layer is a 2×4 (milonga/tango) grid: one bar = 4 eighth-note
 * steps, a preset loop = `loopSteps` steps (32 = 8 bars). Everything here
 * converts `MUSIC_CONFIG` preset data into (time, ToneSpec) events that the
 * `MusicScheduler` fires through the engine with musical timing (`delayS`).
 */

import { MUSIC_CONFIG, type MusicNoteDef, type MusicPresetDef } from '../config';
import type { ToneSpec, ToneVoice } from './tones';

/** One scheduled music note: when + what. `step` is the eighth-note grid slot. */
export interface MusicEvent {
  /** Eighth-note step inside the loop (0-based). */
  step: number;
  /** One-shot spec for the note (played with a computed `delayS`). */
  spec: ToneSpec;
}

// -- time / pitch math ------------------------------------------------------

/**
 * Duration of ONE eighth-note step in s (the 2×4 grid unit): a quarter is
 * 60/bpm, an eighth is half of it.
 */
export function stepSeconds(tempoBpm: number): number {
  return 30 / tempoBpm;
}

/** Loop length in s (`loopSteps` eighth-note steps). */
export function loopSeconds(preset: Pick<MusicPresetDef, 'loopSteps' | 'tempoBpm'>): number {
  return preset.loopSteps * stepSeconds(preset.tempoBpm);
}

/** Sounding pitch of a note: equal temperament over the preset root. */
export function noteFrequencyHz(rootHz: number, semitones: number): number {
  return rootHz * Math.pow(2, semitones / 12);
}

/**
 * Delay in s to hand to `ToneSpec.delayS` so a note scheduled for
 * `targetS` (audio-clock) sounds exactly then when fired at audio time
 * `nowS`. Never negative (an overdue note plays immediately) and clamped to
 * `maxS` (pause/resume gaps must not queue stale notes deep in the future).
 */
export function scheduleDelayS(targetS: number, nowS: number, maxS: number): number {
  return Math.min(maxS, Math.max(0, targetS - nowS));
}

/**
 * First occurrence time of a step AT OR AFTER `startS`: the step lands at
 * `startS + step * stepS` on the first loop pass (the scheduler advances it
 * one `loopS` per wrap afterwards).
 */
export function firstOccurrenceS(startS: number, step: number, stepS: number): number {
  return startS + step * stepS;
}

/** Advance a step's next-occurrence time by one full loop. */
export function advanceLoop(nextTimeS: number, loopS: number): number {
  return nextTimeS + loopS;
}

// -- spec builders (pure config → ToneSpec) ---------------------------------

/**
 * Shared envelope rules (issue #172): crisp tango attacks, tails that never
 * exceed the note slot — a note must read as tongued, not blurred into the
 * next. Kept as named constants so tests can pin them.
 */
export const MUSIC_ENVELOPE = {
  melody: { attackS: 0.02, maxReleaseS: 0.14 },
  guitar: { attackS: 0.004, maxReleaseS: 0.06 },
  bass: { attackS: 0.01, maxReleaseS: 0.1 },
} as const;

/** Release capped so it never spans more than half the note slot. */
export function noteReleaseS(durationS: number, maxReleaseS: number): number {
  return Math.min(maxReleaseS, durationS * 0.5);
}

/** Bandoneón lead voice: a filtered reed — saw pair slightly detuned. */
function melodyVoices(freqHz: number): ToneVoice[] {
  return [
    { type: 'sawtooth', freqHz, gain: 1 },
    { type: 'sawtooth', freqHz, gain: 0.5, detuneCents: 7 },
  ];
}

/** Guitar marcato stab: a dark triangle (struck string). */
function guitarVoices(freqHz: number): ToneVoice[] {
  return [
    { type: 'triangle', freqHz, gain: 1 },
    { type: 'triangle', freqHz, gain: 0.4, detuneCents: -6 },
  ];
}

/** Double bass pulse: a plain low sine. */
function bassVoices(freqHz: number): ToneVoice[] {
  return [{ type: 'sine', freqHz, gain: 1 }];
}

/** Build the one-shot spec for one note of one track (pure). */
export function noteSpec(
  preset: MusicPresetDef,
  track: 'melody' | 'guitar' | 'bass',
  note: MusicNoteDef,
): ToneSpec {
  const stepS = stepSeconds(preset.tempoBpm);
  const durationS = note.durationSteps * stepS;
  const envelope = MUSIC_ENVELOPE[track];
  const voices =
    track === 'melody'
      ? melodyVoices(noteFrequencyHz(preset.rootHz, note.semitones))
      : track === 'guitar'
        ? guitarVoices(noteFrequencyHz(preset.rootHz, note.semitones))
        : bassVoices(noteFrequencyHz(preset.rootHz, note.semitones));
  return {
    voices,
    durationS,
    attackS: envelope.attackS,
    releaseS: noteReleaseS(durationS, envelope.maxReleaseS),
    filterHz: preset.filterHz,
    gain: preset.gain * preset[track].gain * (note.gain ?? 1),
  };
}

/**
 * Expand a preset into the full loop schedule: every note of every track,
 * sorted by step (melody first at equal steps so the lead enters before the
 * accompaniment within one tick pass). Pure — the scheduler wraps this list.
 */
export function buildLoopSchedule(preset: MusicPresetDef): MusicEvent[] {
  const order = { melody: 0, guitar: 1, bass: 2 } as const;
  const tracks = ['melody', 'guitar', 'bass'] as const;
  const events: Array<MusicEvent & { rank: number }> = [];
  for (const track of tracks) {
    for (const note of preset[track].notes) {
      events.push({ step: note.step, spec: noteSpec(preset, track, note), rank: order[track] });
    }
  }
  events.sort((a, b) => a.step - b.step || a.rank - b.rank);
  return events.map(({ step, spec }) => ({ step, spec }));
}

/**
 * Sustained harmonic pad of a preset as a `SustainedVoiceSpec`-shaped object
 * (voices + filter + gain 1 — the scheduler applies the pad gain through the
 * engine's gain param so the crossfade can ramp it).
 */
export function buildPadSpec(preset: MusicPresetDef): {
  voices: ToneVoice[];
  filterHz: number;
  gain: number;
} {
  const pad = preset.pad ?? { semitones: [0, 7, 12], gain: 0 };
  return {
    voices: pad.semitones.map((semitones, index) => ({
      type: 'sine' as const,
      freqHz: noteFrequencyHz(preset.rootHz, semitones),
      gain: index === 0 ? 1 : 0.6,
    })),
    filterHz: preset.filterHz,
    gain: 1,
  };
}

/** Look-ahead window and delay clamp from config (single source of truth). */
export const MUSIC_TIMING = {
  lookaheadS: MUSIC_CONFIG.lookaheadS,
  maxScheduleAheadS: MUSIC_CONFIG.maxScheduleAheadS,
} as const;
