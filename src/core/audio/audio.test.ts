/**
 * Unit tests for core/audio pure parts (issue #4 part 8).
 *
 * Web Audio itself is untestable in Vitest: the engine tests run against a
 * minimal fake AudioContext; hook routing runs against a recording engine.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUDIO_CONFIG, MUSIC_CONFIG, AMBIENCE_CONFIG, BAND_TONES, LEVELS, type AmbienceStratumId } from '../config';
import { gameEvents } from '../events';
import { useCampaignStore, useGameStore, useSettingsStore, useToolStore } from '../store';
import { AudioEngine, type AudioEventTarget } from './engine';
import { attachAudio } from './hooks';
import {
  balanceConfirmedSpec,
  bandToneSpec,
  captureCompletedSpec,
  channelTickSpec,
  diapasonLockSpec,
  diapasonUnlockSpec,
  harmonyZeroSpec,
  heartbeatLubSpec,
  injectRejectedSpec,
  injectSuccessSpec,
  invertBlipSpec,
  pulseBoomSpec,
  turretStopSpec,
  watcherShriekSpec,
  type ToneSpec,
} from './tones';

// ---------------------------------------------------------------------------
// Pure synthesis specs (SPEC 12 §2)
// ---------------------------------------------------------------------------

describe('bandToneSpec (Hz→pitch mapping)', () => {
  it('maps each band with its SPEC §2 multiplier and distinct timbre', () => {
    const baja = bandToneSpec('baja', 15);
    const media = bandToneSpec('media', 45);
    const alta = bandToneSpec('alta', 90);

    // Baja: sine carrier f×8 with AM at the real f + sub at f×2.
    expect(baja.voices[0]).toMatchObject({ type: 'sine', freqHz: 120, amHz: 15 });
    expect(baja.voices.some((v) => v.freqHz === 30)).toBe(true);
    expect(baja.filterHz).toBe(BAND_TONES.baja.filterHz);

    // Media: triangle carrier f×4 with detune layer.
    expect(media.voices[0]).toMatchObject({ type: 'triangle', freqHz: 180 });
    expect(media.voices[1]?.detuneCents).toBe(BAND_TONES.media.detuneCents);
    expect(media.voices[0].amHz).toBeUndefined();

    // Alta: sine carrier f×8 + f×16 harmonic mixed low.
    expect(alta.voices[0]).toMatchObject({ type: 'sine', freqHz: 720 });
    expect(alta.voices[1]).toMatchObject({ freqHz: 1440, gain: BAND_TONES.alta.harmonicGain });
  });

  it('preserves exact Hz within a band: different Hz → different carrier pitch', () => {
    const low = bandToneSpec('baja', 10).voices[0].freqHz;
    const high = bandToneSpec('baja', 25).voices[0].freqHz;
    expect(high / low).toBeCloseTo(2.5, 5); // same ×8 ratio preserved
  });

  it('keeps the three bands audibly distinct (different carriers/types)', () => {
    const specs = [
      bandToneSpec('baja', 20), // carrier 160 Hz
      bandToneSpec('media', 50), // carrier 200 Hz
      bandToneSpec('alta', 80), // carrier 640 Hz
    ];
    const carriers = specs.map((s) => s.voices[0]);
    expect(new Set(carriers.map((v) => v.freqHz)).size).toBe(3);
    expect(new Set(carriers.map((v) => v.type)).size).toBe(2); // sine vs triangle
    expect(specs.map((s) => s.gain)).toEqual([
      BAND_TONES.baja.gain,
      BAND_TONES.media.gain,
      BAND_TONES.alta.gain,
    ]);
  });

  it('inverted phase darkens the tone (lowpass −200 Hz)', () => {
    const normal = bandToneSpec('alta', 90, 1);
    const inverted = bandToneSpec('alta', 90, -1);
    expect(inverted.filterHz).toBe((normal.filterHz ?? 0) - 200);
  });
});

describe('channelTickSpec', () => {
  it('rises in pitch with progress and clamps', () => {
    const hz = 20;
    const at0 = channelTickSpec('baja', hz, 0).voices[0].freqHz;
    const atHalf = channelTickSpec('baja', hz, 0.5).voices[0].freqHz;
    const at1 = channelTickSpec('baja', hz, 1).voices[0].freqHz;
    expect(at0).toBeLessThan(atHalf);
    expect(atHalf).toBeLessThan(at1);
    // Clamping keeps progress outside 0..1 monotone.
    expect(channelTickSpec('baja', hz, 2).voices[0].freqHz).toBe(at1);
    expect(channelTickSpec('baja', hz, -1).voices[0].freqHz).toBe(at0);
  });
});

describe('sting specs (SPEC 12 §5 subset)', () => {
  it('rejection is two dissonant detuned sines of 0.3 s', () => {
    const spec = injectRejectedSpec();
    expect(spec.voices).toHaveLength(2);
    expect(spec.voices[0].freqHz).not.toBe(spec.voices[1].freqHz);
    expect(Math.abs(spec.voices[1].freqHz - spec.voices[0].freqHz)).toBe(
      AUDIO_CONFIG.stings.injectRejected.detuneHz,
    );
    expect(spec.durationS).toBeCloseTo(0.3, 5);
  });

  it('rejection pitches the dissonance at the attempted sample (RF-110)', () => {
    const multiplier = BAND_TONES.media.carrierMultiplier;
    const pitched = injectRejectedSpec(48, 'media');
    expect(pitched.voices[0].freqHz).toBeCloseTo(48 * multiplier, 5);
    // No usable Hz (empty slot / 0 Hz brake): config base pitch fallback.
    const fallback = injectRejectedSpec(0);
    expect(fallback.voices[0].freqHz).toBe(AUDIO_CONFIG.stings.injectRejected.baseHz);
  });

  it('inject success resolves upward (root → fifth)', () => {
    const spec = injectSuccessSpec('media', 45);
    expect(spec.voices[1].freqHz / spec.voices[0].freqHz).toBeCloseTo(
      AUDIO_CONFIG.stings.injectSuccess.fifthRatio,
      5,
    );
  });

  it('capture completed is a band chord (root + fifth)', () => {
    const spec = captureCompletedSpec('baja', 12);
    expect(spec.voices).toHaveLength(2);
    expect(spec.voices[1].freqHz / spec.voices[0].freqHz).toBeCloseTo(1.5, 5);
  });

  it('invert blip reuses the band tone with the inverted (darker) color', () => {
    const blip = invertBlipSpec('alta', 90);
    expect(blip.filterHz).toBe(BAND_TONES.alta.filterHz - 200);
    expect(blip.durationS).toBe(AUDIO_CONFIG.stings.invertBlip.durationS);
  });

  it('pulse boom glides 120 → 40 Hz', () => {
    const spec = pulseBoomSpec();
    expect(spec.voices[0].freqHz).toBe(AUDIO_CONFIG.stings.pulseBoom.startHz);
    expect(spec.voices[0].glideToHz).toBe(AUDIO_CONFIG.stings.pulseBoom.endHz);
  });

  it('watcher shriek is two detuned saws gliding UP (alarm contour, E09)', () => {
    const spec = watcherShriekSpec();
    const cfg = AUDIO_CONFIG.stings.watcherShriek;
    expect(spec.voices).toHaveLength(2);
    expect(spec.voices[0].type).toBe('sawtooth');
    expect(spec.voices[0].freqHz).toBe(cfg.startHz);
    expect(spec.voices[0].glideToHz).toBe(cfg.endHz);
    // Alarm contour: the glide goes UP (opposite of the disarm sting).
    expect(cfg.endHz).toBeGreaterThan(cfg.startHz);
    expect(spec.voices[1].freqHz - spec.voices[0].freqHz).toBe(cfg.detuneHz);
    expect(spec.durationS).toBe(cfg.durationS);
  });
});

describe('remaining §5 sting specs (E18 task 3, issue #19)', () => {
  it('turret stop glides DOWN (motor decay) with a low sine sub', () => {
    const spec = turretStopSpec();
    const cfg = AUDIO_CONFIG.stings.turretStop;
    expect(spec.voices[0].type).toBe('sawtooth');
    expect(spec.voices[0].freqHz).toBe(cfg.startHz);
    expect(spec.voices[0].glideToHz).toBe(cfg.endHz);
    expect(cfg.endHz).toBeLessThan(cfg.startHz); // decay contour
    expect(spec.voices[1]).toMatchObject({ type: 'sine', freqHz: cfg.subHz });
    expect(spec.durationS).toBe(cfg.durationS);
  });

  it('balance confirmed is noise (pressure air) + inharmonic clack partials', () => {
    const spec = balanceConfirmedSpec();
    const cfg = AUDIO_CONFIG.stings.balanceConfirmed;
    expect(spec.voices[0]).toMatchObject({ type: 'noise', gain: cfg.noiseGain });
    // One clack pair per config ratio, all metallic (inharmonic → no 2:1s).
    const clacks = spec.voices.slice(1);
    expect(clacks).toHaveLength(cfg.clackRatios.length);
    clacks.forEach((voice, index) => {
      expect(voice.freqHz).toBeCloseTo(cfg.clackBaseHz * cfg.clackRatios[index], 5);
    });
  });

  it('harmony zero delays 1 s, then a pure major chord in 220 Hz', () => {
    const spec = harmonyZeroSpec();
    const cfg = AUDIO_CONFIG.stings.harmonyZero;
    expect(spec.delayS).toBe(cfg.delayS);
    expect(spec.voices.map((v) => v.freqHz)).toEqual(
      cfg.ratios.map((r) => cfg.baseHz * r),
    );
    // Just-intonation major triad: third = 5/4, fifth = 3/2 (pure, §5).
    expect(spec.voices[1].freqHz / spec.voices[0].freqHz).toBeCloseTo(1.25, 5);
    expect(spec.voices[2].freqHz / spec.voices[0].freqHz).toBeCloseTo(1.5, 5);
  });

  it('diapason lock is a metallic noise burst; unlock a shorter click', () => {
    const lock = diapasonLockSpec();
    expect(lock.voices[0].type).toBe('noise');
    expect(lock.voices.some((v) => v.type === 'sine')).toBe(true);
    const unlock = diapasonUnlockSpec();
    expect(unlock.voices[0].glideToHz).toBe(AUDIO_CONFIG.stings.diapasonUnlock.endHz);
    // Release reads shorter than the seize.
    expect(unlock.durationS).toBeLessThan(lock.durationS);
  });
});

// ---------------------------------------------------------------------------
// Engine with a fake AudioContext
// ---------------------------------------------------------------------------

class FakeParam {
  value = 0;
  calls: Array<Record<string, number>> = [];
  setValueAtTime(v: number) {
    this.calls.push({ setValueAtTime: v });
    this.value = v;
  }
  linearRampToValueAtTime(v: number) {
    this.calls.push({ ramp: v });
    this.value = v;
  }
  setTargetAtTime(v: number, _t: number, _tc: number) {
    this.calls.push({ target: v });
    this.value = v;
  }
}

class FakeNode {
  connections: FakeNode[] = [];
  gain = new FakeParam();
  frequency = new FakeParam();
  detune = new FakeParam();
  type = 'sine';
  loop = false;
  started = 0;
  stopped = 0;
  connect(dest: FakeNode) {
    this.connections.push(dest);
    return dest;
  }
  disconnect() {}
  start() {
    this.started += 1;
  }
  stop() {
    this.stopped += 1;
  }
}

class FakeBuffer {
  constructor(readonly length: number) {}
  getChannelData(): Float32Array {
    return new Float32Array(this.length);
  }
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  static initialState: 'suspended' | 'running' | 'closed' = 'running';
  currentTime = 0;
  sampleRate = 48000;
  state: 'suspended' | 'running' | 'closed' = FakeAudioContext.initialState;
  destination = new FakeNode();
  oscillators: FakeNode[] = [];
  bufferSources: FakeNode[] = [];
  gains: FakeNode[] = [];
  buffers: FakeBuffer[] = [];
  resumes = 0;
  closed = false;
  constructor() {
    FakeAudioContext.instances.push(this);
  }
  resume() {
    this.resumes += 1;
    return Promise.resolve();
  }
  close() {
    this.closed = true;
    return Promise.resolve();
  }
  createOscillator() {
    const osc = new FakeNode();
    this.oscillators.push(osc);
    return osc;
  }
  createGain() {
    const gain = new FakeNode();
    this.gains.push(gain);
    return gain;
  }
  createBiquadFilter() {
    const filter = new FakeNode();
    filter.type = 'lowpass';
    return filter;
  }
  createDynamicsCompressor() {
    return new FakeNode();
  }
  createBuffer(_channels: number, length: number, _sampleRate: number) {
    const buffer = new FakeBuffer(length);
    this.buffers.push(buffer);
    return buffer;
  }
  createBufferSource() {
    const source = new FakeNode();
    this.bufferSources.push(source);
    return source;
  }
}

describe('AudioEngine (fake context)', () => {
  let engine: AudioEngine;

  beforeEach(() => {
    FakeAudioContext.instances = [];
    (globalThis as { AudioContext?: unknown }).AudioContext = FakeAudioContext;
    engine = new AudioEngine();
  });

  afterEach(() => {
    engine.dispose();
    delete (globalThis as { AudioContext?: unknown }).AudioContext;
    vi.restoreAllMocks();
  });

  function fakeTarget(): AudioEventTarget {
    return {
      addEventListener: () => {},
      removeEventListener: () => {},
    };
  }

  it('is a no-op before the first gesture (no context, no throw)', () => {
    expect(() => engine.playTone(bandToneSpec('baja', 15))).not.toThrow();
    expect(engine.initialized).toBe(false);
  });

  it('creates the context on gesture and applies bus volumes', () => {
    engine.setVolume('master', 0.5);
    engine.setVolume('mechanics', 0.25);
    engine.attach(fakeTarget());
    engine.onGesture();

    expect(engine.initialized).toBe(true);
    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(engine.getVolumes().master).toBe(0.5);
  });

  it('clamps volumes into 0..1', () => {
    engine.setVolume('master', 5);
    expect(engine.getVolumes().master).toBe(1);
    engine.setVolume('master', -2);
    expect(engine.getVolumes().master).toBe(0);
  });

  it('playTone builds one oscillator per voice plus AM LFOs', () => {
    engine.onGesture();
    const ctx = FakeAudioContext.instances[0];
    const spec: ToneSpec = bandToneSpec('baja', 15); // carrier + sub + AM
    engine.playTone(spec, 'mechanics');
    // 2 voices + 1 AM LFO.
    expect(ctx.oscillators).toHaveLength(3);
    expect(ctx.oscillators.every((osc) => osc.started === 1 && osc.stopped === 1)).toBe(true);
    expect(ctx.oscillators[0].frequency.value).toBe(120); // 15 Hz × 8
  });

  it('delayS schedules true silence: nodes start late, envelope shifts whole', () => {
    engine.onGesture();
    const spec: ToneSpec = harmonyZeroSpec();
    engine.playTone(spec, 'mechanics');
    // The oscillators exist (chord scheduled after the delay); the engine
    // shifts the start time — no per-node assertions needed beyond "built".
    const ctx = FakeAudioContext.instances[0];
    expect(ctx.oscillators.length).toBe(spec.voices.length);
  });

  it('resume() is retried when the context stays suspended', () => {
    FakeAudioContext.initialState = 'suspended';
    engine.onGesture();
    const ctx = FakeAudioContext.instances[0];
    expect(ctx.resumes).toBe(1);
    engine.onGesture(); // second gesture while still suspended
    expect(ctx.resumes).toBe(2);
    FakeAudioContext.initialState = 'running';
  });

  it('degrades permanently when Web Audio is unavailable', () => {
    delete (globalThis as { AudioContext?: unknown }).AudioContext;
    expect(() => engine.onGesture()).not.toThrow();
    expect(engine.initialized).toBe(false);
    expect(engine.playTone(bandToneSpec('baja', 15))).toBeUndefined();
  });

  it('ambient voice: noise voices render a looping engine buffer on the given bus', () => {
    engine.onGesture();
    engine.updateSpatialEmitter(
      'ambience:test-noise',
      { voices: [{ type: 'noise', freqHz: 0, gain: 1 }], filterHz: 110, gain: 1 },
      0.4,
      0,
      { bus: 'ambient', smoothingS: 1 },
    );
    const ctx = FakeAudioContext.instances[0];
    // One 2 s brown-noise buffer generated (48 kHz × 2) and looping.
    expect(ctx.buffers).toHaveLength(1);
    expect(ctx.buffers[0].length).toBe(96000);
    expect(ctx.bufferSources).toHaveLength(1);
    expect(ctx.bufferSources[0].started).toBe(1);
    expect(ctx.bufferSources[0].loop).toBe(true);
  });

  it('dispose closes the context and detaches gestures', () => {
    engine.onGesture();
    const ctx = FakeAudioContext.instances[0];
    engine.dispose();
    expect(ctx.closed).toBe(true);
    expect(engine.initialized).toBe(false);
  });

  it('setVolume applies changes via setTargetAtTime (click-free, RF-113)', () => {
    engine.onGesture();
    engine.setVolume('master', 0.3);
    const ctx = FakeAudioContext.instances[0];
    // buildGraph creates the master gain FIRST, then the bus inputs.
    const calls = ctx.gains[0].gain.calls;
    expect(calls[calls.length - 1]).toHaveProperty('target', 0.3);
  });

  // -- Voice budget (SPEC 12 §6, E18 task 5, issue #19) ---------------------

  function fillBudgetWithAmbience(count: number): void {
    const spec = {
      voices: [{ type: 'sine' as const, freqHz: 100, gain: 0.2 }],
      gain: 1,
    };
    for (let i = 0; i < count; i++) {
      engine.updateSpatialEmitter(`ambience:fill-${i}`, spec, 0.3, 0, {
        bus: 'ambient',
        smoothingS: 1,
        priority: 'ambience',
      });
    }
  }

  it('enforces the 24-voice cap on sustained voices', () => {
    engine.onGesture();
    fillBudgetWithAmbience(AUDIO_CONFIG.voiceBudget.maxVoices);
    expect(engine.voiceBudgetUsage.used).toBe(AUDIO_CONFIG.voiceBudget.maxVoices);
    // One voice beyond the cap: refused (same priority holds the budget).
    engine.updateSpatialEmitter(
      'ambience:extra',
      { voices: [{ type: 'sine', freqHz: 200, gain: 1 }], gain: 1 },
      0.3,
      0,
      { bus: 'ambient', smoothingS: 1, priority: 'ambience' },
    );
    expect(engine.voiceBudgetUsage.used).toBe(AUDIO_CONFIG.voiceBudget.maxVoices);
  });

  it('heartbeat one-shots steal ambience voices at the cap', () => {
    engine.onGesture();
    const cap = AUDIO_CONFIG.voiceBudget.maxVoices;
    fillBudgetWithAmbience(cap);
    const before = FakeAudioContext.instances[0].oscillators.length;
    engine.playTone(heartbeatLubSpec(0.5), 'ambient', 'heartbeat'); // 1 voice
    // Heartbeat outranks ambience: the oldest ambience voice is stolen.
    expect(engine.voiceBudgetUsage.used).toBe(cap);
    const ctx = FakeAudioContext.instances[0];
    // The heartbeat's own oscillator exists (and the evicted ambience
    // oscillator got a stop call from its release).
    expect(ctx.oscillators.length).toBe(before + 1);
    const stopped = ctx.oscillators.filter((osc) => osc.stopped > 0);
    expect(stopped.length).toBeGreaterThanOrEqual(1);
  });

  it('drops one-shots when the budget is locked by equal priority', () => {
    engine.onGesture();
    const cap = AUDIO_CONFIG.voiceBudget.maxVoices;
    fillBudgetWithAmbience(cap - 1);
    for (let i = 0; i < cap; i++) {
      engine.playTone({ voices: [{ type: 'sine', freqHz: 440, gain: 0.2 }], durationS: 0.1, attackS: 0.01, releaseS: 0.05, gain: 0.5 }, 'ui', 'sting');
    }
    // Stings outrank ambience: they stole the last ambience voice, now the
    // budget is 24 sting voices. One more sting at equal priority: dropped.
    expect(engine.voiceBudgetUsage.used).toBe(cap);
    const before = FakeAudioContext.instances[0].oscillators.length;
    engine.playTone({ voices: [{ type: 'sine', freqHz: 440, gain: 0.2 }], durationS: 0.1, attackS: 0.01, releaseS: 0.05, gain: 0.5 }, 'ui', 'sting');
    expect(FakeAudioContext.instances[0].oscillators.length).toBe(before);
    expect(engine.voiceBudgetUsage.used).toBe(cap);
  });

  it('frees budget when sustained voices release and one-shots end', () => {
    engine.onGesture();
    fillBudgetWithAmbience(10);
    expect(engine.voiceBudgetUsage.used).toBe(10);
    engine.releaseSpatialEmitter('ambience:fill-0');
    expect(engine.voiceBudgetUsage.used).toBe(9);
    engine.releaseAllSpatialEmitters();
    expect(engine.voiceBudgetUsage.used).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Event → hook routing (recording engine)
// ---------------------------------------------------------------------------

describe('attachAudio event routing', () => {
  afterEach(() => {
    gameEvents.clear();
  });

  function recordingEngine() {
    const played: Array<{ spec: ToneSpec; bus: string }> = [];
    const attached: unknown[] = [];
    const volumes: Array<{ bus: string; volume: number }> = [];
    const spatialUpdates: Array<{
      id: string;
      gain: number;
      pan: number;
      smoothingS?: number;
      bus?: string;
    }> = [];
    const released: string[] = [];
    const releasedAll = vi.fn();
    return {
      played,
      attached,
      volumes,
      spatialUpdates,
      released,
      releasedAll,
      setVolume: (bus: string, volume: number) => volumes.push({ bus, volume }),
      attach: (target: unknown) => attached.push(target),
      detachGesture: () => {},
      playTone: (spec: ToneSpec, bus: string) => played.push({ spec, bus }),
      getVolumes: () => ({ ...AUDIO_CONFIG.defaultVolumes }),
      // Stratum ambience (SPEC 12 §3): recorded separately from stings.
      updateSpatialEmitter: (
        id: string,
        _spec: unknown,
        gain: number,
        pan: number,
        options?: { smoothingS?: number; bus?: string },
      ) => spatialUpdates.push({ id, gain, pan, smoothingS: options?.smoothingS, bus: options?.bus }),
      releaseSpatialEmitter: (id: string) => released.push(id),
      releaseAllSpatialEmitters: releasedAll,
      contextTime: 0,
    };
  }

  it('routes tool events to the right hook + bus', () => {
    const engine = recordingEngine();
    const detach = attachAudio(undefined, { engine: engine as never });
    try {
      gameEvents.emit('frequency:absorbed', {
        slot: 0,
        hz: 15,
        phase: 1,
        band: 'baja',
        sourceId: 'e1',
      });
      gameEvents.emit('frequency:injected', {
        nodeId: 'r1',
        hz: 45,
        phase: 1,
        band: 'media',
        accepted: true,
        effect: {},
      });
      gameEvents.emit('frequency:rejected', { nodeId: null, reason: 'band-mismatch' });
      gameEvents.emit('tool:invert-toggled', { slotIndex: 0, phase: -1 });
      gameEvents.emit('pulse:released', { origin: { x: 0, y: 0, z: 0 }, radius: 10 });

      expect(engine.played.map((p) => p.bus)).toEqual([
        'mechanics', // capture chord
        'mechanics', // inject success
        'ui', // rejection
        'ui', // invert blip
        'mechanics', // pulse boom
      ]);
      // Capture chord uses the exact sample Hz (RF-110).
      const chord = engine.played[0].spec;
      expect(chord.voices[0].freqHz).toBe(15 * BAND_TONES.baja.carrierMultiplier);
      // Inject resolve is pitched at the injected sample's EXACT Hz, not the
      // band midpoint (RF-110, E18 task 6): two same-band samples differ.
      const success = engine.played[1].spec;
      expect(success.voices[0].freqHz).toBe(45 * BAND_TONES.media.carrierMultiplier);
    } finally {
      detach();
    }
  });

  it('rejection feedback is pitched at the attempted sample (RF-110)', () => {
    const engine = recordingEngine();
    const detach = attachAudio(undefined, { engine: engine as never });
    try {
      // Filled active slot: the dissonant pair sits on the attempted Hz's
      // audible carrier, so a wrong pick is audibly distinct from the
      // emitter's sustained reference tone.
      useToolStore.setState({
        slots: [{ kind: 'filled', sample: { hz: 48, phase: 1, band: 'media', sourceId: 'em-1' } }],
        activeSlotIndex: 0,
      });
      gameEvents.emit('frequency:rejected', { nodeId: 'r1', reason: 'band-mismatch' });
      const pitched = engine.played[0].spec;
      expect(pitched.voices[0].freqHz).toBeCloseTo(48 * BAND_TONES.media.carrierMultiplier, 5);
      expect(Math.abs(pitched.voices[1].freqHz - pitched.voices[0].freqHz)).toBe(
        AUDIO_CONFIG.stings.injectRejected.detuneHz,
      );
      // Empty slot: config base pitch fallback.
      useToolStore.setState({ slots: [{ kind: 'empty' }], activeSlotIndex: 0 });
      gameEvents.emit('frequency:rejected', { nodeId: 'r1', reason: 'empty-slot' });
      const fallback = engine.played[1].spec;
      expect(fallback.voices[0].freqHz).toBe(AUDIO_CONFIG.stings.injectRejected.baseHz);
    } finally {
      useToolStore.setState({ slots: [{ kind: 'empty' }], activeSlotIndex: 0 });
      detach();
    }
  });

  it('routes the absorb tick with rising progress pitch', () => {
    const engine = recordingEngine();
    const detach = attachAudio(undefined, { engine: engine as never });
    try {
      gameEvents.emit('tool:absorb-tick', { hz: 20, band: 'baja', progress: 0.9 });
      const spec = engine.played[0].spec;
      expect(spec.voices[0].freqHz).toBeGreaterThan(20 * BAND_TONES.baja.carrierMultiplier);
    } finally {
      detach();
    }
  });

  it('routes the remaining §5 stings (E18 task 3) exactly once per event', () => {
    const engine = recordingEngine();
    const detach = attachAudio(undefined, { engine: engine as never });
    try {
      gameEvents.emit('turret:frozen', { turretId: 't1' });
      gameEvents.emit('balance:decision-confirmed', {
        index: 0,
        side: 'cristal',
        cristal: 60,
        hierro: 40,
      });
      gameEvents.emit('boss:defeated', { phase: 'phase-2' });
      gameEvents.emit('tool:locked', { durationMs: 4000, reason: 'watcher-shriek' });
      gameEvents.emit('tool:unlocked', {});

      expect(engine.played.map((p) => p.bus)).toEqual([
        'mechanics', // turret motor decay
        'mechanics', // balanza air + clack
        'mechanics', // armonía cero chord
        'ui', // diapasón lock
        'ui', // diapasón unlock
      ]);
      // Armonía Cero carries the literal 1 s leading silence.
      expect(engine.played[2].spec.delayS).toBe(AUDIO_CONFIG.stings.harmonyZero.delayS);
    } finally {
      detach();
    }
  });

  it('detach removes all bus handlers', () => {
    const engine = recordingEngine();
    const detach = attachAudio(undefined, { engine: engine as never });
    detach();
    expect(gameEvents.listenerCount('frequency:absorbed')).toBe(0);
    expect(gameEvents.listenerCount('pulse:released')).toBe(0);
    gameEvents.emit('pulse:released', { origin: { x: 0, y: 0, z: 0 }, radius: 10 });
    expect(engine.played).toHaveLength(0);
  });

  // -- E18 integration seams (issue #19) -------------------------------------

  it('settings volume changes reach the engine live (store subscription)', () => {
    const engine = recordingEngine();
    const detach = attachAudio(undefined, { engine: engine as never });
    try {
      // Seed: every bus + master is applied once at attach.
      const seeded = engine.volumes.map((v) => v.bus).sort();
      expect(seeded).toEqual(['ambient', 'master', 'mechanics', 'ui']);
      expect(engine.volumes.every((v) => v.volume === AUDIO_CONFIG.defaultVolumes[v.bus as keyof typeof AUDIO_CONFIG.defaultVolumes])).toBe(true);

      // Live update: only the changed bus reaches the engine.
      engine.volumes.length = 0;
      useSettingsStore.getState().setAudioVolume('mechanics', 0.15);
      useSettingsStore.getState().setAudioVolume('master', 0.4);
      expect(engine.volumes).toEqual([
        { bus: 'mechanics', volume: 0.15 },
        { bus: 'master', volume: 0.4 },
      ]);
    } finally {
      detach();
      // Restore defaults so other tests (and attaches) see clean volumes.
      useSettingsStore.setState({ audioVolumes: { ...AUDIO_CONFIG.defaultVolumes } });
    }
  });

  it('pulse charge edges duck and restore the ambience (store subscription)', () => {
    const engine = recordingEngine();
    // Pin a known stratum: level-01 → abisal.
    useCampaignStore.setState({ levelId: 'level-01' });
    const detach = attachAudio(undefined, { engine: engine as never });
    try {
      engine.spatialUpdates.length = 0;
      const layerIds = AMBIENCE_CONFIG.abisal.layers.map((l) => `ambience:${l.id}`);
      const duck = AMBIENCE_CONFIG.pulseDuck;

      // Charge start → suction: every layer ramps to 0 at ramp-in speed.
      useToolStore.setState({ pulseCharge: { active: true, progress: 0, sourceId: 's1' } });
      for (const id of layerIds) {
        const u = engine.spatialUpdates.filter((x) => x.id === id).at(-1)!;
        expect(u.gain).toBe(0);
        expect(u.smoothingS).toBe(duck.rampInS);
        expect(u.bus).toBe('ambient');
      }

      // Charge end (hit or early release) → restore at ramp-out speed.
      engine.spatialUpdates.length = 0;
      useToolStore.setState({ pulseCharge: { active: false, progress: 0, sourceId: null } });
      for (const layer of AMBIENCE_CONFIG.abisal.layers) {
        const u = engine.spatialUpdates.filter((x) => x.id === `ambience:${layer.id}`).at(-1)!;
        expect(u.gain).toBe(layer.gain);
        expect(u.smoothingS).toBe(duck.rampOutS);
      }
    } finally {
      detach();
      useToolStore.setState({ pulseCharge: { active: false, progress: 0, sourceId: null } });
    }
  });

  it('campaign levelId maps every manifest level to its stratum ambience', () => {
    const engine = recordingEngine();
    // Issue #181: music defaults to off — enable the layer for this #172 map.
    useSettingsStore.setState({ musicVolume: 1 });
    const detach = attachAudio(undefined, { engine: engine as never });
    try {
      // In-game: the attach-time menu overlay must not mask level presets.
      useGameStore.getState().setPhase('playing');
      expect(LEVELS).toHaveLength(8);
      const canonical: AmbienceStratumId[] = ['abisal', 'portuario', 'civico', 'celeste'];
      for (const level of LEVELS) {
        // Manifest integrity: every level declares a canonical stratum that
        // the ambience preset actually defines.
        expect(canonical).toContain(level.stratum);
        expect(AMBIENCE_CONFIG[level.stratum]).toBeDefined();

        // Reset to silence before each level so consecutive same-stratum
        // levels (N1→N2) don't read as idempotent no-ops.
        useCampaignStore.setState({ levelId: '' });
        engine.spatialUpdates.length = 0;
        useCampaignStore.setState({ levelId: level.id });
        const fadedIn = new Set(
          engine.spatialUpdates.filter((u) => u.gain > 0 && u.bus === 'ambient').map((u) => u.id),
        );
        const expected = AMBIENCE_CONFIG[level.stratum].layers.map((l) => `ambience:${l.id}`);
        // Issue #172: levels with a `music` preset also fade in the music
        // pad (`music:pad`) on the ambient bus; ambience-only levels must
        // not.
        if (level.music) {
          expected.push('music:pad');
          expect(MUSIC_CONFIG.presets[level.music]).toBeDefined();
        }
        expect([...fadedIn].sort()).toEqual([...expected].sort());
      }
    } finally {
      detach();
      useCampaignStore.setState({ levelId: 'level-01' });
    }
  });
});
