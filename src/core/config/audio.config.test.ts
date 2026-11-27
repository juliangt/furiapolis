/**
 * Music preset config validation (issue #172, SPEC 12 §7): the scheduler in
 * `core/audio/music.ts` is data-driven, so a malformed preset would fail at
 * runtime in a scene. These tests pin the structural contract at config
 * level: note steps inside the loop, sane tunables, and the harmonic
 * tie-in with Armonía Cero (`harmonyZero`'s chord = the ending-mediador
 * pad voicing over the same 220 Hz root).
 */
import { describe, expect, it } from 'vitest';

import { AMBIENCE_CONFIG, AUDIO_CONFIG, AUDIO_MUSIC_DEFAULT_VOLUME, MUSIC_CONFIG, STING_CONFIG } from './audio.config';

/** Every track of a preset that holds notes. */
const TRACK_KEYS = ['melody', 'guitar', 'bass'] as const;

function eachNote(
  presetId: keyof typeof MUSIC_CONFIG.presets,
  visit: (track: string, note: { step: number; semitones: number; durationSteps: number }, index: number) => void,
): void {
  const preset = MUSIC_CONFIG.presets[presetId];
  for (const track of TRACK_KEYS) {
    preset[track].notes.forEach((note, index) => visit(track, note, index));
  }
}

describe('MUSIC_CONFIG (issue #172)', () => {
  it('defaults the music volume to 0 — background music starts OFF (issue #181)', () => {
    expect(AUDIO_MUSIC_DEFAULT_VOLUME).toBe(0);
    expect(AUDIO_CONFIG.musicVolumeDefault).toBe(AUDIO_MUSIC_DEFAULT_VOLUME);
  });

  it('declares the required scene presets', () => {
    expect(Object.keys(MUSIC_CONFIG.presets).sort()).toEqual(
      [
        'menu',
        'confiteria',
        'docks',
        'avenue',
        'theater',
        'ending-mediador',
        'ending-torre-cristal',
        'ending-subsuelo-hierro',
        'subte',
      ].sort(),
    );
  });

  it('has sane global tunables', () => {
    expect(MUSIC_CONFIG.bus).toBe('ambient'); // layered over stratum ambience (D-16 intact)
    expect(MUSIC_CONFIG.priority).toBe('ambience');
    expect(MUSIC_CONFIG.crossfadeS).toBeGreaterThan(0);
    expect(MUSIC_CONFIG.lookaheadS).toBeGreaterThan(0);
    expect(MUSIC_CONFIG.schedulerIntervalMs).toBeGreaterThan(0);
    expect(MUSIC_CONFIG.maxScheduleAheadS).toBeGreaterThanOrEqual(MUSIC_CONFIG.lookaheadS);
  });

  describe.each(Object.keys(MUSIC_CONFIG.presets))('preset %s', (presetId) => {
    const preset = MUSIC_CONFIG.presets[presetId as keyof typeof MUSIC_CONFIG.presets];

    it('has sane tempo / root / loop / loudness', () => {
      expect(preset.tempoBpm).toBeGreaterThanOrEqual(60);
      expect(preset.tempoBpm).toBeLessThanOrEqual(140);
      expect(preset.rootHz).toBeGreaterThan(0);
      expect(preset.loopSteps).toBeGreaterThan(0);
      expect(preset.loopSteps % 4).toBe(0); // whole 2×4 bars
      expect(preset.gain).toBeGreaterThan(0);
      expect(preset.gain).toBeLessThanOrEqual(1);
      expect(preset.filterHz).toBeGreaterThanOrEqual(200);
    });

    it('keeps every note inside the loop with positive durations', () => {
      eachNote(presetId as keyof typeof MUSIC_CONFIG.presets, (_track, note) => {
        expect(Number.isInteger(note.step)).toBe(true);
        expect(note.step).toBeGreaterThanOrEqual(0);
        expect(note.step).toBeLessThan(preset.loopSteps);
        expect(Number.isInteger(note.durationSteps)).toBe(true);
        expect(note.durationSteps).toBeGreaterThan(0);
        expect(Number.isInteger(note.semitones)).toBe(true);
      });
    });

    it('keeps track and pad gains within the mixer range', () => {
      for (const track of TRACK_KEYS) {
        expect(preset[track].gain).toBeGreaterThan(0);
        expect(preset[track].gain).toBeLessThanOrEqual(1);
        expect(preset[track].notes.length).toBeGreaterThan(0);
      }
      if (preset.pad) {
        expect(preset.pad.gain).toBeGreaterThan(0);
        expect(preset.pad.gain).toBeLessThanOrEqual(1);
        expect(preset.pad.semitones.length).toBeGreaterThanOrEqual(3); // a chord, not a unison
      }
    });

    it('sorts notes by step within each track (deterministic scheduling)', () => {
      for (const track of TRACK_KEYS) {
        const steps = preset[track].notes.map((note) => note.step);
        expect(steps).toEqual([...steps].sort((a, b) => a - b));
      }
    });
  });

  it('keeps every preset at the harmonyZero root so endings resolve into Armonía Cero', () => {
    const { baseHz } = STING_CONFIG.harmonyZero;
    for (const preset of Object.values(MUSIC_CONFIG.presets)) {
      expect(preset.rootHz).toBe(baseHz);
    }
  });

  it('extends the harmonyZero chord exactly in the mediador ending pad', () => {
    // harmonyZero ratios [1, 1.25, 1.5, 2] over 220 Hz in semitones over the
    // root: 0 (1), 4 (5/4 ≈ major third), 7 (3/2 = fifth), 12 (octave).
    const { baseHz, ratios } = STING_CONFIG.harmonyZero;
    const expected = ratios.map((ratio) => Math.round(12 * Math.log2(ratio)));
    expect(MUSIC_CONFIG.presets['ending-mediador'].pad?.semitones).toEqual(expected);
    expect(MUSIC_CONFIG.presets['ending-mediador'].rootHz).toBe(baseHz);
  });

  it('renders the subte flavor darker and quieter than the menu theme it echoes', () => {
    expect(MUSIC_CONFIG.presets.subte.filterHz).toBeLessThan(MUSIC_CONFIG.presets.menu.filterHz);
    expect(MUSIC_CONFIG.presets.subte.gain).toBeLessThan(MUSIC_CONFIG.presets.menu.gain);
  });

  it('declares pads on every preset (crossfade beds; subte faintest)', () => {
    for (const [id, preset] of Object.entries(MUSIC_CONFIG.presets)) {
      expect(preset.pad, `preset ${id} should declare a pad`).toBeDefined();
    }
    expect(MUSIC_CONFIG.presets.subte.pad!.gain).toBeLessThan(MUSIC_CONFIG.presets.menu.pad!.gain);
  });

  it('keeps the theater arrangement the fullest (most notes of the levels)', () => {
    const count = (id: keyof typeof MUSIC_CONFIG.presets) =>
      TRACK_KEYS.reduce(
        (sum, track) => sum + MUSIC_CONFIG.presets[id][track].notes.length,
        0,
      );
    expect(count('theater')).toBeGreaterThan(count('avenue'));
    expect(count('theater')).toBeGreaterThan(count('docks'));
  });

  it('ducks the music under the pulse with the ambience timings (RF-114)', () => {
    expect(MUSIC_CONFIG.duckWithAmbience).toBe(true);
    // Crossfades stay within the ambience contract family (3 s stratum fade).
    expect(MUSIC_CONFIG.crossfadeS).toBeGreaterThan(0);
    expect(MUSIC_CONFIG.crossfadeS).toBeLessThanOrEqual(AMBIENCE_CONFIG.crossfadeS);
  });
});
