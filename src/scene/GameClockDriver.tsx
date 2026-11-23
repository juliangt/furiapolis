import { useFrame } from '@react-three/fiber';
import { gameNowMs, advanceGame } from '@/core/time';
import { useToolStore } from '@/core/store';

/**
 * Single owner of the simulation clock (RF-137, E07b phase 1).
 *
 * Mounted FIRST in `Experience`, before every gameplay system: R3F executes
 * same-priority `useFrame` callbacks in mount order, so this callback runs
 * before any consumer reads the clock — the value they see via
 * `getGameDelta()` is always this frame's.
 *
 * Two responsibilities per frame:
 * 1. `advanceGame(delta)` — compute the game delta (clamped, 0 while paused
 *    or hidden) and advance the accumulated game time.
 * 2. `toolStore.tickLock(gameNowMs())` — the Diapasón shriek lock is checked
 *    against game time every frame, EVEN when the delta is 0: expiry is
 *    evaluated each frame, time simply does not advance while paused
 *    (issue #33 — the lock previously never expired because nothing ticked
 *    it; now it also survives pauses instead of expiring during them).
 *
 * Renders nothing.
 */
export function GameClockDriver() {
  useFrame((_, delta) => {
    advanceGame(delta);
    useToolStore.getState().tickLock(gameNowMs());
  });
  return null;
}
