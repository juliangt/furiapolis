import { useEffect, useRef } from 'react';

import { FREQUENCY_CONFIG } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useBalanceStore, useSaveStore } from '@/core/store';
import {
  balanceEffectsForLevel,
  chainEchoDurationS,
  createResonanceChain,
  noteChainEcho,
  noteChainEchoExpired,
  resetResonanceChain,
} from '@/core/systems';
import { cancelResonatorEcho, startResonatorEcho } from '@/entities/resonatorRuntime';

/**
 * Resonance chain conductor (E14 / issue #15 part 2, SPEC 09 §N6) — the
 * scene-side wiring around the PURE controller (`core/systems/
 * resonanceChain.ts`): it subscribes to the resonator echo events on the bus
 * (no polling), feeds the pure controller and translates the returned steps
 * back into `chain:progress` / `chain:success` / `chain:failed` events. The
 * acoustic door listens for `chain:success`; the audio hooks (core/audio)
 * carry the sting feedback. Feedback is diegetic only — no HUD copy.
 *
 * Balanza (SPEC 05 §4.2): the `timer-window` multiplier for this level is
 * resolved ONCE on mount and applied by REFRESHING each correct-order echo
 * to the scaled window (part 1's `startResonatorEcho` refresh is silent — no
 * duplicate events). The scaled window never crosses the SPEC 05 §4.2 floor
 * (`chainEchoDurationS` clamps), so the chain stays solvable for every
 * campaign decision. Scales at chain mount time, never mid-attempt (same
 * convention as PUZ-02-C's 90 s cycle, E10 part 4).
 *
 * Latch (RF-087 family): success calls `saveStore.markPuzzleSolved(chainId)`
 * — persisted immediately, survives death/respawn and sessions; the state is
 * seeded `open` from `puzzlesSolved` on mount so a solved chain (and its
 * open door) restores verbatim. The reset is non-punitive: echoes are
 * cancelled, a sting plays, no damage and no checkpoint loss.
 */
export interface ResonanceChainConductorProps {
  /** Puzzle latch id (e.g. `PUZ-06-A`) — also the chain event payload id. */
  chainId: string;
  /** Resonator ids in the required echo order. */
  order: readonly string[];
  /**
   * 1-based level index for the Balanza effect lookup (N6 → 6: shaped by
   * decision 5). Dev sandboxes omit it for neutral effects.
   */
  levelIndex?: number;
}

export function ResonanceChainConductor({ chainId, order, levelIndex }: ResonanceChainConductorProps) {
  // Pure controller: created once per mount, seeded open from the latch.
  const chainRef = useRef(
    createResonanceChain(
      order.map((resonatorId, orderIndex) => ({ resonatorId, orderIndex })),
      { open: useSaveStore.getState().puzzlesSolved.includes(chainId) },
    ),
  );

  useEffect(() => {
    const chain = chainRef.current;
    // Balanza scale: resolved once per mount (never mid-attempt).
    const timerWindowScale = levelIndex
      ? balanceEffectsForLevel(useBalanceStore.getState().decisions, levelIndex)['timer-window']
      : 1;
    const scaledWindowS = chainEchoDurationS(FREQUENCY_CONFIG.resonator.echoDurationS, timerWindowScale);

    // A correct echo re-arms the resonator at the BALANZA-scaled window so
    // the campaign difficulty bends the chain's real timer (silent refresh —
    // no duplicate `resonator:echo-started`).
    const creditEcho = (resonatorId: string) => {
      const result = noteChainEcho(chain, resonatorId);
      switch (result.kind) {
        case 'progress':
          startResonatorEcho(resonatorId, scaledWindowS);
          gameEvents.emit('chain:progress', {
            chainId,
            resonatorId,
            orderIndex: result.orderIndex,
            total: result.total,
          });
          break;
        case 'success':
          gameEvents.emit('chain:success', { chainId });
          // RF-087 latch: persisted immediately; also announces
          // `puzzle:solved` for the narrative layer (SPEC 10 §6 convention).
          useSaveStore.getState().markPuzzleSolved(chainId);
          break;
        case 'failed':
          resetResonanceChain(chain);
          // Soft reset: cancel every chain echo (the visually collapsing
          // rings are half the feedback; the dissonant sting is the other).
          for (const id of chain.order) cancelResonatorEcho(id);
          gameEvents.emit('chain:failed', { chainId, reason: result.reason });
          break;
        default:
          break; // ignored: refresh, outside resonator, or latched open.
      }
    };

    const offs = [
      // Fresh echo (accepted injection, first time): the order signal. A
      // wrong-order injection ALWAYS produces a fresh echo-started (the
      // resets of this conductor cancel every chain echo first, so no stale
      // echo can swallow it) — echo events alone are a complete signal, and
      // feeding `frequency:injected` too would double-process one injection
      // (fail → reset → second fail). Re-injecting an already-echoing
      // resonator is a silent refresh (part 1 semantics): it re-arms that
      // resonator's own window but never breaks the sequence.
      gameEvents.on('resonator:echo-started', ({ id }) => creditEcho(id)),
      // Timeout: an echo expiring while an attempt is engaged fails the
      // chain (the window is diegetic — the echoes ARE the timer).
      gameEvents.on('resonator:echo-expired', ({ id }) => {
        const result = noteChainEchoExpired(chain, id);
        if (result.kind === 'failed') {
          resetResonanceChain(chain);
          for (const resonatorId of chain.order) cancelResonatorEcho(resonatorId);
          gameEvents.emit('chain:failed', { chainId, reason: result.reason });
        }
      }),
      // `resonator:echo-cancelled` is ONLY emitted by this conductor's own
      // resets — already accounted for; nothing to do (documented).
    ];
    return () => {
      for (const off of offs) off();
    };
  }, [chainId, levelIndex, order]);

  return null;
}
