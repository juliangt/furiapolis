import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';

import { FREQUENCY_CONFIG } from '@/core/config';
import { gameEvents } from '@/core/events';
import { type BalanceSide } from '@/core/config';
import { useBalanceStore, useSaveStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import {
  balanceEffectsForLevel,
  createDualWindowGate,
  dualGateWindowS,
  isDualWindowExpired,
  noteDualInjection,
  noteDualWindowExpired,
  type DualWindowGateState,
} from '@/core/systems';

/**
 * Dual-window gate conductor (E14 / issue #15 part 4, SPEC 09 §N6
 * `PUZ-06-C`) — the scene-side wiring around the PURE controller
 * (`core/systems/dualWindowGate.ts`), mirroring the
 * `ResonanceChainConductor` pattern: it subscribes to `frequency:injected`
 * on the bus (no polling of injections), feeds the pure controller and
 * translates the returned steps back into `gate:dual-progress` /
 * `gate:dual-success` / `gate:dual-failed` events. The dual door listens
 * for `gate:dual-success`; the audio hooks (core/audio) carry the near-miss
 * dissonance. Feedback is diegetic only — no HUD copy, NO DAMAGE on fail.
 *
 * Window clock: GAME time (RF-137 — pauses freeze the window), accumulated
 * from `getGameDelta()` in a ref-only `useFrame` (no per-frame React state,
 * rule 1). The FIRST injection starts the shared window; expiry mid-attempt
 * is the `missingBand` near-miss; a second injection landing after the
 * window closed is the `lateBand` near-miss that re-arms with itself.
 *
 * Balanza (SPEC 05 §4.2): the `timer-window` multiplier for this level is
 * resolved ONCE on mount (`dualGateWindowS` clamps at the floor — the gate
 * stays solvable for every campaign decision). Scales at mount time, never
 * mid-attempt (same convention as PUZ-02-C / the chain conductor).
 *
 * Latch (RF-087 family): success calls `saveStore.markPuzzleSolved(gateId)`
 * — persisted immediately; the controller is seeded `open` from
 * `puzzlesSolved` on mount so a solved gate (and its open door) restores
 * verbatim after death/respawn/reload. The miss is non-punitive: a sting,
 * no damage, no checkpoint loss.
 */
export interface DualGateConductorProps {
  /** Puzzle latch id (e.g. `PUZ-06-C`) — also the gate event payload id. */
  gateId: string;
  /**
   * The two required (receiverId, band) pairs, e.g. media + alta. Order is
   * FREE: either injection may land first — the shared window is the
   * constraint, not a sequence (SPEC 09 §N6: "dentro de una ventana
   * común").
   */
  receivers: readonly [
    { id: string; band: 'media' | 'alta' },
    { id: string; band: 'media' | 'alta' },
  ];
  /**
   * 1-based level index for the Balanza effect lookup (N6 → 6). Dev
   * sandboxes omit it for neutral effects.
   */
  levelIndex?: number;
}

function balanzaTimerWindowScale(
  decisions: readonly BalanceSide[],
  levelIndex: number,
): number {
  return balanceEffectsForLevel(decisions, levelIndex)['timer-window'];
}

export function DualGateConductor({ gateId, receivers, levelIndex }: DualGateConductorProps) {
  // Pure controller: created once per mount, seeded open from the latch.
  const gateRef = useRef<DualWindowGateState>(
    createDualWindowGate(
      [receivers[0].band, receivers[1].band],
      { open: useSaveStore.getState().puzzlesSolved.includes(gateId) },
    ),
  );
  // Balanza scale + base window: resolved once per mount (never mid-attempt).
  const windowSRef = useRef(
    dualGateWindowS(
      FREQUENCY_CONFIG.dualGate.windowBaseS,
      levelIndex ? balanzaTimerWindowScale(useBalanceStore.getState().decisions, levelIndex) : 1,
    ),
  );
  // GAME-clock accumulator (RF-137): the shared window's time reference.
  const gameClockSRef = useRef(0);

  useFrame(() => {
    const gate = gateRef.current;
    gameClockSRef.current += getGameDelta();
    if (
      gate.status !== 'open' &&
      isDualWindowExpired(gate, gameClockSRef.current, windowSRef.current)
    ) {
      const result = noteDualWindowExpired(gate);
      if (result.kind === 'failed') {
        gameEvents.emit('gate:dual-failed', {
          gateId,
          missingBand: result.missingBand as 'media' | 'alta' | undefined,
        });
      }
    }
  });

  useEffect(() => {
    const gate = gateRef.current;
    const byReceiver = new Map(receivers.map((receiver) => [receiver.id, receiver.band]));

    const off = gameEvents.on('frequency:injected', ({ nodeId, band }) => {
      const requiredBand = byReceiver.get(nodeId);
      // Only injections on the gate's two receivers whose band matches the
      // receiver's requirement count (a media receiver fed alta is the
      // receiver's own rejection, not a gate input).
      if (requiredBand === undefined || band !== requiredBand) return;
      const result = noteDualInjection(
        gate,
        requiredBand,
        gameClockSRef.current,
        windowSRef.current,
      );
      switch (result.kind) {
        case 'progress':
          gameEvents.emit('gate:dual-progress', {
            gateId,
            band: requiredBand,
            credited: result.credited,
            total: result.total,
          });
          break;
        case 'success':
          gameEvents.emit('gate:dual-success', { gateId });
          // RF-087 latch: persisted immediately; `puzzle:solved` for the
          // narrative layer (SPEC 10 §6 convention).
          useSaveStore.getState().markPuzzleSolved(gateId);
          break;
        case 'failed':
          gameEvents.emit('gate:dual-failed', {
            gateId,
            lateBand: result.lateBand as 'media' | 'alta',
          });
          // Re-trigger: the late injection armed a fresh attempt — say so
          // immediately so the near-miss never reads as "nothing happened".
          if (result.reArmed) {
            gameEvents.emit('gate:dual-progress', {
              gateId,
              band: result.lateBand as 'media' | 'alta',
              credited: 1,
              total: 2,
            });
          }
          break;
        default:
          break; // ignored: latched open, refresh, or outside receiver.
      }
    });
    return off;
  }, [gateId, receivers]);

  return null;
}
