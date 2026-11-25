/**
 * Non-component runtime for `SpatialAudioSystem` (same pattern as
 * `playerRuntime`: pure logic split out of the component module so fast
 * refresh stays clean and headless tests can exercise the seams).
 */
import { gameEvents } from '@/core/events';
import type { SpatialCandidate } from '@/core/audio';

/**
 * Pause gate wiring: subscribes the mixer's release to
 * `game:phase-changed → paused` and reports whether frame updates are
 * gated. The component mounts it in an effect and checks `isPaused()` at
 * the top of `useFrame`.
 */
export function createSpatialPauseGate(mixer: { releaseAll(): void }) {
  const state = { paused: false };
  const off = gameEvents.on('game:phase-changed', ({ next }) => {
    if (next === 'paused') {
      state.paused = true;
      mixer.releaseAll();
    } else if (next === 'playing') {
      state.paused = false;
    }
  });
  return {
    isPaused: () => state.paused,
    dispose: () => off(),
  };
}

/**
 * Snapshot the registry's audible emitters into `out` (fixed capacity) and
 * return how many slots were filled. Pure: real `frequencyNodeRegistry`
 * runtime objects go straight in — receivers, 0 Hz nodes contribute
 * nothing; inactive emitters are passed through for the mixer's selection
 * to filter (absorb mechanics silence them by activity, not absence).
 */
export function snapshotSpatialCandidates(
  nodes: Iterable<{
    id: string;
    kind: string;
    hz: number;
    active: boolean;
    position: readonly [number, number, number];
  }>,
  out: SpatialCandidate[],
): number {
  let count = 0;
  for (const node of nodes) {
    if (count >= out.length) break;
    if (node.kind !== 'emitter' || node.hz <= 0) continue;
    const slot = out[count];
    slot.id = node.id;
    slot.x = node.position[0];
    slot.y = node.position[1];
    slot.z = node.position[2];
    slot.active = node.active;
    count++;
  }
  return count;
}
