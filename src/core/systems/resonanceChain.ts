/**
 * Resonance chain (E14 / issue #15 part 2, SPEC 09 §N6) — the star puzzle's
 * PURE rule: resonators must echo in a required order; all echoing
 * simultaneously (before any echo expires) opens the acoustic door; an echo
 * started out of sequence soft-resets the chain with clear, non-punitive
 * feedback (no damage, no checkpoint loss — the caller decides the feedback;
 * this layer only returns results).
 *
 * Zero three.js / React / Rapier / bus imports — pure functions, state held
 * by the caller (same convention as `valveSequence.ts`). The scene-level
 * conductor translates resonator echo events into `noteChainEcho` /
 * `noteChainEchoExpired` calls and the returned `ChainStepResult` into bus
 * events (`chain:progress` / `chain:success` / `chain:failed`).
 *
 * Simultaneity is structural, not clocked: an accepted injection STARTS an
 * echo of the full window, and any expiry mid-chain fails the chain, so
 * "completed the order" implies "all echoes alive at once". This keeps the
 * controller free of timers and makes the 20 s window diegetic (the echoes
 * themselves ARE the timer, part 1).
 *
 * Timer fairness (SPEC 05 §4.2 / issue #15 risk): the echo window scales by
 * the Balanza `timer-window` multiplier (×0.9 cristal / ×1.1 hierro) and
 * NEVER drops below the spec floor (`chainEchoDurationS` clamps) — the
 * minimum solvable window is guaranteed for every campaign decision.
 */

import { FREQUENCY_CONFIG } from '../config';

// ---------------------------------------------------------------------------
// Input shape
// ---------------------------------------------------------------------------

/** One chain requirement: a resonator and its 0-based position in the order. */
export interface ChainRequirement {
  resonatorId: string;
  orderIndex: number;
}

// ---------------------------------------------------------------------------
// Result / state
// ---------------------------------------------------------------------------

/** Why a chain attempt failed (drives the non-punitive reset feedback). */
export type ChainFailReason = 'wrong-order' | 'timeout';

/** Result of one controller input. The conductor maps it to bus events. */
export type ChainStepResult =
  /** Input did not affect the chain (not in the order, refresh, or latched). */
  | { kind: 'ignored' }
  /** A correct-order echo: `orderIndex` is the resonator's position. */
  | { kind: 'progress'; resonatorId: string; orderIndex: number; total: number }
  /** All resonators echoed in order — the acoustic door opens (latched). */
  | { kind: 'success' }
  /** Soft reset. The caller cancels remaining echoes + plays the feedback. */
  | { kind: 'failed'; reason: ChainFailReason; resonatorId: string };

/** Mutable controller state (lives in the conductor; never persisted raw). */
export interface ResonanceChainState {
  /** Resonator ids in the required echo order (validated at creation). */
  readonly order: readonly string[];
  /** `'open'` once solved — LATCHED: all later inputs are ignored. */
  status: 'armed' | 'open';
  /** Ids credited so far in the current attempt (prefix of `order`). */
  credited: readonly string[];
}

/**
 * Build the chain state from requirements. Data bugs throw at setup, not
 * mid-play: duplicate resonators, duplicate/missing order indices, or an
 * empty chain are rejected.
 */
export function createResonanceChain(
  requirements: readonly ChainRequirement[],
  options: { open?: boolean } = {},
): ResonanceChainState {
  if (requirements.length === 0) {
    throw new Error('ResonanceChain: chain needs at least one requirement');
  }
  const sorted = [...requirements].sort((a, b) => a.orderIndex - b.orderIndex);
  const order = sorted.map((requirement) => requirement.resonatorId);
  if (new Set(order).size !== order.length) {
    throw new Error('ResonanceChain: duplicate resonatorId in requirements');
  }
  sorted.forEach((requirement, index) => {
    if (requirement.orderIndex !== index) {
      throw new Error(
        `ResonanceChain: orderIndex must be 0..n-1 with no gaps (got ${requirement.orderIndex} at position ${index})`,
      );
    }
  });
  return { order, status: options.open ? 'open' : 'armed', credited: [] };
}

/** Whether `id` participates in the chain. */
export function chainIncludes(state: ResonanceChainState, id: string): boolean {
  return state.order.includes(id);
}

// ---------------------------------------------------------------------------
// Inputs (called from the conductor on the resonator echo bus events)
// ---------------------------------------------------------------------------

/**
 * An echo STARTED (or was REFRESHED by a re-injection) on `resonatorId`.
 * Refreshes count as touches too: re-injecting a resonator that is not the
 * expected next one breaks the sequence even though no fresh `echo-started`
 * event fires — hence the idempotent credit (a second touch of an already
 * credited resonator, e.g. the paired bus events, is ignored).
 */
export function noteChainEcho(state: ResonanceChainState, resonatorId: string): ChainStepResult {
  if (state.status === 'open') return { kind: 'ignored' }; // Latched (RF-087).
  if (!chainIncludes(state, resonatorId)) return { kind: 'ignored' };
  if (state.credited.includes(resonatorId)) return { kind: 'ignored' };
  const expected = state.order[state.credited.length];
  if (resonatorId !== expected) {
    return { kind: 'failed', reason: 'wrong-order', resonatorId };
  }
  const credited = [...state.credited, resonatorId];
  if (credited.length === state.order.length) {
    // All echoes alive simultaneously → open and LATCH.
    state.credited = credited;
    state.status = 'open';
    return { kind: 'success' };
  }
  state.credited = credited;
  return {
    kind: 'progress',
    resonatorId,
    orderIndex: credited.length - 1,
    total: state.order.length,
  };
}

/**
 * An echo EXPIRED naturally (its 20 s window ran out). While an attempt is
 * engaged (at least one credited echo, chain not yet open) this is the
 * timeout fail — the window closed before the order completed. An expiry
 * with no attempt engaged (idle exploration) is just an echo ending: ignored.
 * After a fail the chain is already reset (no credited echoes), so the
 * cancellations the conductor performs are ignored here too.
 */
export function noteChainEchoExpired(
  state: ResonanceChainState,
  resonatorId: string,
): ChainStepResult {
  if (state.status === 'open') return { kind: 'ignored' }; // Latched (RF-087).
  if (state.credited.length === 0) return { kind: 'ignored' };
  return { kind: 'failed', reason: 'timeout', resonatorId };
}

/**
 * Soft reset back to the armed state (wrong order or timeout). Does NOT
 * touch the latch: an open chain can never re-lock — the door stays open
 * through death/respawn and re-entry (RF-087 family).
 */
export function resetResonanceChain(state: ResonanceChainState): void {
  if (state.status === 'open') return;
  state.credited = [];
}

// ---------------------------------------------------------------------------
// Balanza timer window (SPEC 05 §4.2 — issue #15 risk: "timer fairness")
// ---------------------------------------------------------------------------

/**
 * SPEC 05 §4.2 floor for the chain window: the harshest matrix decision
 * (cristal, ×0.9) on the 20 s base must never shorten the window below
 * this — completability is guaranteed for every campaign decision.
 */
export const CHAIN_WINDOW_FLOOR_S = FREQUENCY_CONFIG.chain.timerWindowFloorS;

/**
 * Effective echo window for the chain given the Balanza `timer-window`
 * multiplier (neutral 1 / cristal 0.9 / hierro 1.1). Clamped at the SPEC
 * 05 §4.2 floor: a multiplier below the floor's ratio (a tuned-out config)
 * still cannot break completability.
 */
export function chainEchoDurationS(baseS: number, timerWindowScale: number): number {
  return Math.max(CHAIN_WINDOW_FLOOR_S, baseS * timerWindowScale);
}
