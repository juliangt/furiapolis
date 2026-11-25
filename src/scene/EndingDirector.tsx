import { useEffect } from 'react';
import type { EndingSceneId } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useEndingStore } from '@/core/store';
import { ENDING_SCENE_REGISTRY } from './levels/endings/registry';

/**
 * EndingDirector — RF-043 scene selection + playback hand-off (SPEC 05
 * §4.3 / SPEC 10 §4, E17 part 3, issue #18).
 *
 * At Armonía Cero (`boss:defeated`, fired once by `bossStore`) it starts
 * the ending flow: `endingStore.beginEnding()` resolves the run's decision
 * sequence through the pure layer (`core/systems/endings.ts` over
 * `balance.ts`) into one of the 3 scene ids and emits
 * `ending:started {sceneId}`. The selection is derived, never stored in
 * the save — the decision sequence itself persists (SPEC 02 §4
 * `balance: string[]`), so reloads re-resolve identically.
 *
 * Playback: the selected scene component comes from the registry seam
 * (`levels/endings/registry.ts` — Part 4 plugs the 3 ending scenes there;
 * every slot is `null` until then). Mounted in Level08 alongside the boss.
 */
export function EndingDirector() {
  // Selection trigger: the bus is the only input (no per-frame work).
  useEffect(
    () =>
      gameEvents.on('boss:defeated', () => {
        useEndingStore.getState().beginEnding();
      }),
    [],
  );

  // Playback hand-off: reactive select — flips only when a scene is chosen.
  const sceneId: EndingSceneId | null = useEndingStore((s) => s.sceneId);
  if (sceneId === null) return null;
  const Scene = ENDING_SCENE_REGISTRY[sceneId];
  if (!Scene) return null; // Part 4 slot not filled yet.
  return <Scene />;
}
