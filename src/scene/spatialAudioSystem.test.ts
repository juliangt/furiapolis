/**
 * Integration seam tests for `SpatialAudioSystem`'s registry snapshot
 * (RF-116, SPEC 12 §2 "Emisores en el mundo", E18 integration pass).
 *
 * The selection/attenuation math and the mixer diff live in
 * `core/audio/spatial.test.ts`; here we cover the cross-module seam against
 * the REAL `frequencyNodeRegistry` runtime shape: the snapshot filter
 * (emitters only, hz > 0, activity passed through) and the pause contract
 * via the mixer (paused → releaseAll; resumed → voices rebuilt next frame).
 */
import { describe, expect, it, vi } from 'vitest';
import { SPATIAL_EMITTERS_CONFIG } from '@/core/config';
import { SpatialEmitterMixer, sustainedBandVoiceSpec, type SpatialCandidate } from '@/core/audio';
import { gameEvents } from '@/core/events';
import type { FrequencyNodeRuntime } from '@/entities/frequencyNodeRuntime';
import { createSpatialPauseGate, snapshotSpatialCandidates } from './spatialAudioRuntime';

/** Real-shape registry runtime (only the fields the snapshot reads matter). */
function node(
  id: string,
  overrides: Partial<FrequencyNodeRuntime> = {},
): FrequencyNodeRuntime {
  return {
    id,
    kind: 'emitter',
    bands: ['media'],
    acceptsZeroHz: false,
    hz: 45,
    effects: {},
    range: undefined,
    position: [1, 2, 3],
    active: true,
    busy: false,
    currentEffect: null,
    ...overrides,
  };
}

describe('snapshotSpatialCandidates ↔ frequencyNodeRegistry', () => {
  it('maps real registry runtime objects into spatial candidates', () => {
    const nodes = [node('em-1', { position: [4, 5, 6], hz: 90, bands: ['alta'] })];
    const out: SpatialCandidate[] = Array.from({ length: 8 }, () => ({
      id: '',
      x: 0,
      y: 0,
      z: 0,
      active: false,
    }));
    expect(snapshotSpatialCandidates(nodes, out)).toBe(1);
    expect(out[0]).toEqual({ id: 'em-1', x: 4, y: 5, z: 6, active: true });
  });

  it('skips receivers and 0 Hz nodes; keeps inactive emitters for the mixer to filter', () => {
    const nodes = [
      node('recv', { kind: 'receiver', hz: 0 }),
      node('brake', { hz: 0 }), // special 0 Hz brake emitter
      node('stopped', { active: false }), // absorb mechanics: passed, filtered downstream
      node('live', { hz: 45 }),
    ];
    const out: SpatialCandidate[] = Array.from({ length: 8 }, () => ({
      id: '',
      x: 0,
      y: 0,
      z: 0,
      active: false,
    }));
    expect(snapshotSpatialCandidates(nodes, out)).toBe(2);
    expect(out[0].id).toBe('stopped');
    expect(out[0].active).toBe(false);
    expect(out[1].id).toBe('live');
  });

  it('caps at the scratch capacity without overflowing', () => {
    const nodes = Array.from({ length: 12 }, (_, i) => node(`em-${i}`));
    const out: SpatialCandidate[] = Array.from({ length: 4 }, () => ({
      id: '',
      x: 0,
      y: 0,
      z: 0,
      active: false,
    }));
    expect(snapshotSpatialCandidates(nodes, out)).toBe(4);
    expect(out.map((c) => c.id)).toEqual(['em-0', 'em-1', 'em-2', 'em-3']);
  });
});

describe('pause contract: mixer releases on pause and rebuilds on resume', () => {
  /** Recording engine fake (same shape as spatial.test.ts's). */
  function fakeEngine() {
    const updated: string[] = [];
    const releaseAll = vi.fn();
    return {
      engine: {
        updateSpatialEmitter: vi.fn((id: string) => updated.push(id)),
        releaseSpatialEmitter: vi.fn(),
        releaseAllSpatialEmitters: releaseAll,
      },
      updated,
      releaseAll,
    };
  }

  it('game:phase-changed → paused releases all voices; playing rebuilds on next frame', () => {
    const fake = fakeEngine();
    const mixer = new SpatialEmitterMixer(fake.engine, (id) => ({
      ...sustainedBandVoiceSpec('media', 45),
      gain: id === 'em-live' ? 1 : 0,
    }));
    const gate = createSpatialPauseGate(mixer);
    try {
      // Frame while playing: the active emitter gets a voice.
      const candidates: SpatialCandidate[] = [
        { id: 'em-live', x: 1, y: 0, z: 0, active: true },
      ];
      const listener = { x: 0, y: 0, z: 0, rightX: 1, rightY: 0, rightZ: 0 };
      mixer.update(candidates, listener, SPATIAL_EMITTERS_CONFIG, 1);
      expect(fake.updated).toEqual(['em-live']);

      // Pause edge (the exact event SpatialAudioSystem listens to): voices
      // released and frame updates gated.
      gameEvents.emit('game:phase-changed', { previous: 'playing', next: 'paused' });
      expect(fake.releaseAll).toHaveBeenCalled();
      expect(gate.isPaused()).toBe(true);

      // Resuming un-gates; the next frame rebuilds the voice from pose.
      gameEvents.emit('game:phase-changed', { previous: 'paused', next: 'playing' });
      expect(gate.isPaused()).toBe(false);
      mixer.update(candidates, listener, SPATIAL_EMITTERS_CONFIG, 1);
      expect(fake.updated).toEqual(['em-live', 'em-live']);
    } finally {
      gate.dispose();
    }
  });
});
