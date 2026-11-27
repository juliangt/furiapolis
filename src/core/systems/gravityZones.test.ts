import { describe, expect, it } from 'vitest';
import { GRAVITY_ZONE_CONFIG } from '@/core/config';
import {
  beginGravityTransition,
  clampGravityScale,
  createGravityTransition,
  resolveGravity,
  resolveGravityScale,
  stepGravityTransition,
  type GravityZoneDef,
} from './gravityZones';

function zone(overrides: Partial<GravityZoneDef> = {}): GravityZoneDef {
  return {
    id: 'gz.test',
    scale: 0.3,
    priority: 0,
    inverted: false,
    enabled: true,
    ...overrides,
  };
}

describe('resolveGravityScale', () => {
  it('returns the base scale when no zone is active', () => {
    expect(resolveGravityScale([], 1)).toBe(1);
    expect(resolveGravityScale([zone({ enabled: false })], 1)).toBe(1);
  });

  it('applies a single active zone scale', () => {
    expect(resolveGravityScale([zone({ scale: 0.3 })])).toBe(0.3);
    expect(resolveGravityScale([zone({ scale: 2 })])).toBe(2);
  });

  it('highest priority wins when zones overlap', () => {
    const zones = [
      zone({ id: 'a', scale: 0.3, priority: 1 }),
      zone({ id: 'b', scale: 1.5, priority: 5 }),
      zone({ id: 'c', scale: 0.8, priority: 3 }),
    ];
    expect(resolveGravityScale(zones)).toBe(1.5);
  });

  it('equal priority resolves to the weaker (lower) scale', () => {
    const zones = [
      zone({ id: 'a', scale: 2, priority: 4 }),
      zone({ id: 'b', scale: 0.3, priority: 4 }),
    ];
    expect(resolveGravityScale(zones)).toBe(0.3);
  });

  it('disabled zones never win, even at top priority', () => {
    const zones = [
      zone({ id: 'a', scale: 2, priority: 9, enabled: false }),
      zone({ id: 'b', scale: 0.5, priority: 1 }),
    ];
    expect(resolveGravityScale(zones)).toBe(0.5);
  });

  it('maps inverted zones to the strong-low-gravity fallback', () => {
    expect(
      resolveGravityScale([zone({ scale: -1, inverted: true, priority: 10 })]),
    ).toBe(GRAVITY_ZONE_CONFIG.invertedFallbackScale);
  });

  it('clamps out-of-range scales to the 0.3–2 range', () => {
    expect(resolveGravityScale([zone({ scale: 0.05 })])).toBe(0.3);
    expect(resolveGravityScale([zone({ scale: 10 })])).toBe(2);
  });

  it('clamps the base scale too', () => {
    expect(resolveGravityScale([], 0.1)).toBe(0.3);
    expect(resolveGravityScale([], 5)).toBe(2);
  });
});

describe('clampGravityScale', () => {
  it('keeps in-range values untouched', () => {
    expect(clampGravityScale(0.3)).toBe(0.3);
    expect(clampGravityScale(1)).toBe(1);
    expect(clampGravityScale(2)).toBe(2);
  });
});

describe('gravity transition (lerp ≤ 0.5 s)', () => {
  it('converges a full swing (1 → 0.3) within the 0.5 s budget', () => {
    const state = createGravityTransition(1);
    beginGravityTransition(state, 0.3);
    let t = 0;
    while (state.current !== state.target && t < 1) {
      stepGravityTransition(state, 1 / 60);
      t += 1 / 60;
    }
    expect(state.current).toBe(0.3);
    expect(t).toBeLessThanOrEqual(GRAVITY_ZONE_CONFIG.transitionS + 1e-9);
  });

  it('converges within budget for the heavy extreme too (1 → 2)', () => {
    const state = createGravityTransition(1);
    beginGravityTransition(state, 2);
    let t = 0;
    while (state.current !== state.target && t < 1) {
      stepGravityTransition(state, 1 / 30);
      t += 1 / 30;
    }
    expect(state.current).toBe(2);
    expect(t).toBeLessThanOrEqual(GRAVITY_ZONE_CONFIG.transitionS + 1e-9);
  });

  it('moves monotonically and never overshoots the target', () => {
    const state = createGravityTransition(1);
    beginGravityTransition(state, 0.3);
    let previous = state.current;
    for (let i = 0; i < 60; i++) {
      const value = stepGravityTransition(state, 1 / 120);
      expect(value).toBeGreaterThanOrEqual(0.3);
      expect(value).toBeLessThanOrEqual(1);
      expect(Math.abs(value - 0.3)).toBeLessThanOrEqual(Math.abs(previous - 0.3));
      previous = value;
    }
    expect(state.current).toBe(0.3);
  });

  it('short jumps converge proportionally faster', () => {
    const state = createGravityTransition(1);
    beginGravityTransition(state, 0.9);
    // distance 0.1 over 0.5 s → 0.2 units/s → done in 0.5 s; at 0.25 s it is half-way.
    stepGravityTransition(state, 0.25);
    expect(state.current).toBeCloseTo(0.95, 10);
  });

  it('stays settled when the target equals the current value', () => {
    const state = createGravityTransition(1);
    expect(beginGravityTransition(state, 1)).toBe(false);
    expect(stepGravityTransition(state, 0.5)).toBe(1);
  });

  it('handles entry and exit symmetrically (1 → 0.3 → 1)', () => {
    const state = createGravityTransition(1);
    beginGravityTransition(state, 0.3);
    for (let i = 0; i < 60; i++) stepGravityTransition(state, 1 / 120);
    expect(state.current).toBe(0.3);
    beginGravityTransition(state, 1);
    for (let i = 0; i < 60; i++) stepGravityTransition(state, 1 / 120);
    expect(state.current).toBe(1);
  });

  it('retargets mid-flight without spikes', () => {
    const state = createGravityTransition(1);
    beginGravityTransition(state, 0.3);
    stepGravityTransition(state, 0.25); // half-way: 0.65
    beginGravityTransition(state, 1.2); // reverse toward a heavy zone
    const next = stepGravityTransition(state, 0.05);
    expect(next).toBeGreaterThan(0.65);
    expect(next).toBeLessThan(1.2);
  });
});

describe('resolveGravity (issue #132 — true inversion + fallback switch)', () => {
  it('resolves TRUE inversion for an inverted winner (fallback off)', () => {
    expect(
      resolveGravity([zone({ scale: 0.3, inverted: true, priority: 10 })]),
    ).toEqual({ scale: 0.3, inverted: true });
  });

  it('keeps non-inverted winners normal', () => {
    expect(resolveGravity([zone({ scale: 2, priority: 10 })])).toEqual({
      scale: 2,
      inverted: false,
    });
  });

  it('maps inverted winners to the strong-low fallback when enabled', () => {
    // Temporarily flip the config switch (the module reads it live).
    const original = GRAVITY_ZONE_CONFIG.invertedFallbackEnabled;
    try {
      (GRAVITY_ZONE_CONFIG.invertedFallbackEnabled as boolean) = true;
      expect(
        resolveGravity([zone({ scale: -1, inverted: true, priority: 10 })]),
      ).toEqual({
        scale: GRAVITY_ZONE_CONFIG.invertedFallbackScale,
        inverted: false,
      });
    } finally {
      (GRAVITY_ZONE_CONFIG.invertedFallbackEnabled as boolean) = original;
    }
  });

  it('applies the same priority/tie-break rules before the inversion flag', () => {
    const zones = [
      zone({ id: 'low', scale: 0.3, inverted: true, priority: 1 }),
      zone({ id: 'high', scale: 1.5, priority: 6 }),
    ];
    expect(resolveGravity(zones)).toEqual({ scale: 1.5, inverted: false });
    // Equal priority → weaker wins even when inverted.
    expect(
      resolveGravity([
        zone({ id: 'a', scale: 2, priority: 4 }),
        zone({ id: 'b', scale: 0.3, inverted: true, priority: 4 }),
      ]),
    ).toEqual({ scale: 0.3, inverted: true });
  });

  it('returns the clamped base state when no zone is active', () => {
    expect(resolveGravity([], 1)).toEqual({ scale: 1, inverted: false });
    expect(resolveGravity([zone({ enabled: false, inverted: true })], 0.1)).toEqual({
      scale: 0.3,
      inverted: false,
    });
  });

  it('resolveGravityScale agrees with resolveGravity on the multiplier', () => {
    const zones = [zone({ scale: 0.3, inverted: true, priority: 10 })];
    expect(resolveGravityScale(zones)).toBe(resolveGravity(zones).scale);
  });
});
