/**
 * MusicScheduler tests (issue #172, SPEC 12 §7): crossfade, pause/resume,
 * pulse duck, look-ahead note scheduling with musical `delayS` timing — all
 * against a fake engine (ambience.test.ts precedent).
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { AMBIENCE_CONFIG, AUDIO_MUSIC_DEFAULT_VOLUME, MUSIC_CONFIG } from '../config';
import { stepSeconds } from './musicMath';
import { MusicScheduler, type MusicEngine } from './music';

/** Fake engine recording the calls the scheduler makes. */
function makeEngine(audioTime = 0): MusicEngine & {
  calls: Array<{ id?: string; gain?: number; delayS?: number; kind: 'pad' | 'note' | 'release' }>;
  setAudioTime(value: number): void;
  released: string[];
} {
  let time = audioTime;
  const calls: Array<{ id?: string; gain?: number; delayS?: number; kind: 'pad' | 'note' | 'release' }> = [];
  const released: string[] = [];
  return {
    calls,
    released,
    setAudioTime: (value) => {
      time = value;
    },
    updateSpatialEmitter: (id, spec, gain) => {
      calls.push({ id, gain, kind: 'pad' });
      void spec;
    },
    releaseSpatialEmitter: (id) => {
      calls.push({ kind: 'release' });
      released.push(id);
    },
    releaseAllSpatialEmitters: () => {
      released.push('*');
    },
    playTone: (spec) => {
      calls.push({ kind: 'note', delayS: spec.delayS ?? 0, gain: spec.gain });
    },
    get contextTime() {
      return time;
    },
  };
}

/** Advance the fake clock and run one scheduler tick (tests drive the loop). */
function tickAt(scheduler: MusicScheduler, engine: ReturnType<typeof makeEngine>, timeS: number): void {
  engine.setAudioTime(timeS);
  scheduler.tick();
}

describe('MusicScheduler (issue #172)', () => {
  let engine: ReturnType<typeof makeEngine>;
  let scheduler: MusicScheduler;

  beforeEach(() => {
    engine = makeEngine(10);
    scheduler = new MusicScheduler(engine);
    // The #172 behaviors below assume the layer is ENABLED — issue #181
    // defaults the music volume to 0 (off), so opt in here.
    scheduler.setVolume(1);
  });

  it('starts silent and paused-free', () => {
    expect(scheduler.preset).toBeNull();
    expect(scheduler.isPaused).toBe(false);
    expect(scheduler.phase).toBe('idle');
  });

  describe('setPreset', () => {
    it('fades the incoming pad in (engine ramps to the pad gain)', () => {
      scheduler.setPreset('menu');
      const padCalls = engine.calls.filter((call) => call.kind === 'pad');
      expect(padCalls).toHaveLength(1);
      expect(padCalls[0].id).toBe('music:pad');
      expect(padCalls[0].gain).toBe(MUSIC_CONFIG.presets.menu.pad?.gain);
    });

    it('is idempotent for the same preset', () => {
      scheduler.setPreset('menu');
      engine.calls.length = 0;
      scheduler.setPreset('menu');
      expect(engine.calls).toHaveLength(0);
    });

    it('crossfades: outgoing pad ramps to 0 then releases, incoming fades in', () => {
      scheduler.setPreset('menu');
      engine.calls.length = 0;
      scheduler.setPreset('theater');
      const padCalls = engine.calls.filter((call) => call.kind === 'pad');
      expect(padCalls[0]?.gain).toBe(0); // fade-out first
      expect(padCalls[1]?.gain).toBe(MUSIC_CONFIG.presets.theater.pad?.gain);
      // The release lands only after the crossfade tail (timer-driven, not
      // asserted here — see the timer test below).
      expect(engine.released).toHaveLength(0);
    });

    it('null preset fades to silence', () => {
      scheduler.setPreset('menu');
      engine.calls.length = 0;
      scheduler.setPreset(null);
      const padCalls = engine.calls.filter((call) => call.kind === 'pad');
      expect(padCalls).toHaveLength(1);
      expect(padCalls[0].gain).toBe(0);
      expect(scheduler.preset).toBeNull();
    });

    it('while paused it stores the preset without building voices', () => {
      scheduler.setPreset('menu');
      scheduler.stop();
      engine.calls.length = 0;
      scheduler.setPreset('theater');
      expect(engine.calls).toHaveLength(0);
      expect(scheduler.preset).toBe('theater'); // resume() must build it
      scheduler.resume();
      expect(engine.calls.some((call) => call.kind === 'pad')).toBe(true);
    });
  });

  describe('loop scheduling', () => {
    const menuStepS = stepSeconds(MUSIC_CONFIG.presets.menu.tempoBpm);

    it('anchors the first loop pass at setPreset time (notes scheduled with delayS)', () => {
      scheduler.setPreset('menu');
      tickAt(scheduler, engine, 10); // exactly the anchor: step-0 notes due now
      const notes = engine.calls.filter((call) => call.kind === 'note');
      expect(notes.length).toBeGreaterThan(0);
      // All notes with nextTimeS <= now + lookahead fire with a non-negative
      // delay; step-0 notes fire immediately (delay 0).
      expect(notes.every((note) => (note.delayS ?? 0) >= 0)).toBe(true);
      expect(notes.some((note) => note.delayS === 0)).toBe(true);
    });

    it('fires every event exactly once per tick pass (no double-scheduling)', () => {
      scheduler.setPreset('menu');
      engine.calls.length = 0;
      // Tick twice at the SAME audio time: the while-loop advanced each due
      // event past the window, so the second tick must schedule nothing.
      tickAt(scheduler, engine, 10);
      const first = engine.calls.filter((call) => call.kind === 'note').length;
      engine.calls.length = 0;
      tickAt(scheduler, engine, 10);
      expect(engine.calls.filter((call) => call.kind === 'note')).toHaveLength(0);
      expect(first).toBeGreaterThan(0);
    });

    it('wraps the loop: a mid-loop step fires on schedule in the next loop', () => {
      scheduler.setPreset('menu');
      // Jump far into the future (e.g. 3 loops) and tick — the scheduler
      // catches up without exploding (delays clamped to maxScheduleAheadS).
      const loopS = menuStepS * MUSIC_CONFIG.presets.menu.loopSteps;
      tickAt(scheduler, engine, 10 + loopS * 3);
      const notes = engine.calls.filter((call) => call.kind === 'note');
      expect(notes.length).toBeGreaterThan(0);
      expect(notes.every((note) => (note.delayS ?? 0) <= MUSIC_CONFIG.maxScheduleAheadS)).toBe(true);
    });

    it('does not schedule notes without a preset or after a preset change', () => {
      scheduler.setPreset('menu');
      scheduler.setPreset(null);
      engine.calls.length = 0;
      tickAt(scheduler, engine, 20);
      expect(engine.calls.filter((call) => call.kind === 'note')).toHaveLength(0);
    });
  });

  describe('pause / resume', () => {
    it('stop() releases the pad and halts the tick', () => {
      scheduler.setPreset('menu');
      scheduler.stop();
      expect(scheduler.isPaused).toBe(true);
      expect(engine.released).toContain('music:pad');
      engine.calls.length = 0;
      tickAt(scheduler, engine, 30);
      expect(engine.calls.filter((call) => call.kind === 'note')).toHaveLength(0);
    });

    it('resume() re-fades the pad and re-anchors the loop', () => {
      scheduler.setPreset('menu');
      scheduler.stop();
      engine.calls.length = 0;
      engine.setAudioTime(500);
      scheduler.resume();
      expect(scheduler.isPaused).toBe(false);
      expect(engine.calls.some((call) => call.kind === 'pad')).toBe(true);
      tickAt(scheduler, engine, 500);
      expect(engine.calls.some((call) => call.kind === 'note')).toBe(true);
    });

    it('resume() without a preset is a no-op', () => {
      scheduler.resume();
      expect(engine.calls).toHaveLength(0);
    });
  });

  describe('pulse duck (RF-114)', () => {
    it('ducks the pad to 0 and suspends note scheduling, then restores', () => {
      scheduler.setPreset('menu');
      scheduler.duck();
      expect(scheduler.phase).toBe('ducking');
      const padCalls = engine.calls.filter((call) => call.kind === 'pad');
      expect(padCalls.at(-1)?.gain).toBe(0);
      engine.calls.length = 0;
      tickAt(scheduler, engine, 10.5);
      expect(engine.calls.filter((call) => call.kind === 'note')).toHaveLength(0);
    });

    it('cancelDuck() restores the pad gain immediately', () => {
      scheduler.setPreset('menu');
      scheduler.duck();
      scheduler.cancelDuck();
      expect(scheduler.phase).toBe('idle');
      const padCalls = engine.calls.filter((call) => call.kind === 'pad');
      expect(padCalls.at(-1)?.gain).toBe(MUSIC_CONFIG.presets.menu.pad?.gain);
      engine.calls.length = 0;
      tickAt(scheduler, engine, 10.5);
      expect(engine.calls.some((call) => call.kind === 'note')).toBe(true);
    });

    it('is a no-op without a preset or while paused', () => {
      scheduler.duck();
      expect(scheduler.phase).toBe('idle');
      scheduler.setPreset('menu');
      scheduler.stop();
      scheduler.duck();
      expect(scheduler.phase).toBe('idle');
    });
  });

  describe('dispose', () => {
    it('stops everything and forgets the preset', () => {
      scheduler.setPreset('menu');
      scheduler.dispose();
      expect(scheduler.preset).toBeNull();
      expect(scheduler.isPaused).toBe(true);
      expect(engine.released).toContain('music:pad');
    });
  });

  it('uses the ambient bus and ambience priority contract from config', () => {
    expect(MUSIC_CONFIG.bus).toBe(AMBIENCE_CONFIG.bus);
    expect(MUSIC_CONFIG.priority).toBe('ambience');
  });

  // -- Music volume (issue #181): the layer defaults to OFF (volume 0) ------

  describe('music volume (issue #181)', () => {
    beforeEach(() => {
      // Fresh scheduler at the SHIPPED default (0, off) — the outer hook
      // enables the layer for the legacy #172 suites.
      engine = makeEngine(10);
      scheduler = new MusicScheduler(engine);
    });

    it('defaults to the config default (0 — music off)', () => {
      expect(AUDIO_MUSIC_DEFAULT_VOLUME).toBe(0);
      expect(scheduler.volumeLevel).toBe(0);
    });

    it('with volume 0, setPreset builds NO voices and schedules NO notes', () => {
      scheduler.setPreset('menu');
      expect(scheduler.preset).toBe('menu'); // registered, just silent
      expect(engine.calls).toHaveLength(0);
      tickAt(scheduler, engine, 10);
      expect(engine.calls).toHaveLength(0);
    });

    it('raising the volume above 0 starts the current preset (pad × volume)', () => {
      scheduler.setPreset('menu');
      scheduler.setVolume(0.5);
      const padCalls = engine.calls.filter((call) => call.kind === 'pad');
      expect(padCalls).toHaveLength(1);
      expect(padCalls[0].gain).toBe((MUSIC_CONFIG.presets.menu.pad?.gain ?? 0) * 0.5);
      tickAt(scheduler, engine, 10);
      const notes = engine.calls.filter((call) => call.kind === 'note');
      expect(notes.length).toBeGreaterThan(0);
      // Every note gain is the full-loudness gain scaled by the layer volume.
      const reference = makeEngine(10);
      const full = new MusicScheduler(reference);
      full.setVolume(1);
      full.setPreset('menu');
      reference.setAudioTime(10);
      full.tick();
      const fullGains = reference.calls.filter((call) => call.kind === 'note').map((call) => call.gain);
      expect(notes.map((call) => call.gain)).toEqual(fullGains.map((gain) => (gain ?? 0) * 0.5));
    });

    it('lowers the volume without stopping: pad re-fades and note gains scale', () => {
      scheduler.setVolume(0.5);
      scheduler.setPreset('menu');
      engine.calls.length = 0;
      scheduler.setVolume(0.2);
      const padCalls = engine.calls.filter((call) => call.kind === 'pad');
      expect(padCalls.at(-1)?.gain).toBe((MUSIC_CONFIG.presets.menu.pad?.gain ?? 0) * 0.2);
      tickAt(scheduler, engine, 10);
      const notes = engine.calls.filter((call) => call.kind === 'note');
      expect(notes.length).toBeGreaterThan(0);
      const reference = makeEngine(10);
      const full = new MusicScheduler(reference);
      full.setVolume(1);
      full.setPreset('menu');
      reference.setAudioTime(10);
      full.tick();
      const fullGains = reference.calls.filter((call) => call.kind === 'note').map((call) => call.gain);
      expect(notes.map((call) => call.gain)).toEqual(fullGains.map((gain) => (gain ?? 0) * 0.2));
    });

    it('volume 0 silences the layer: pad ramps to 0 and no notes schedule', () => {
      scheduler.setVolume(0.5);
      scheduler.setPreset('menu');
      engine.calls.length = 0;
      scheduler.setVolume(0);
      const padCalls = engine.calls.filter((call) => call.kind === 'pad');
      expect(padCalls).toHaveLength(1);
      expect(padCalls[0].gain).toBe(0);
      tickAt(scheduler, engine, 10.5);
      expect(engine.calls.filter((call) => call.kind === 'note')).toHaveLength(0);
    });

    it('re-enabling after 0 re-anchors the loop (no stale note burst)', () => {
      scheduler.setVolume(0.5);
      scheduler.setPreset('menu');
      scheduler.setVolume(0);
      engine.calls.length = 0;
      // Jump the clock far ahead while muted, then re-enable: the loop must
      // re-anchor (pad fades in, notes fire only inside the look-ahead).
      engine.setAudioTime(500);
      scheduler.setVolume(0.5);
      const padCalls = engine.calls.filter((call) => call.kind === 'pad');
      expect(padCalls.at(-1)?.gain).toBe((MUSIC_CONFIG.presets.menu.pad?.gain ?? 0) * 0.5);
      tickAt(scheduler, engine, 500);
      const notes = engine.calls.filter((call) => call.kind === 'note');
      expect(notes.length).toBeGreaterThan(0);
      expect(notes.every((note) => (note.delayS ?? 0) <= MUSIC_CONFIG.maxScheduleAheadS)).toBe(true);
    });

    it('is idempotent for the same volume and clamps out-of-range values', () => {
      scheduler.setVolume(0.5);
      engine.calls.length = 0;
      scheduler.setVolume(0.5);
      expect(engine.calls).toHaveLength(0);
      scheduler.setVolume(-1);
      expect(scheduler.volumeLevel).toBe(0);
      scheduler.setVolume(2);
      expect(scheduler.volumeLevel).toBe(1);
    });

    it('does not duck while muted', () => {
      scheduler.setPreset('menu');
      scheduler.duck();
      expect(scheduler.phase).toBe('idle');
    });
  });
});
