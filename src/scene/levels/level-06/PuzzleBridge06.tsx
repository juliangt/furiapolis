import { useEffect } from 'react';
import { FREQUENCY_CONFIG, type Band } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useBalanceStore, useBalanceUiStore, useSaveStore } from '@/core/store';
import { requestTeleport, setReceiverCurrentEffect, startResonatorEcho } from '@/entities';
import { LEVEL_06_GATE } from './level-06.data';

/**
 * DEV-ONLY puzzle bridge for N6 playtests (statically dev-gated): mirrors
 * the `?scene=teatro` sandbox bridges so the injection steps of the full
 * run can be driven without aiming, while everything downstream (echo
 * events → chain conductor → latch → stage gate; receiver effect → dual
 * gate window → door) runs the REAL pipeline.
 *
 * - `__startEcho(id)` starts a resonator echo (chain order signal).
 * - `__gateInject('media'|'alta')` drives one dual-gate receiver's
 *   accepted injection (end-of-pipeline shape: effect set +
 *   `frequency:injected` emitted, exactly what InjectSystem delivers).
 * - `__chainEvents()` / `__gateEvents()` dump the recorded event logs.
 */
export function PuzzleBridge06() {
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    const events: Array<{ event: string; payload: unknown; t: number }> = [];
    const record = (event: string) => (payload: unknown) => {
      events.push({ event, payload, t: Math.round(performance.now()) });
    };
    const offs = [
      gameEvents.on('chain:progress', record('chain:progress')),
      gameEvents.on('chain:success', record('chain:success')),
      gameEvents.on('chain:failed', record('chain:failed')),
      gameEvents.on('gate:dual-progress', record('gate:dual-progress')),
      gameEvents.on('gate:dual-success', record('gate:dual-success')),
      gameEvents.on('gate:dual-failed', record('gate:dual-failed')),
    ];
    bridge.__startEcho = (id: string) => startResonatorEcho(id, FREQUENCY_CONFIG.resonator.echoDurationS);
    // Teleport WITH altitude (LevelDevBridge's __tp is ground-level only) —
    // needed to drop onto the stage top for the PUZ-06-B trigger playtest.
    bridge.__tpY = (x: number, z: number, y: number) => requestTeleport(x, z, y);
    bridge.__gateInject = (band: 'media' | 'alta') => {
      const receiver = LEVEL_06_GATE.receivers.find((entry) => entry.band === band);
      if (!receiver) {
        console.info(`[level-06] no gate receiver for band '${band}'`);
        return;
      }
      setReceiverCurrentEffect(receiver.id, {});
      gameEvents.emit('frequency:injected', {
        nodeId: receiver.id,
        hz: band === 'media' ? 440 : 880,
        phase: 1,
        band: band as Band,
        accepted: true,
        effect: {},
      });
    };
    bridge.__chainEvents = () => events.filter((entry) => entry.event.startsWith('chain:'));
    bridge.__gateEvents = () => events.filter((entry) => entry.event.startsWith('gate:'));
    // Válvula #6 decision WITHOUT the geometric interaction (the E-press /
    // prompt path is shared entity behavior proven in N1–N5): drive the REAL
    // Balance overlay stores — open the 2-step flow and confirm — exactly
    // what an armed valve's interaction produces (decision 6, slot 5).
    bridge.__valve06 = (side: 'cristal' | 'hierro' = 'cristal') => {
      // Dev-only seed: the slot-5 decision only exists as decision 6 of 8 in
      // a real run — restore the five prior decisions when the registry is
      // short (same restore action the save loader uses).
      if (useBalanceStore.getState().decisions.length < 5) {
        useBalanceStore.getState().restore(['cristal', 'hierro', 'cristal', 'cristal', 'hierro']);
      }
      const ui = useBalanceUiStore.getState();
      ui.open('level-06', 5);
      useBalanceUiStore.getState().choose(side);
      useBalanceUiStore.getState().confirm();
      return useBalanceStore.getState().decisions;
    };
    bridge.__puz06 = () => ({
      latched: [...useSaveStore.getState().puzzlesSolved].filter((id) => id.startsWith('PUZ-06')),
    });
    return () => {
      for (const off of offs) off();
      delete bridge.__startEcho;
      delete bridge.__tpY;
      delete bridge.__gateInject;
      delete bridge.__chainEvents;
      delete bridge.__gateEvents;
      delete bridge.__valve06;
      delete bridge.__puz06;
    };
  }, []);
  return null;
}
