import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VOICE_MURMUR_CONFIG } from '../config';
import { hashSeed, murmurPlan, MurmurScheduler, type MurmurEngine } from './murmur';
import type { ToneSpec } from './tones';

/** Records playTone calls for assertions. */
function fakeEngine(): MurmurEngine & { calls: Array<{ spec: ToneSpec; bus?: string }> } {
  const calls: Array<{ spec: ToneSpec; bus?: string }> = [];
  return {
    calls,
    playTone(spec, bus) {
      calls.push({ spec, bus });
    },
  };
}

describe('hashSeed', () => {
  it('is deterministic and spread across inputs', () => {
    expect(hashSeed('n1.clara-tutorial')).toBe(hashSeed('n1.clara-tutorial'));
    expect(hashSeed('a')).not.toBe(hashSeed('b'));
  });
});

describe('murmurPlan', () => {
  const base = {
    channel: 'clara-tube' as const,
    seed: 'n1.clara-tutorial',
    text: 'Afinador, absorbe la frecuencia del transformador.',
    durationMs: 6000,
  };

  it('grows the syllable count with the text length (clamped)', () => {
    const { minCount, maxCount, charsPerSyllable } = VOICE_MURMUR_CONFIG.syllable;
    const short = murmurPlan({ ...base, text: 'Ya', durationMs: 2000 });
    const long = murmurPlan({
      ...base,
      text: 'x'.repeat(charsPerSyllable * 60),
      durationMs: 30000,
    });
    expect(short).toHaveLength(minCount);
    expect(long).toHaveLength(maxCount);
  });

  it('spans a fixed fraction of the display duration, in order', () => {
    const plan = murmurPlan(base);
    const spanMs = base.durationMs * VOICE_MURMUR_CONFIG.syllable.spanFraction;
    for (let i = 1; i < plan.length; i++) {
      expect(plan[i].offsetMs).toBeGreaterThan(plan[i - 1].offsetMs);
    }
    expect(plan[plan.length - 1].offsetMs).toBeLessThan(spanMs);
    expect(plan[0].offsetMs).toBe(0);
  });

  it('is deterministic per seed and per channel signature', () => {
    expect(murmurPlan(base)).toEqual(murmurPlan(base));
    expect(murmurPlan({ ...base, seed: 'other-beat' })).not.toEqual(murmurPlan(base));
  });

  it('gives each channel a distinct timbre (SPEC 10 §1.1: low Vance, warm Clara)', () => {
    const clara = murmurPlan(base)[0].spec;
    const vance = murmurPlan({ ...base, channel: 'vance-screen' })[0].spec;
    const varga = murmurPlan({ ...base, channel: 'varga-speaker' })[0].spec;
    const claraDef = VOICE_MURMUR_CONFIG.channels['clara-tube'];
    const vanceDef = VOICE_MURMUR_CONFIG.channels['vance-screen'];
    expect(clara.voices[0].type).toBe(claraDef.type);
    expect(vance.voices[0].type).toBe(vanceDef.type);
    // Vance is pitched well below Clara.
    expect(vance.voices[0].freqHz).toBeLessThan(clara.voices[0].freqHz);
    // Filters differ per channel (dark grumble vs warm tube).
    expect(vance.filterHz).toBe(vanceDef.filterHz);
    expect(vance.filterHz).toBeLessThan(clara.filterHz ?? 0);
    expect(varga.filterHz).not.toBe(clara.filterHz);
  });

  it('keeps every syllable inside its envelope and the contour range', () => {
    const def = VOICE_MURMUR_CONFIG.channels['clara-tube'];
    for (const { spec } of murmurPlan(base)) {
      expect(spec.attackS + spec.releaseS).toBeLessThanOrEqual(spec.durationS + 1e-9);
      expect(spec.voices[0].freqHz).toBeGreaterThan(
        def.baseHz * (1 - def.contourFraction * 2),
      );
      expect(spec.voices[0].freqHz).toBeLessThan(
        def.baseHz * (1 + def.contourFraction * 2),
      );
    }
  });

  it('returns an empty plan for empty input', () => {
    expect(murmurPlan({ ...base, text: '', durationMs: 6000 })).toEqual([]);
    expect(murmurPlan({ ...base, text: 'Hola', durationMs: 0 })).toEqual([]);
  });
});

describe('MurmurScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('plays the plan on the configured bus over time', () => {
    const engine = fakeEngine();
    const scheduler = new MurmurScheduler(engine);
    const bus = VOICE_MURMUR_CONFIG.bus;
    scheduler.start({ channel: 'vance-screen', seed: 'b', text: 'La ciudad agradece el orden.', durationMs: 5000 });
    vi.advanceTimersByTime(6000);
    expect(engine.calls.length).toBeGreaterThan(0);
    expect(engine.calls.every((call) => call.bus === bus)).toBe(true);
  });

  it('stop() cancels pending syllables (beat skipped)', () => {
    const engine = fakeEngine();
    const scheduler = new MurmurScheduler(engine);
    scheduler.start({ channel: 'clara-tube', seed: 'b', text: 'x'.repeat(120), durationMs: 30000 });
    scheduler.stop();
    vi.advanceTimersByTime(30000);
    expect(engine.calls).toHaveLength(0);
  });

  it('a new start() replaces the murmur in flight (line advance)', () => {
    const engine = fakeEngine();
    const scheduler = new MurmurScheduler(engine);
    scheduler.start({ channel: 'clara-tube', seed: 'b1', text: 'x'.repeat(120), durationMs: 30000 });
    scheduler.start({ channel: 'clara-tube', seed: 'b2', text: 'corta', durationMs: 2000 });
    vi.advanceTimersByTime(30000);
    const { minCount } = VOICE_MURMUR_CONFIG.syllable;
    expect(engine.calls).toHaveLength(minCount);
  });

  it('no-ops safely with an empty plan', () => {
    const engine = fakeEngine();
    const scheduler = new MurmurScheduler(engine);
    scheduler.start({ channel: 'clara-tube', seed: 'b', text: '', durationMs: 2000 });
    vi.advanceTimersByTime(5000);
    expect(engine.calls).toHaveLength(0);
    scheduler.dispose();
  });
});
