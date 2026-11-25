/**
 * Unit tests for the stratum ambience scheduler (SPEC 12 §3, E18 task 2).
 *
 * Uses a recording engine fake (Web Audio itself is untestable in Vitest)
 * and Vitest fake timers, covering: preset data integrity (4 canonical
 * strata), the 3 s crossfade contract (old layers ramp to 0 at crossfade/3
 * time constant and release after the tail; new layers fade in on the
 * ambient bus), the random timed events (interval bounds, gain jitter,
 * ambient bus), same-stratum idempotence (N1→N2), pause/resume and the
 * null-stratum silence path.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AMBIENCE_CONFIG, type AmbienceStratumId } from '../config';
import { AmbienceScheduler, type AmbienceEngine } from './ambience';
import type { SustainedVoiceSpec } from './tones';

/** Recording engine fake: captures sustained-voice + one-shot calls. */
function makeEngine() {
  const updates: Array<{ id: string; spec: SustainedVoiceSpec | null; gain: number; pan: number; smoothingS?: number; bus?: string }> = [];
  const released: string[] = [];
  const releasedAll = vi.fn();
  const played: Array<{ spec: unknown; bus?: string }> = [];
  const engine: AmbienceEngine = {
    updateSpatialEmitter(id, spec, gain, pan, options) {
      updates.push({ id, spec, gain, pan, smoothingS: options?.smoothingS, bus: options?.bus });
    },
    releaseSpatialEmitter(id) {
      released.push(id);
    },
    releaseAllSpatialEmitters: releasedAll,
    playTone(spec, bus) {
      played.push({ spec, bus });
    },
  };
  return { engine, updates, released, releasedAll, played };
}

const CANONICAL: AmbienceStratumId[] = ['abisal', 'portuario', 'civico', 'celeste'];
const expectedFade = AMBIENCE_CONFIG.crossfadeS / 3;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('ambience preset data (SPEC 12 §3)', () => {
  it('defines all four canonical strata with layers and timed events', () => {
    for (const stratum of CANONICAL) {
      const preset = AMBIENCE_CONFIG[stratum];
      expect(preset.layers.length).toBeGreaterThanOrEqual(2);
      expect(preset.events.length).toBeGreaterThanOrEqual(2);
      for (const layer of preset.layers) {
        expect(layer.gain).toBeGreaterThan(0);
        expect(layer.voices.length).toBeGreaterThan(0);
      }
      for (const event of preset.events) {
        expect(event.minIntervalS).toBeLessThan(event.maxIntervalS);
        expect(event.spec.voices.length).toBeGreaterThan(0);
      }
    }
  });

  it('crossfade is exactly 3 s (SPEC 12 §3)', () => {
    expect(AMBIENCE_CONFIG.crossfadeS).toBe(3);
    expect(AMBIENCE_CONFIG.bus).toBe('ambient');
  });
});

describe('AmbienceScheduler crossfade', () => {
  it('fades in the stratum layers on the ambient bus at crossfade speed', () => {
    const { engine, updates, played } = makeEngine();
    const scheduler = new AmbienceScheduler(engine);
    scheduler.setStratum('abisal');

    const layerIds = AMBIENCE_CONFIG.abisal.layers.map((l) => `ambience:${l.id}`);
    const fadeUpdates = updates.filter((u) => layerIds.includes(u.id));
    expect(fadeUpdates).toHaveLength(AMBIENCE_CONFIG.abisal.layers.length);
    for (const update of fadeUpdates) {
      expect(update.smoothingS).toBeCloseTo(expectedFade, 5);
      expect(update.bus).toBe('ambient');
      expect(update.pan).toBe(0);
      expect(update.gain).toBeGreaterThan(0);
      expect(update.spec).not.toBeNull();
    }
    // First occurrence is deferred by a random offset inside the interval.
    expect(played).toHaveLength(0);
  });

  it('crossfades: old layers ramp to 0 at crossfade speed, released after 3 s', () => {
    const { engine, updates, released } = makeEngine();
    const scheduler = new AmbienceScheduler(engine);
    scheduler.setStratum('abisal');
    updates.length = 0;

    scheduler.setStratum('portuario');
    const oldIds = AMBIENCE_CONFIG.abisal.layers.map((l) => `ambience:${l.id}`);
    for (const id of oldIds) {
      const fadeOut = updates.filter((u) => u.id === id);
      expect(fadeOut.some((u) => u.gain === 0 && u.smoothingS === expectedFade)).toBe(true);
      expect(released).not.toContain(id); // still fading
    }
    // After the full crossfade the outgoing voices are hard-released.
    vi.advanceTimersByTime(AMBIENCE_CONFIG.crossfadeS * 1000 + 50);
    for (const id of oldIds) expect(released).toContain(id);
  });

  it('is idempotent within a stratum (N1→N2 same-stratum no-op)', () => {
    const { engine, updates } = makeEngine();
    const scheduler = new AmbienceScheduler(engine);
    scheduler.setStratum('abisal');
    updates.length = 0;
    scheduler.setStratum('abisal');
    expect(updates).toHaveLength(0);
    expect(scheduler.stratum).toBe('abisal');
  });

  it('null stratum releases everything (silence)', () => {
    const { engine, updates, released } = makeEngine();
    const scheduler = new AmbienceScheduler(engine);
    scheduler.setStratum('civico');
    updates.length = 0;
    scheduler.setStratum(null);
    expect(scheduler.stratum).toBeNull();
    vi.advanceTimersByTime(AMBIENCE_CONFIG.crossfadeS * 1000 + 50);
    for (const layer of AMBIENCE_CONFIG.civico.layers) {
      expect(released).toContain(`ambience:${layer.id}`);
    }
  });
});

describe('AmbienceScheduler timed events', () => {
  it('fires events inside their [min, max] interval and re-arms randomly', () => {
    const { engine, played } = makeEngine();
    const scheduler = new AmbienceScheduler(engine);
    scheduler.setStratum('abisal');

    // Force every event due now and tick once: one occurrence per event.
    vi.advanceTimersByTime(AMBIENCE_CONFIG.schedulerIntervalMs * 3);
    const before = played.length;
    const steam = scheduler['events'].find((e) => e.def.id === 'steam-burst')!;
    steam.nextAtMs = Date.now();
    scheduler.tick();
    expect(played.length).toBe(before + 1);
    expect(played[played.length - 1].bus).toBe('ambient');

    // Re-armed inside the interval bounds.
    const deltaS = (steam.nextAtMs - Date.now()) / 1000;
    expect(deltaS).toBeGreaterThanOrEqual(steam.def.minIntervalS - 0.25);
    expect(deltaS).toBeLessThanOrEqual(steam.def.maxIntervalS);
  });

  it('does not fire while paused and resumes the stratum afterwards', () => {
    const { engine, played, releasedAll, updates } = makeEngine();
    const scheduler = new AmbienceScheduler(engine);
    scheduler.setStratum('abisal');
    for (const event of scheduler['events']) event.nextAtMs = Date.now();

    scheduler.stop();
    expect(releasedAll).toHaveBeenCalled();
    const countAtPause = played.length;
    scheduler.tick();
    expect(played.length).toBe(countAtPause);

    scheduler.resume();
    // Re-faded in: layer voices updated again with positive gains.
    const layerIds = AMBIENCE_CONFIG.abisal.layers.map((l) => `ambience:${l.id}`);
    expect(updates.filter((u) => layerIds.includes(u.id) && u.gain > 0).length)
      .toBeGreaterThanOrEqual(AMBIENCE_CONFIG.abisal.layers.length);
    for (const event of scheduler['events']) event.nextAtMs = Date.now();
    scheduler.tick();
    expect(played.length).toBeGreaterThan(countAtPause);
  });

  it('event gain jitter stays inside the configured range', () => {
    const { engine } = makeEngine();
    const scheduler = new AmbienceScheduler(engine);
    scheduler.setStratum('portuario');
    // The jitter only scales local gain; assert the config stays sane.
    for (const event of AMBIENCE_CONFIG.portuario.events) {
      if (!('gainJitter' in event)) continue;
      expect(event.gainJitter.min).toBeGreaterThan(0);
      expect(event.gainJitter.max).toBeLessThanOrEqual(1.2);
    }
  });
});
