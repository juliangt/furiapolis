import { useEffect } from 'react';
import { gameEvents } from '@/core/events';
import { useBalanceStore, useBalanceUiStore, useGameStore, useSaveStore, useToolStore } from '@/core/store';
import { requestTeleport } from '@/entities';
import { playerRuntime } from '@/entities/playerRuntime';
import { STORY_LEVEL_ID } from './level-07.data';

/**
 * DEV-ONLY puzzle bridge for N7 playtests (statically dev-gated): mirrors
 * the `?scene=puz07` / `?scene=lab` / `?scene=barolo` sandbox bridges so
 * the full-run traversal and the injection steps can be driven without
 * aiming, while everything downstream (trigger events → latches → relays →
 * watchers; story conductor; valve decision) runs the REAL pipeline.
 *
 * - `__tpY(x, z, y?)` teleport with altitude (LevelDevBridge's `__tp` is
 *   ground-level only — the tower needs altitude drops).
 * - `__fall()` drops the player into the course kill volume (fall →
 *   checkpoint cost measurement).
 * - `__puz07()` dumps latches / checkpoint / gravity / position.
 * - `__relay(n)` drives one PUZ-07-D relay without aiming (the
 *   `interaction:activated` event path is the real pipeline).
 * - `__fillHigh()` / `__discard()` / `__slots()` slot-discipline playtests.
 * - `__valve07(side)` drives the REAL Balance overlay stores (decision 7,
 *   slot 6) — what an armed valve's interaction produces.
 * - `__puz07Events()` dumps the recorded story + puzzle event log.
 */
export function PuzzleBridge07() {
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    const events: Array<{ event: string; payload: unknown; t: number }> = [];
    const record = (event: string) => (payload: unknown) => {
      events.push({ event, payload, t: Math.round(performance.now()) });
    };
    const offs = [
      gameEvents.on('trigger:entered', record('trigger:entered')),
      gameEvents.on('puzzle:solved', record('puzzle:solved')),
      gameEvents.on('story:beat-started', record('story:beat-started')),
      gameEvents.on('story:beat-completed', record('story:beat-completed')),
      gameEvents.on('balance:decision-confirmed', record('balance:decision-confirmed')),
      gameEvents.on('level:completed', record('level:completed')),
    ];
    bridge.__tpY = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    bridge.__fall = () => {
      const p = playerRuntime.position;
      // Drop into the tower kill volume (its center Y — containment is a
      // per-frame box test).
      requestTeleport(p.x, p.z, -1.5);
    };
    bridge.__puz07 = () => ({
      position: { ...playerRuntime.position },
      gravityScale: playerRuntime.gravityScale,
      latched: [...useSaveStore.getState().puzzlesSolved].filter((id) => id.startsWith('PUZ-07')),
      storyLevel: STORY_LEVEL_ID,
    });
    bridge.__relay = (n: number) => {
      const step = [1, 2, 3][n - 1];
      if (step) gameEvents.emit('interaction:activated', { nodeId: `em.n7.disconnect-${step}` });
      return (bridge.__puz07 as () => unknown)();
    };
    bridge.__fillHigh = () => {
      // Dev-only synthetic alta capture into the active slot (the SwarmRoom
      // shortcut): commit via the tool store's real capture path.
      const tool = useToolStore.getState();
      const slot = tool.slots[tool.activeSlotIndex];
      if (slot.kind === 'locked') return false;
      tool.commitCaptureToActiveSlot({
        emitterId: 'em.n7.corridor.1',
        sample: { hz: 880, phase: 1, band: 'alta', sourceId: 'em.n7.corridor.1' },
      });
      return true;
    };
    bridge.__discard = () => useToolStore.getState().discardActiveSlot();
    bridge.__valve07 = (side: 'cristal' | 'hierro' = 'cristal') => {
      // Dev-only seed: the slot-6 decision only exists as decision 7 of 8 in
      // a real run — restore the six prior decisions when the registry is
      // short (same restore action the save loader uses).
      if (useBalanceStore.getState().decisions.length < 6) {
        useBalanceStore.getState().restore(['cristal', 'hierro', 'cristal', 'cristal', 'hierro', 'cristal']);
      }
      const ui = useBalanceUiStore.getState();
      ui.open('level-07', 6);
      useBalanceUiStore.getState().choose(side);
      useBalanceUiStore.getState().confirm();
      return useBalanceStore.getState().decisions;
    };
    // The desktop window can sit unfocused while the tab is 'visible': the
    // game clock then freezes (RF-137) and headless validation stalls. The
    // bridge forces the phase so automated checks run deterministic.
    bridge.__phase = (phase?: 'playing' | 'paused') => {
      if (phase) useGameStore.getState().setPhase(phase);
      return useGameStore.getState().phase;
    };
    bridge.__puz07Events = () => events;
    return () => {
      for (const off of offs) off();
      delete bridge.__tpY;
      delete bridge.__fall;
      delete bridge.__puz07;
      delete bridge.__relay;
      delete bridge.__fillHigh;
      delete bridge.__discard;
      delete bridge.__valve07;
      delete bridge.__phase;
      delete bridge.__puz07Events;
    };
  }, []);
  return null;
}
