/**
 * Unit tests for the harmony heartbeat audio (SPEC 05 §1.2, E05 part 3):
 * the intensity mapping, the lub/dub synthesis specs, the disarm sting, and
 * the scheduler's beat/jitter/stop behavior against a recording fake engine.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HEARTBEAT_CONFIG, STING_CONFIG } from '../config';
import { HeartbeatScheduler, heartbeatIntensity } from './heartbeat';
import { harmonicDisarmStingSpec, heartbeatDubSpec, heartbeatLubSpec } from './tones';

interface RecordedCall {
  durationS: number;
  bus?: string;
}

/** Recording engine fake: classifies lub vs dub by the thump duration. */
function createRecordingEngine() {
  const state = { calls: [] as RecordedCall[] };
  return {
    calls: state.calls,
    playTone: (spec: { durationS: number }, bus?: string) => {
      state.calls.push({ durationS: spec.durationS, bus });
    },
    get lubCount(): number {
      return state.calls.filter((c) => c.durationS === HEARTBEAT_CONFIG.lub.durationS).length;
    },
    get dubCount(): number {
      return state.calls.filter((c) => c.durationS === HEARTBEAT_CONFIG.dub.durationS).length;
    },
  };
}

type RecordingEngine = ReturnType<typeof createRecordingEngine>;

describe('heartbeatIntensity', () => {
  it('maps the vignette curve onto the config intensity range', () => {
    expect(heartbeatIntensity({ vignetteIntensity: 0 })).toBeCloseTo(HEARTBEAT_CONFIG.baseIntensity);
    expect(heartbeatIntensity({ vignetteIntensity: 1 })).toBeCloseTo(HEARTBEAT_CONFIG.maxIntensity);
    const mid = heartbeatIntensity({ vignetteIntensity: 0.5 });
    expect(mid).toBeGreaterThan(HEARTBEAT_CONFIG.baseIntensity);
    expect(mid).toBeLessThan(HEARTBEAT_CONFIG.maxIntensity);
  });

  it('clamps out-of-range inputs', () => {
    expect(heartbeatIntensity({ vignetteIntensity: -2 })).toBeCloseTo(HEARTBEAT_CONFIG.baseIntensity);
    expect(heartbeatIntensity({ vignetteIntensity: 3 })).toBeCloseTo(HEARTBEAT_CONFIG.maxIntensity);
  });
});

describe('heartbeat tone specs', () => {
  it('lub is a pitch-dropping sine louder than dub', () => {
    const lub = heartbeatLubSpec(0.5);
    const dub = heartbeatDubSpec(0.5);
    expect(lub.voices[0]).toMatchObject({
      type: 'sine',
      freqHz: HEARTBEAT_CONFIG.lub.startHz,
      glideToHz: HEARTBEAT_CONFIG.lub.endHz,
    });
    expect(dub.voices[0]?.freqHz).toBe(HEARTBEAT_CONFIG.dub.startHz);
    expect(lub.gain).toBeCloseTo(HEARTBEAT_CONFIG.lub.gain * 0.5);
    expect(dub.gain).toBeLessThan(lub.gain);
  });

  it('zero intensity mutes the thumps', () => {
    expect(heartbeatLubSpec(0).gain).toBe(0);
    expect(heartbeatDubSpec(0).gain).toBe(0);
  });
});

describe('harmonicDisarmStingSpec', () => {
  it('is a detuned pair gliding down', () => {
    const spec = harmonicDisarmStingSpec();
    expect(spec.voices).toHaveLength(2);
    expect(spec.voices[1]?.freqHz).toBeCloseTo(
      STING_CONFIG.harmonicDisarm.startHz + STING_CONFIG.harmonicDisarm.detuneHz,
    );
    expect(spec.voices[0]?.glideToHz).toBeLessThan(spec.voices[0]!.freqHz);
  });
});

describe('HeartbeatScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not schedule anything before update()', () => {
    const engine = createRecordingEngine();
    const scheduler = new HeartbeatScheduler(engine);
    vi.advanceTimersByTime(200);
    expect(engine.lubCount).toBe(0);
    scheduler.dispose();
  });

  it('schedules lub+dub pairs at the requested bpm', () => {
    const engine: RecordingEngine = createRecordingEngine();
    const scheduler = new HeartbeatScheduler(engine);
    scheduler.update({ bpm: 60, irregular: false, intensity: 0.5 });

    vi.advanceTimersByTime(1200); // ~2 beats at 60 bpm
    expect(engine.lubCount).toBeGreaterThanOrEqual(1);
    expect(engine.dubCount).toBeGreaterThanOrEqual(1);
    for (const call of engine.calls) {
      expect(call.bus).toBe(HEARTBEAT_CONFIG.bus);
    }

    // Stopping mutes cleanly: no further beats once the interval is gone.
    scheduler.stop();
    const lubAtStop = engine.lubCount;
    vi.advanceTimersByTime(2000);
    expect(engine.lubCount).toBe(lubAtStop);
  });

  it('zero intensity stops the scheduler', () => {
    const engine = createRecordingEngine();
    const scheduler = new HeartbeatScheduler(engine);
    scheduler.update({ bpm: 120, irregular: false, intensity: 0.5 });
    vi.advanceTimersByTime(600);
    const beats = engine.lubCount;
    expect(beats).toBeGreaterThan(0);

    scheduler.update({ bpm: 120, irregular: false, intensity: 0 });
    vi.advanceTimersByTime(2000);
    expect(engine.lubCount).toBe(beats);
  });

  it('irregular mode keeps scheduling with jitter (does not throw)', () => {
    const engine = createRecordingEngine();
    const scheduler = new HeartbeatScheduler(engine);
    scheduler.update({ bpm: 170, irregular: true, intensity: 1 });
    vi.advanceTimersByTime(1000);
    expect(engine.lubCount).toBeGreaterThanOrEqual(1);
    scheduler.dispose();
  });
});
