/**
 * Pure music-scheduling math tests (issue #172, SPEC 12 §7).
 */
import { describe, expect, it } from 'vitest';

import { MUSIC_CONFIG } from '../config';
import {
  advanceLoop,
  buildLoopSchedule,
  buildPadSpec,
  firstOccurrenceS,
  loopSeconds,
  MUSIC_ENVELOPE,
  noteFrequencyHz,
  noteReleaseS,
  noteSpec,
  scheduleDelayS,
  stepSeconds,
} from './musicMath';

const MENU = MUSIC_CONFIG.presets.menu;

describe('musicMath (issue #172)', () => {
  describe('tempo math', () => {
    it('derives the eighth-note grid from BPM (a quarter is 60/bpm)', () => {
      expect(stepSeconds(120)).toBeCloseTo(0.25, 10); // eighth of a 0.5 s quarter
      expect(stepSeconds(MENU.tempoBpm)).toBeCloseTo(30 / 84, 10);
    });

    it('derives the loop length from steps × step duration', () => {
      expect(loopSeconds(MENU)).toBeCloseTo(MENU.loopSteps * stepSeconds(MENU.tempoBpm), 10);
      expect(loopSeconds({ loopSteps: 32, tempoBpm: 120 })).toBeCloseTo(8, 10);
    });

    it('advances occurrences by exactly one loop', () => {
      expect(advanceLoop(10, 8)).toBe(18);
    });
  });

  describe('pitch math', () => {
    it('maps semitones over the root with equal temperament', () => {
      expect(noteFrequencyHz(220, 0)).toBeCloseTo(220, 8);
      expect(noteFrequencyHz(220, 12)).toBeCloseTo(440, 8);
      expect(noteFrequencyHz(220, 7)).toBeCloseTo(220 * 1.498307, 4); // fifth
      expect(noteFrequencyHz(220, 4)).toBeCloseTo(220 * 1.259921, 4); // major third
    });

    it('keeps descending semitones below the root (bass line)', () => {
      expect(noteFrequencyHz(220, -12)).toBeCloseTo(110, 8);
    });
  });

  describe('schedule delay', () => {
    it('is exact for future targets', () => {
      expect(scheduleDelayS(10.5, 10, 1)).toBeCloseTo(0.5, 10);
    });

    it('never negative (overdue notes play immediately)', () => {
      expect(scheduleDelayS(9, 10, 1)).toBe(0);
    });

    it('clamped to the pause-gap maximum', () => {
      expect(scheduleDelayS(100, 10, 2)).toBe(2);
    });
  });

  describe('loop anchoring', () => {
    it('places a step stepS seconds after the anchor on the first pass', () => {
      expect(firstOccurrenceS(100, 3, 0.25)).toBeCloseTo(100.75, 10);
      expect(firstOccurrenceS(100, 0, 0.25)).toBeCloseTo(100, 10);
    });
  });

  describe('note specs', () => {
    it('builds the melody as a detuned saw reed through the preset filter', () => {
      const note = { step: 0, semitones: 12, durationSteps: 2 };
      const spec = noteSpec(MENU, 'melody', note);
      expect(spec.voices[0]).toMatchObject({ type: 'sawtooth', freqHz: 440 });
      expect(spec.voices[1]?.detuneCents).toBe(7);
      expect(spec.filterHz).toBe(MENU.filterHz);
      expect(spec.attackS).toBe(MUSIC_ENVELOPE.melody.attackS);
    });

    it('scales the note gain through preset and track gains', () => {
      const note = { step: 0, semitones: 0, durationSteps: 1, gain: 0.5 };
      expect(noteSpec(MENU, 'melody', note).gain).toBeCloseTo(MENU.gain * MENU.melody.gain * 0.5, 10);
      expect(noteSpec(MENU, 'bass', { step: 0, semitones: -12, durationSteps: 3 }).gain).toBeCloseTo(
        MENU.gain * MENU.bass.gain,
        10,
      );
    });

    it('sizes duration from the step grid and caps the release tail', () => {
      const long = noteSpec(MENU, 'guitar', { step: 0, semitones: 0, durationSteps: 4 });
      expect(long.durationS).toBeCloseTo(4 * stepSeconds(MENU.tempoBpm), 10);
      expect(long.releaseS).toBe(MUSIC_ENVELOPE.guitar.maxReleaseS);
      // Short notes: the release never spans more than half the slot.
      const short = noteSpec(MENU, 'guitar', { step: 0, semitones: 0, durationSteps: 1 });
      expect(short.releaseS).toBeCloseTo(noteReleaseS(short.durationS, MUSIC_ENVELOPE.guitar.maxReleaseS), 10);
      expect(short.releaseS).toBeLessThanOrEqual(short.durationS * 0.5);
    });

    it('renders the bass as a plain low sine', () => {
      const spec = noteSpec(MENU, 'bass', { step: 0, semitones: -12, durationSteps: 3 });
      expect(spec.voices).toHaveLength(1);
      expect(spec.voices[0]).toMatchObject({ type: 'sine', freqHz: 110 });
    });
  });

  describe('buildLoopSchedule', () => {
    const menu = MUSIC_CONFIG.presets.menu;
    const expectedNotes = menu.melody.notes.length + menu.guitar.notes.length + menu.bass.notes.length;

    it('expands every note of every track exactly once', () => {
      expect(buildLoopSchedule(menu)).toHaveLength(expectedNotes);
    });

    it('sorts by step, melody before accompaniment at equal steps', () => {
      const schedule = buildLoopSchedule(MUSIC_CONFIG.presets.confiteria);
      for (let i = 1; i < schedule.length; i++) {
        expect(schedule[i].step).toBeGreaterThanOrEqual(schedule[i - 1].step);
        if (schedule[i].step === schedule[i - 1].step) {
          // Same step: the earlier entry must not be a bass after melody.
          const isMelodyFirst = schedule[i - 1].spec.voices[0]?.type === 'sawtooth';
          expect(isMelodyFirst || schedule[i].spec.voices[0]?.type !== 'sawtooth').toBe(true);
        }
      }
    });

    it('keeps all steps inside the loop', () => {
      for (const preset of Object.values(MUSIC_CONFIG.presets)) {
        for (const event of buildLoopSchedule(preset)) {
          expect(event.step).toBeGreaterThanOrEqual(0);
          expect(event.step).toBeLessThan(preset.loopSteps);
        }
      }
    });
  });

  describe('buildPadSpec', () => {
    it('voices the pad chord over the root, root strongest', () => {
      const pad = buildPadSpec(MUSIC_CONFIG.presets['ending-mediador']);
      expect(pad.voices[0]).toMatchObject({ freqHz: 220, gain: 1 });
      // harmonyZero chord degrees (ET): 0 / 4 / 7 / 12 semitones — the
      // just-intonation sting ratios land within a few cents of these.
      expect(pad.voices.map((voice) => voice.freqHz)).toEqual([
        220,
        expect.closeTo(277.18, 1),
        expect.closeTo(329.63, 1),
        440,
      ]);
      expect(pad.filterHz).toBe(MUSIC_CONFIG.presets['ending-mediador'].filterHz);
      expect(pad.gain).toBe(1); // the scheduler applies the pad gain via ramps
    });

    it('falls back to an open fifth when a preset lacks a pad', () => {
      const pad = buildPadSpec({ ...MUSIC_CONFIG.presets.menu, pad: undefined });
      expect(pad.voices[0]?.freqHz).toBeCloseTo(220, 8);
      expect(pad.voices[1]?.freqHz).toBeCloseTo(220 * 1.498307, 3);
      expect(pad.voices[2]?.freqHz).toBeCloseTo(440, 8);
    });
  });
});
