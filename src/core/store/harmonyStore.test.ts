import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HARMONY_CONFIG, HARMONY_ELECTRIC_CONFIG } from '../config';
import { gameEvents } from '../events';
import { useHarmonyStore } from './harmonyStore';

describe('harmonyStore (SPEC 05 §1)', () => {
  beforeEach(() => {
    useHarmonyStore.getState().restore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('drains stability per frame through the pure system', () => {
    useHarmonyStore.getState().tickHarmony({ deltaS: 1, sources: ['steam-jet'] });
    expect(useHarmonyStore.getState().stability).toBeCloseTo(80);
  });

  it('emits harmony:changed and per-source harmony:damaged events', () => {
    const changed = vi.fn();
    const damaged = vi.fn();
    gameEvents.on('harmony:changed', changed);
    gameEvents.on('harmony:damaged', damaged);
    useHarmonyStore.getState().tickHarmony({ deltaS: 1, sources: ['watcher-cone'] });
    expect(changed).toHaveBeenCalledWith(
      expect.objectContaining({ value: 85, delta: -15, source: 'tick' }),
    );
    expect(damaged).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'watcher-cone', amount: 15, value: 85 }),
    );
  });

  it('emits harmony:desynced once on the 0-crossing', () => {
    const desynced = vi.fn();
    gameEvents.on('harmony:desynced', desynced);
    useHarmonyStore.getState().tickHarmony({ deltaS: 10, sources: ['steam-jet'] });
    expect(useHarmonyStore.getState().stability).toBe(0);
    expect(useHarmonyStore.getState().desynced).toBe(true);
    expect(desynced).toHaveBeenCalledTimes(1);
    // Staying at 0 does not re-emit.
    useHarmonyStore.getState().tickHarmony({ deltaS: 1, sources: ['steam-jet'] });
    expect(desynced).toHaveBeenCalledTimes(1);
  });

  it('tracks the electric contact clock and resets it on application', () => {
    const store = useHarmonyStore.getState();
    // First contact applies immediately (clock starts at the cooldown).
    store.tickHarmony({ deltaS: 0, sources: ['electric-discharge'] });
    expect(useHarmonyStore.getState().stability).toBeCloseTo(
      100 - HARMONY_ELECTRIC_CONFIG.damage,
    );
    expect(useHarmonyStore.getState().electricContactElapsedS).toBe(0);

    // Re-contact before the cooldown is ignored (clock accumulates to 1 s).
    useHarmonyStore.getState().tickHarmony({ deltaS: 0.6, sources: ['electric-discharge'] });
    expect(useHarmonyStore.getState().stability).toBeCloseTo(
      100 - HARMONY_ELECTRIC_CONFIG.damage,
    );
    useHarmonyStore.getState().tickHarmony({ deltaS: 0.4, sources: ['electric-discharge'] });
    expect(useHarmonyStore.getState().stability).toBeCloseTo(
      100 - HARMONY_ELECTRIC_CONFIG.damage,
    );

    // After the 1 s cooldown it applies again.
    useHarmonyStore.getState().tickHarmony({ deltaS: 0, sources: ['electric-discharge'] });
    expect(useHarmonyStore.getState().stability).toBeCloseTo(
      100 - 2 * HARMONY_ELECTRIC_CONFIG.damage,
    );
  });

  it('holds and decrements the pulse immunity window', () => {
    const store = useHarmonyStore.getState();
    store.grantPulseImmunity();
    expect(useHarmonyStore.getState().pulseImmunityRemainingS).toBe(
      HARMONY_CONFIG.pulseImmunityS,
    );

    // Desync zone annulled while immune.
    useHarmonyStore.getState().tickHarmony({ deltaS: 1, sources: ['desync-zone'] });
    expect(useHarmonyStore.getState().stability).toBe(100);
    expect(useHarmonyStore.getState().pulseImmunityRemainingS).toBeCloseTo(7);

    // Immunity expires after 8 s of ticks.
    for (let i = 0; i < 71; i += 1) {
      useHarmonyStore.getState().tickHarmony({ deltaS: 0.1, sources: ['desync-zone'] });
    }
    expect(useHarmonyStore.getState().pulseImmunityRemainingS).toBeCloseTo(0);
    // After expiry the zone starts draining again.
    useHarmonyStore.getState().tickHarmony({ deltaS: 1, sources: ['desync-zone'] });
    expect(useHarmonyStore.getState().stability).toBeCloseTo(95);
  });

  it('restore returns to 100 (Calibration Station / respawn)', () => {
    useHarmonyStore.getState().tickHarmony({ deltaS: 10, sources: ['steam-jet'] });
    useHarmonyStore.getState().restore();
    const state = useHarmonyStore.getState();
    expect(state.stability).toBe(100);
    expect(state.feedback.tier).toBe(0);
    expect(state.desynced).toBe(false);
    expect(state.pulseImmunityRemainingS).toBe(0);
  });

  it('keeps the feedback snapshot materially stable to avoid render storms', () => {
    const before = useHarmonyStore.getState().feedback;
    // A tiny tick (0.1 damage at tier 0) shifts stability but not the
    // quantized feedback snapshot (same object reference).
    useHarmonyStore.getState().tickHarmony({ deltaS: 0.02, sources: ['desync-zone'] });
    const after = useHarmonyStore.getState().feedback;
    expect(after).toBe(before);
    expect(useHarmonyStore.getState().stability).toBeCloseTo(99.9);
  });

  it('setStability clamps, derives feedback and emits harmony:changed', () => {
    const changed = vi.fn();
    gameEvents.on('harmony:changed', changed);
    useHarmonyStore.getState().setStability(30, 'test');
    expect(useHarmonyStore.getState().stability).toBe(30);
    expect(useHarmonyStore.getState().feedback.tier).toBe(2);
    expect(changed).toHaveBeenCalledWith(
      expect.objectContaining({ value: 30, delta: -70, source: 'test' }),
    );
    // Out-of-range values clamp.
    useHarmonyStore.getState().setStability(120, 'test');
    expect(useHarmonyStore.getState().stability).toBe(100);
  });
});
