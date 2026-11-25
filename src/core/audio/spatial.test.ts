/**
 * Unit tests for the spatial world-emitter logic (RF-116, SPEC 12 §2).
 *
 * Covers the pure selection math (distance attenuation, stereo pan,
 * nearest-N cap, inactive filtering) and the mixer's engine diff contract
 * (create / update / release), using a recording engine fake — Web Audio
 * itself is untestable in Vitest (same split as `audio.test.ts`).
 */
import { describe, expect, it, vi } from 'vitest';
import { SPATIAL_EMITTERS_CONFIG } from '../config';
import { sustainedBandVoiceSpec } from './tones';
import {
  distanceGain,
  selectSpatialEmitters,
  SpatialEmitterMixer,
  stereoPan,
  type SpatialCandidate,
  type SpatialEmitterTarget,
  type SpatialEmittersConfig,
  type SpatialListener,
} from './spatial';

const CFG: SpatialEmittersConfig = SPATIAL_EMITTERS_CONFIG;
const { rangeM, rolloffExponent, minDistanceM, audibleCap } = CFG;

/** Listener at origin facing +Z (right axis = +X). */
const ORIGIN: SpatialListener = { x: 0, y: 0, z: 0, rightX: 1, rightY: 0, rightZ: 0 };

function emitter(id: string, x: number, y = 0, z = 0, active = true): SpatialCandidate {
  return { id, x, y, z, active };
}

function run(candidates: SpatialCandidate[], listener: SpatialListener = ORIGIN, cap: number = audibleCap): SpatialEmitterTarget[] {
  const out: SpatialEmitterTarget[] = Array.from({ length: Math.max(cap, 1) }, () => ({
    id: '',
    gain: 0,
    pan: 0,
    distanceM: 0,
  }));
  const count = selectSpatialEmitters(candidates, listener, cap, rangeM, rolloffExponent, minDistanceM, out);
  return out.slice(0, count);
}

// ---------------------------------------------------------------------------
// distanceGain / stereoPan
// ---------------------------------------------------------------------------

describe('distanceGain (RF-116 attenuation)', () => {
  it('is 1 at zero distance, 0 at and beyond the audible range', () => {
    expect(distanceGain(0, rangeM, rolloffExponent)).toBe(1);
    // minDistance clamps the top of the curve just under full loudness.
    expect(distanceGain(minDistanceM, rangeM, rolloffExponent)).toBeLessThan(1);
    expect(distanceGain(rangeM, rangeM, rolloffExponent)).toBe(0);
    expect(distanceGain(rangeM + 1, rangeM, rolloffExponent)).toBe(0);
  });

  it('falls with the perceptual (logarithmic) curve, not linearly', () => {
    const half = distanceGain(rangeM / 2, rangeM, rolloffExponent);
    expect(half).toBeCloseTo(Math.pow(0.5, rolloffExponent), 5);
    // Steeper than linear: at halfway the gain is well under 0.5.
    expect(half).toBeLessThan(0.5);
  });

  it('is monotonically decreasing with distance', () => {
    let previous = distanceGain(0, rangeM, rolloffExponent);
    for (let d = 1; d <= rangeM; d += 1) {
      const gain = distanceGain(d, rangeM, rolloffExponent);
      expect(gain).toBeLessThanOrEqual(previous);
      previous = gain;
    }
  });
});

describe('stereoPan', () => {
  it('maps the right axis to +1 and the left axis to −1', () => {
    expect(stereoPan(10, 0, 0, 10, ORIGIN)).toBeCloseTo(1, 5);
    expect(stereoPan(-10, 0, 0, 10, ORIGIN)).toBeCloseTo(-1, 5);
  });

  it('is 0 for emitters ahead, behind, and on top of the listener', () => {
    expect(stereoPan(0, 0, 10, 10, ORIGIN)).toBeCloseTo(0, 5);
    expect(stereoPan(0, 0, -10, 10, ORIGIN)).toBeCloseTo(0, 5);
    expect(stereoPan(0, 0, 0, 0, ORIGIN)).toBe(0);
  });

  it('projects diagonal offsets (ahead-right is a mid pan)', () => {
    const pan = stereoPan(5, 0, 5, Math.sqrt(50), ORIGIN);
    expect(pan).toBeGreaterThan(0);
    expect(pan).toBeLessThan(1);
  });
});

// ---------------------------------------------------------------------------
// Selection: cap, ordering, activity, range
// ---------------------------------------------------------------------------

describe('selectSpatialEmitters', () => {
  it('returns the nearest emitters sorted by distance', () => {
    const targets = run([emitter('far', 0, 0, 20), emitter('near', 1, 0, 0), emitter('mid', 0, 0, 8)]);
    expect(targets.map((target) => target.id)).toEqual(['near', 'mid', 'far']);
  });

  it('respects the audible cap (nearest N win)', () => {
    const candidates = [
      emitter('a', 2, 0, 0),
      emitter('b', 5, 0, 0),
      emitter('c', 9, 0, 0),
      emitter('d', 14, 0, 0),
      emitter('e', 20, 0, 0),
    ];
    const targets = run(candidates, ORIGIN, 3);
    expect(targets.map((target) => target.id)).toEqual(['a', 'b', 'c']);
  });

  it('releases (drops) emitters beyond the audible range', () => {
    const targets = run([emitter('inside', 10, 0, 0), emitter('outside', rangeM + 0.01, 0, 0)]);
    expect(targets.map((target) => target.id)).toEqual(['inside']);
  });

  it('skips inactive emitters (absorb mechanics silences them)', () => {
    const targets = run([
      emitter('off', 1, 0, 0, false),
      emitter('on', 15, 0, 0, true),
    ]);
    expect(targets.map((target) => target.id)).toEqual(['on']);
  });

  it('computes gain and pan per selected emitter', () => {
    const targets = run([emitter('right', 5, 0, 0)]);
    expect(targets[0].gain).toBeCloseTo(distanceGain(5, rangeM, rolloffExponent), 5);
    expect(targets[0].pan).toBeCloseTo(1, 5);
    expect(targets[0].distanceM).toBeCloseTo(5, 5);
  });

  it('caps the selection to the output array size even with many candidates', () => {
    const many = Array.from({ length: 20 }, (_, i) => emitter(`em${i}`, 1 + i));
    const targets = run(many);
    expect(targets).toHaveLength(audibleCap);
  });
});

// ---------------------------------------------------------------------------
// Mixer → engine diff
// ---------------------------------------------------------------------------

/** Recording engine fake capturing the mixer's calls. */
function fakeEngine() {
  const updated: Array<{ id: string; gain: number; pan: number }> = [];
  const released: string[] = [];
  let releaseAllCalls = 0;
  return {
    engine: {
      updateSpatialEmitter: vi.fn((id: string, spec: unknown, gain: number, pan: number) => {
        updated.push({ id, gain, pan });
        void spec;
      }),
      releaseSpatialEmitter: vi.fn((id: string) => {
        released.push(id);
      }),
      releaseAllSpatialEmitters: vi.fn(() => {
        releaseAllCalls++;
      }),
    },
    updated,
    released,
    get releaseAllCalls() {
      return releaseAllCalls;
    },
  };
}

describe('SpatialEmitterMixer', () => {
  const specFor = (id: string) => ({ ...sustainedBandVoiceSpec('media', 45), gain: id.length / 100 });

  it('updates the nearest candidates and applies masterGain', () => {
    const fake = fakeEngine();
    const mixer = new SpatialEmitterMixer(fake.engine, specFor);
    mixer.update([emitter('a', 2, 0, 0), emitter('b', 12, 0, 0)], ORIGIN);
    expect(fake.updated.map((call) => call.id)).toEqual(['a', 'b']);
    expect(fake.updated[0].gain).toBeCloseTo(distanceGain(2, rangeM, rolloffExponent) * CFG.masterGain, 5);
    expect(fake.updated[0].pan).toBeCloseTo(1, 5);
    expect(fake.released).toEqual([]);
  });

  it('releases emitters that leave the audible set next frame', () => {
    const fake = fakeEngine();
    const mixer = new SpatialEmitterMixer(fake.engine, specFor);
    mixer.update([emitter('a', 2, 0, 0)], ORIGIN);
    // Walk away beyond range: 'a' drops, no replacement.
    mixer.update([emitter('a', rangeM + 5, 0, 0)], ORIGIN);
    expect(fake.released).toEqual(['a']);
    expect(fake.updated).toHaveLength(1); // only the first frame updated it
  });

  it('swaps in a nearer emitter when the cap is exceeded', () => {
    const fake = fakeEngine();
    const mixer = new SpatialEmitterMixer(fake.engine, specFor, { ...CFG, audibleCap: 1 });
    mixer.update([emitter('far', 10, 0, 0)], ORIGIN);
    mixer.update([emitter('far', 10, 0, 0), emitter('near', 1, 0, 0)], ORIGIN);
    expect(fake.updated.map((call) => call.id)).toEqual(['far', 'near']);
    expect(fake.released).toEqual(['far']);
  });

  it('releaseAll reaches the engine and resets the kept set', () => {
    const fake = fakeEngine();
    const mixer = new SpatialEmitterMixer(fake.engine, specFor);
    mixer.update([emitter('a', 2, 0, 0)], ORIGIN);
    mixer.releaseAll();
    expect(fake.releaseAllCalls).toBe(1);
    // After releaseAll the kept set is empty: a following identical frame
    // must NOT release 'a' again (it was already dropped).
    mixer.update([emitter('a', 2, 0, 0)], ORIGIN);
    expect(fake.released).toEqual([]);
  });

  it('does not grow the update stream for a stationary listener (idempotent frames)', () => {
    const fake = fakeEngine();
    const mixer = new SpatialEmitterMixer(fake.engine, specFor);
    mixer.update([emitter('a', 5, 0, 0)], ORIGIN);
    mixer.update([emitter('a', 5, 0, 0)], ORIGIN);
    expect(fake.updated).toHaveLength(2); // per-frame gain refresh, no churn
    expect(fake.released).toEqual([]);
  });
});
