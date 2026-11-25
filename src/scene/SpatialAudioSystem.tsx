import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { SPATIAL_EMITTERS_CONFIG } from '@/core/config';
import { audioEngine, SpatialEmitterMixer, sustainedBandVoiceSpec, type SpatialCandidate, type SpatialListener } from '@/core/audio';
import { gameEvents } from '@/core/events';
import { frequencyNodeRegistry } from '@/entities/frequencyNodeRuntime';

/**
 * Frame-driven spatial audio for world emitters (RF-116, SPEC 12 §2
 * "Emisores en el mundo").
 *
 * Each frame: snapshot the frequency node registry's emitters into a
 * preallocated scratch array, hand it to `SpatialEmitterMixer` with the
 * camera pose (position + right basis axis), and let it diff/create/update
 * the engine's sustained spatial voices — distance attenuation + stereo
 * pan, capped at the nearest `SPATIAL_EMITTERS_CONFIG.audibleCap` nodes.
 * INACTIVE emitters (absorb mechanics) contribute nothing, so their voices
 * fade out cleanly.
 *
 * Zero React state and zero per-frame allocations: scratch lives at module
 * level (same pattern as `playerRuntime` — one mounted system per level),
 * registry values are copied into fixed slots, and all Web Audio mutation
 * happens through the engine.
 *
 * Game-clock respect: on `game:phase-changed → paused` every spatial voice
 * is released and frame updates stop (same contract as the heartbeat
 * scheduler in `hooks.ts`); `playing` resumes updates.
 */

/** Scratch capacity: max emitters considered per frame (N3 has ~6). */
const MAX_CANDIDATES = 128;

// -- Module-level scratch (no per-frame allocations; not shared — exactly
// one SpatialAudioSystem is mounted, inside LevelFrequencySystems). ---------

const scratchCandidates: SpatialCandidate[] = Array.from({ length: MAX_CANDIDATES }, () => ({
  id: '',
  x: 0,
  y: 0,
  z: 0,
  active: false,
}));

const scratchListener: SpatialListener = { x: 0, y: 0, z: 0, rightX: 1, rightY: 0, rightZ: 0 };

const pausedState = { paused: false };

function specForEmitter(id: string): ReturnType<typeof sustainedBandVoiceSpec> {
  const node = frequencyNodeRegistry.get(id);
  return sustainedBandVoiceSpec(node?.bands[0] ?? 'media', node?.hz ?? 45);
}

export function SpatialAudioSystem() {
  const camera = useThree((state) => state.camera);

  // Mixer caches one sustained spec per emitter id (band + Hz are static).
  const mixer = useMemo(
    () => new SpatialEmitterMixer(audioEngine, specForEmitter),
    [],
  );

  // Pause gate: the spec requires audio to respect the game clock (E18 task
  // list; heartbeat precedent in hooks.ts). Pausing releases every voice —
  // resuming rebuilds them on the next frame from the current pose.
  useEffect(() => {
    const offPhase = gameEvents.on('game:phase-changed', ({ next }) => {
      if (next === 'paused') {
        pausedState.paused = true;
        mixer.releaseAll();
      } else if (next === 'playing') {
        pausedState.paused = false;
      }
    });
    return () => {
      offPhase();
      mixer.dispose(); // releases voices + drops the spec cache
    };
  }, [mixer]);

  useFrame(() => {
    if (pausedState.paused) return;

    // Snapshot emitters into scratch slots (fixed capacity; registry
    // registration is static per level, far below the cap in practice).
    let count = 0;
    for (const node of frequencyNodeRegistry.values()) {
      if (count >= scratchCandidates.length) break;
      if (node.kind !== 'emitter' || node.hz <= 0) continue;
      const slot = scratchCandidates[count];
      slot.id = node.id;
      slot.x = node.position[0];
      slot.y = node.position[1];
      slot.z = node.position[2];
      slot.active = node.active;
      count++;
    }

    // Listener pose: camera position + right basis column of its world
    // matrix (mutating the scratch object — no vector allocations).
    scratchListener.x = camera.position.x;
    scratchListener.y = camera.position.y;
    scratchListener.z = camera.position.z;
    const elements = camera.matrixWorld.elements;
    scratchListener.rightX = elements[0];
    scratchListener.rightY = elements[1];
    scratchListener.rightZ = elements[2];

    mixer.update(scratchCandidates, scratchListener, SPATIAL_EMITTERS_CONFIG, count);
  });

  return null;
}
