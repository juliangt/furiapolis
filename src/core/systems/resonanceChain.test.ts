import { describe, expect, it } from 'vitest';

import {
  CHAIN_WINDOW_FLOOR_S,
  chainEchoDurationS,
  chainIncludes,
  createResonanceChain,
  noteChainEcho,
  noteChainEchoExpired,
  resetResonanceChain,
  type ChainRequirement,
} from './resonanceChain';

/** Shared fixture: the canonical N6 3-resonator order. */
const REQ: ChainRequirement[] = [
  { resonatorId: 'res.baja.1', orderIndex: 0 },
  { resonatorId: 'res.media.1', orderIndex: 1 },
  { resonatorId: 'res.alta.1', orderIndex: 2 },
];

const SUCCESS = { kind: 'success' } as const;
const progress = (resonatorId: string, orderIndex: number, total = 3) => ({
  kind: 'progress',
  resonatorId,
  orderIndex,
  total,
});
const wrongOrder = (resonatorId: string) => ({
  kind: 'failed',
  reason: 'wrong-order',
  resonatorId,
});
const timeout = (resonatorId: string) => ({ kind: 'failed', reason: 'timeout', resonatorId });

describe('resonanceChain — creation & validation', () => {
  it('sorts requirements by orderIndex into the required order', () => {
    const state = createResonanceChain([...REQ].reverse());
    expect(state.order).toEqual(['res.baja.1', 'res.media.1', 'res.alta.1']);
    expect(state.status).toBe('armed');
    expect(state.credited).toEqual([]);
  });

  it('accepts a latched-open seed (RF-087 persistence)', () => {
    const state = createResonanceChain(REQ, { open: true });
    expect(state.status).toBe('open');
  });

  it('throws on an empty chain (data bug, not a runtime condition)', () => {
    expect(() => createResonanceChain([])).toThrow();
  });

  it('throws on duplicate resonators', () => {
    expect(() =>
      createResonanceChain([
        { resonatorId: 'a', orderIndex: 0 },
        { resonatorId: 'a', orderIndex: 1 },
      ]),
    ).toThrow(/duplicate/);
  });

  it('throws on gapped / non-0-based order indices', () => {
    expect(() =>
      createResonanceChain([
        { resonatorId: 'a', orderIndex: 1 },
        { resonatorId: 'b', orderIndex: 2 },
      ]),
    ).toThrow(/orderIndex/);
    expect(() =>
      createResonanceChain([
        { resonatorId: 'a', orderIndex: 0 },
        { resonatorId: 'b', orderIndex: 0 },
      ]),
    ).toThrow(/orderIndex/);
  });
});

describe('resonanceChain — correct order', () => {
  it('progresses step by step and succeeds on the last echo', () => {
    const state = createResonanceChain(REQ);
    expect(noteChainEcho(state, 'res.baja.1')).toEqual(progress('res.baja.1', 0));
    expect(noteChainEcho(state, 'res.media.1')).toEqual(progress('res.media.1', 1));
    expect(noteChainEcho(state, 'res.alta.1')).toEqual(SUCCESS);
    expect(state.status).toBe('open');
    expect(state.credited).toEqual(['res.baja.1', 'res.media.1', 'res.alta.1']);
  });

  it('solves a single-resonator chain on its first echo', () => {
    const state = createResonanceChain([{ resonatorId: 'solo', orderIndex: 0 }]);
    expect(noteChainEcho(state, 'solo')).toEqual(SUCCESS);
    expect(state.status).toBe('open');
  });

  it('is order-sensitive: any permutation other than the required one fails', () => {
    const permutations = [
      ['res.media.1', 'res.baja.1', 'res.alta.1'],
      ['res.media.1', 'res.alta.1', 'res.baja.1'],
      ['res.alta.1', 'res.baja.1', 'res.media.1'],
      ['res.baja.1', 'res.alta.1', 'res.media.1'],
      ['res.alta.1', 'res.media.1', 'res.baja.1'],
    ];
    for (const sequence of permutations) {
      const state = createResonanceChain(REQ);
      const results = sequence.map((id) => noteChainEcho(state, id));
      expect(results.some((result) => result.kind === 'failed')).toBe(true);
      expect(state.status).toBe('armed');
    }
  });

  it('ignores echoes from resonators outside the chain', () => {
    const state = createResonanceChain(REQ);
    expect(noteChainEcho(state, 'rx.baja.1')).toEqual({ kind: 'ignored' });
    expect(state.credited).toEqual([]);
  });

  it('is idempotent per resonator (echo-started + injected pair)', () => {
    const state = createResonanceChain(REQ);
    expect(noteChainEcho(state, 'res.baja.1')).toEqual(progress('res.baja.1', 0));
    // Same resonator again (refresh / duplicate event): ignored, no fail.
    expect(noteChainEcho(state, 'res.baja.1')).toEqual({ kind: 'ignored' });
    expect(state.credited).toEqual(['res.baja.1']);
    // And the chain still completes cleanly afterwards.
    expect(noteChainEcho(state, 'res.media.1')).toEqual(progress('res.media.1', 1));
    expect(noteChainEcho(state, 'res.alta.1')).toEqual(SUCCESS);
  });
});

describe('resonanceChain — wrong order (soft reset)', () => {
  it('fails with wrong-order when an out-of-sequence echo starts mid-attempt', () => {
    const state = createResonanceChain(REQ);
    noteChainEcho(state, 'res.baja.1');
    expect(noteChainEcho(state, 'res.alta.1')).toEqual(wrongOrder('res.alta.1'));
  });

  it('fails with wrong-order on the very first echo of a wrong resonator', () => {
    const state = createResonanceChain(REQ);
    expect(noteChainEcho(state, 'res.media.1')).toEqual(wrongOrder('res.media.1'));
  });

  it('resets to a clean armed state (credited cleared)', () => {
    const state = createResonanceChain(REQ);
    noteChainEcho(state, 'res.baja.1');
    noteChainEcho(state, 'res.alta.1'); // wrong at position 1 (media expected)
    resetResonanceChain(state);
    expect(state.status).toBe('armed');
    expect(state.credited).toEqual([]);
  });

  it('allows a full re-trigger after the reset (non-punitive)', () => {
    const state = createResonanceChain(REQ);
    noteChainEcho(state, 'res.baja.1');
    noteChainEcho(state, 'res.alta.1'); // wrong
    resetResonanceChain(state);
    expect(noteChainEcho(state, 'res.baja.1')).toEqual(progress('res.baja.1', 0));
    expect(noteChainEcho(state, 'res.media.1')).toEqual(progress('res.media.1', 1));
    expect(noteChainEcho(state, 'res.alta.1')).toEqual(SUCCESS);
  });

  it('ignores the echo-cancelled cascade the reset itself triggers', () => {
    const state = createResonanceChain(REQ);
    noteChainEcho(state, 'res.baja.1');
    noteChainEcho(state, 'res.alta.1'); // wrong → conductor cancels all echoes
    resetResonanceChain(state);
    // The cancellations arrive back as expired/cancelled events: all ignored.
    expect(noteChainEchoExpired(state, 'res.baja.1')).toEqual({ kind: 'ignored' });
    expect(noteChainEchoExpired(state, 'res.alta.1')).toEqual({ kind: 'ignored' });
    // And a cancelled resonator can be re-echoed as the fresh attempt's step.
    expect(noteChainEcho(state, 'res.baja.1')).toEqual(progress('res.baja.1', 0));
  });
});

describe('resonanceChain — timeout (echo expiring mid-chain)', () => {
  it('fails with timeout when an echo expires while the attempt is engaged', () => {
    const state = createResonanceChain(REQ);
    noteChainEcho(state, 'res.baja.1');
    noteChainEcho(state, 'res.media.1');
    expect(noteChainEchoExpired(state, 'res.baja.1')).toEqual(timeout('res.baja.1'));
  });

  it('ignores an expiry when no attempt is engaged (idle exploration)', () => {
    const state = createResonanceChain(REQ);
    expect(noteChainEchoExpired(state, 'res.baja.1')).toEqual({ kind: 'ignored' });
    expect(state.status).toBe('armed');
    // The exploration echo still counts as the chain's first step afterwards.
    expect(noteChainEcho(state, 'res.baja.1')).toEqual(progress('res.baja.1', 0));
  });

  it('is solvable after a timeout fail once reset', () => {
    const state = createResonanceChain(REQ);
    noteChainEcho(state, 'res.baja.1');
    noteChainEchoExpired(state, 'res.baja.1');
    resetResonanceChain(state);
    expect(noteChainEcho(state, 'res.baja.1')).toEqual(progress('res.baja.1', 0));
    expect(noteChainEcho(state, 'res.media.1')).toEqual(progress('res.media.1', 1));
    expect(noteChainEcho(state, 'res.alta.1')).toEqual(SUCCESS);
  });
});

describe('resonanceChain — latch (RF-087 respawn safety)', () => {
  it('never re-locks: every input is ignored once open', () => {
    const state = createResonanceChain(REQ);
    noteChainEcho(state, 'res.baja.1');
    noteChainEcho(state, 'res.media.1');
    noteChainEcho(state, 'res.alta.1');
    expect(state.status).toBe('open');
    expect(noteChainEcho(state, 'res.baja.1')).toEqual({ kind: 'ignored' });
    expect(noteChainEcho(state, 'rx.outside.1')).toEqual({ kind: 'ignored' });
    expect(noteChainEchoExpired(state, 'res.baja.1')).toEqual({ kind: 'ignored' });
    resetResonanceChain(state);
    expect(state.status).toBe('open'); // reset cannot re-lock an open chain
  });

  it('restores the latch from persistence via the open seed', () => {
    // Simulates a session where PUZ-06-A was already solved: the conductor
    // seeds `open: true` from saveStore.puzzlesSolved — the door starts open
    // and the chain ignores new echoes.
    const state = createResonanceChain(REQ, { open: true });
    expect(noteChainEcho(state, 'res.baja.1')).toEqual({ kind: 'ignored' });
    expect(noteChainEcho(state, 'res.media.1')).toEqual({ kind: 'ignored' });
    expect(noteChainEcho(state, 'res.alta.1')).toEqual({ kind: 'ignored' });
    expect(state.status).toBe('open');
  });
});

describe('resonanceChain — helpers', () => {
  it('chainIncludes reports membership', () => {
    const state = createResonanceChain(REQ);
    expect(chainIncludes(state, 'res.media.1')).toBe(true);
    expect(chainIncludes(state, 'rx.baja.1')).toBe(false);
  });
});

describe('resonanceChain — Balanza timer window (SPEC 05 §4.2)', () => {
  const BASE = 20;

  it('keeps the base window on neutral effects', () => {
    expect(chainEchoDurationS(BASE, 1)).toBe(BASE);
  });

  it('applies the matrix multipliers (cristal ×0.9 / hierro ×1.1)', () => {
    expect(chainEchoDurationS(BASE, 0.9)).toBeCloseTo(18, 6);
    expect(chainEchoDurationS(BASE, 1.1)).toBeCloseTo(22, 6);
  });

  it('never goes below the SPEC 05 §4.2 floor', () => {
    expect(CHAIN_WINDOW_FLOOR_S).toBe(18);
    expect(chainEchoDurationS(BASE, 0.9)).toBeGreaterThanOrEqual(CHAIN_WINDOW_FLOOR_S);
    // A tuned-out config (over-aggressive multiplier) still clamps.
    expect(chainEchoDurationS(BASE, 0.5)).toBe(CHAIN_WINDOW_FLOOR_S);
    expect(chainEchoDurationS(BASE, 0)).toBe(CHAIN_WINDOW_FLOOR_S);
  });
});
