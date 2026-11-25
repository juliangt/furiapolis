import { describe, expect, it } from 'vitest';

import {
  createDualWindowGate,
  DUAL_WINDOW_FLOOR_S,
  dualGateIncludesBand,
  dualGateWindowS,
  isDualWindowExpired,
  noteDualInjection,
  noteDualWindowExpired,
  resetDualWindowGate,
  type DualWindowGateState,
} from './dualWindowGate';

const WINDOW = 5;

function armed(): DualWindowGateState {
  return createDualWindowGate(['media', 'alta']);
}

describe('createDualWindowGate', () => {
  it('rejects duplicate bands (config error, not a puzzle)', () => {
    expect(() => createDualWindowGate(['media', 'media'])).toThrow(/must differ/);
  });

  it('starts armed/idle and remembers its bands', () => {
    const state = armed();
    expect(state.status).toBe('armed');
    expect(state.first).toBeNull();
    expect(dualGateIncludesBand(state, 'media')).toBe(true);
    expect(dualGateIncludesBand(state, 'alta')).toBe(true);
    expect(dualGateIncludesBand(state, 'baja')).toBe(false);
  });

  it('can be seeded open (RF-087 latch restore)', () => {
    expect(createDualWindowGate(['media', 'alta'], { open: true }).status).toBe('open');
  });
});

describe('noteDualInjection — success paths', () => {
  it('first injection starts the window as progress', () => {
    const state = armed();
    expect(noteDualInjection(state, 'media', 12, WINDOW)).toEqual({
      kind: 'progress',
      band: 'media',
      credited: 1,
      total: 2,
    });
    expect(state.first).toEqual({ band: 'media', startedS: 12 });
  });

  it('either band can be first (media then alta)', () => {
    const state = armed();
    noteDualInjection(state, 'media', 0, WINDOW);
    expect(noteDualInjection(state, 'alta', WINDOW, WINDOW)).toEqual({ kind: 'success' });
    expect(state.status).toBe('open');
  });

  it('alta first then media also succeeds (order is free)', () => {
    const state = armed();
    noteDualInjection(state, 'alta', 3, WINDOW);
    expect(noteDualInjection(state, 'media', 3 + WINDOW, WINDOW)).toEqual({ kind: 'success' });
  });

  it('boundary hit at exactly Δt = windowS counts (generous ≤)', () => {
    const state = armed();
    noteDualInjection(state, 'media', 10, WINDOW);
    expect(noteDualInjection(state, 'alta', 10 + WINDOW, WINDOW)).toEqual({ kind: 'success' });
  });
});

describe('noteDualInjection — near misses', () => {
  it('slot A late: partner window closed → failed naming the late band, re-arms with it', () => {
    const state = armed();
    noteDualInjection(state, 'media', 0, WINDOW);
    const result = noteDualInjection(state, 'alta', 0 + WINDOW + 0.01, WINDOW);
    expect(result).toEqual({ kind: 'failed', lateBand: 'alta', reArmed: true });
    // The late injection itself is the new first credit (re-trigger).
    expect(state.status).toBe('armed');
    expect(state.first).toEqual({ band: 'alta', startedS: WINDOW + 0.01 });
  });

  it('slot B late: symmetrical (alta first, media late)', () => {
    const state = armed();
    noteDualInjection(state, 'alta', 5, WINDOW);
    const result = noteDualInjection(state, 'media', 11, WINDOW);
    expect(result).toEqual({ kind: 'failed', lateBand: 'media', reArmed: true });
    expect(state.first).toEqual({ band: 'media', startedS: 11 });
  });

  it('after a fail the re-armed attempt can succeed on its own', () => {
    const state = armed();
    noteDualInjection(state, 'media', 0, WINDOW);
    noteDualInjection(state, 'alta', 9, WINDOW); // late → re-arms with alta
    expect(noteDualInjection(state, 'media', 12, WINDOW)).toEqual({ kind: 'success' });
  });

  it('a band already credited inside the window is a refresh (ignored)', () => {
    const state = armed();
    noteDualInjection(state, 'media', 2, WINDOW);
    expect(noteDualInjection(state, 'media', 4, WINDOW)).toEqual({ kind: 'ignored' });
    // ...and the refresh did not disturb the window start.
    expect(noteDualInjection(state, 'alta', 2 + WINDOW, WINDOW)).toEqual({ kind: 'success' });
  });

  it('injections on non-gate bands are ignored', () => {
    const state = armed();
    expect(noteDualInjection(state, 'baja', 0, WINDOW)).toEqual({ kind: 'ignored' });
    expect(state.first).toBeNull();
  });

  it('everything is ignored once latched open (RF-087)', () => {
    const state = armed();
    noteDualInjection(state, 'media', 0, WINDOW);
    noteDualInjection(state, 'alta', 1, WINDOW);
    expect(noteDualInjection(state, 'media', 2, WINDOW)).toEqual({ kind: 'ignored' });
    expect(noteDualInjection(state, 'alta', 3, WINDOW)).toEqual({ kind: 'ignored' });
  });
});

describe('noteDualWindowExpired — one missing', () => {
  it('expiry with one credit fails naming the band still owed', () => {
    const state = armed();
    noteDualInjection(state, 'media', 0, WINDOW);
    expect(isDualWindowExpired(state, WINDOW, WINDOW)).toBe(false);
    expect(isDualWindowExpired(state, WINDOW + 0.01, WINDOW)).toBe(true);
    expect(noteDualWindowExpired(state)).toEqual({
      kind: 'failed',
      missingBand: 'media',
      reArmed: false,
    });
    // Reset to idle: no attempt engaged, ready for a fresh first injection.
    expect(state.first).toBeNull();
  });

  it('symmetrical for alta first', () => {
    const state = armed();
    noteDualInjection(state, 'alta', 7, WINDOW);
    expect(noteDualWindowExpired(state)).toEqual({
      kind: 'failed',
      missingBand: 'alta',
      reArmed: false,
    });
  });

  it('expiry with no attempt engaged is ignored (idle echo noise)', () => {
    expect(noteDualWindowExpired(armed())).toEqual({ kind: 'ignored' });
  });

  it('expiry after a latch is ignored', () => {
    const state = armed();
    noteDualInjection(state, 'media', 0, WINDOW);
    noteDualInjection(state, 'alta', 1, WINDOW);
    expect(noteDualWindowExpired(state)).toEqual({ kind: 'ignored' });
  });

  it('a fresh attempt after an expiry-fail succeeds normally', () => {
    const state = armed();
    noteDualInjection(state, 'media', 0, WINDOW);
    noteDualWindowExpired(state);
    noteDualInjection(state, 'media', 20, WINDOW);
    expect(noteDualInjection(state, 'alta', 23, WINDOW)).toEqual({ kind: 'success' });
  });
});

describe('resetDualWindowGate', () => {
  it('clears the engaged attempt without touching the latch', () => {
    const state = armed();
    noteDualInjection(state, 'media', 0, WINDOW);
    resetDualWindowGate(state);
    expect(state.first).toBeNull();
    expect(state.status).toBe('armed');

    noteDualInjection(state, 'media', 0, WINDOW);
    noteDualInjection(state, 'alta', 1, WINDOW);
    resetDualWindowGate(state); // no-op on an open gate.
    expect(state.status).toBe('open');
  });
});

describe('Balanza window scaling (SPEC 05 §4.2 floor discipline)', () => {
  it('scales neutrally at 1', () => {
    expect(dualGateWindowS(5, 1)).toBe(5);
  });

  it('hierro (×1.1) widens the window', () => {
    expect(dualGateWindowS(5, 1.1)).toBeCloseTo(5.5);
  });

  it('cristal (×0.9) narrows but stays above the floor', () => {
    expect(dualGateWindowS(5, 0.9)).toBeCloseTo(DUAL_WINDOW_FLOOR_S);
  });

  it('never crosses the floor even with a tuned-out config', () => {
    expect(dualGateWindowS(5, 0.5)).toBe(DUAL_WINDOW_FLOOR_S);
    expect(DUAL_WINDOW_FLOOR_S).toBeGreaterThan(0);
  });

  it('the floor itself keeps the gate solvable (both in time)', () => {
    const state = armed();
    const floor = dualGateWindowS(5, 0.5);
    noteDualInjection(state, 'media', 100, floor);
    expect(noteDualInjection(state, 'alta', 100 + floor, floor)).toEqual({ kind: 'success' });
  });
});
