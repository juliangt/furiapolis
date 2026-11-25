import { describe, expect, it } from 'vitest';
import {
  HARMONY_CONFIG,
  HARMONY_DAMAGE_SOURCES,
  HARMONY_ELECTRIC_CONFIG,
} from '../config';
import {
  advanceHarmonyTimer,
  clampStability,
  deriveFeedback,
  feedbackTierIndexOf,
  isDesyncImmune,
  isElectricContactReady,
  tickHarmony,
  type HarmonyTickInput,
} from './harmony';

const BASE: HarmonyTickInput = {
  deltaS: 1,
  sources: [],
  pulseImmunityRemainingS: 0,
  electricContactElapsedS: HARMONY_CONFIG.electric.reapplicationCooldownS,
};

const tick = (stability: number, overrides: Partial<HarmonyTickInput> = {}) =>
  tickHarmony(stability, { ...BASE, ...overrides });

describe('harmony damage rates (SPEC 05 §1.1)', () => {
  it('drains each continuous source at its configured rate per second', () => {
    expect(tick(100, { sources: ['desync-zone'] }).stability).toBeCloseTo(95);
    expect(tick(100, { sources: ['steam-jet'] }).stability).toBeCloseTo(80);
    expect(tick(100, { sources: ['turret-beam'] }).stability).toBeCloseTo(75);
    expect(tick(100, { sources: ['watcher-cone'] }).stability).toBeCloseTo(85);
  });

  it('scales with the frame delta (5/s over 0.25 s = 1.25)', () => {
    const result = tick(100, { deltaS: 0.25, sources: ['desync-zone'] });
    expect(result.stability).toBeCloseTo(98.75);
  });

  it('sums concurrent sources', () => {
    const result = tick(100, { deltaS: 1, sources: ['desync-zone', 'steam-jet'] });
    expect(result.stability).toBeCloseTo(75);
  });

  it('applies the electric one-shot (30 per contact) when the cooldown has elapsed', () => {
    const result = tick(100, { sources: ['electric-discharge'] });
    expect(result.stability).toBeCloseTo(
      100 - HARMONY_ELECTRIC_CONFIG.damage,
    );
    expect(result.electricContactApplied).toBe(true);
    expect(result.appliedBySource['electric-discharge']).toBeCloseTo(
      HARMONY_ELECTRIC_CONFIG.damage,
    );
  });

  it('honors the 1 s electric re-application cooldown', () => {
    // Immediately after a contact (elapsed 0): blocked.
    const blocked = tick(100, {
      sources: ['electric-discharge'],
      electricContactElapsedS: 0,
    });
    expect(blocked.stability).toBe(100);
    expect(blocked.electricContactApplied).toBe(false);
    // 0.999 s later: still blocked.
    const almost = tick(100, {
      sources: ['electric-discharge'],
      electricContactElapsedS: 0.999,
    });
    expect(almost.stability).toBe(100);
    // At 1 s: applied again.
    const ready = tick(100, {
      sources: ['electric-discharge'],
      electricContactElapsedS: 1,
    });
    expect(ready.electricContactApplied).toBe(true);
  });

  it('annuls the desync zone during pulse immunity but not other sources', () => {
    const immune = tick(100, {
      sources: ['desync-zone', 'turret-beam'],
      pulseImmunityRemainingS: 8,
    });
    expect(immune.stability).toBeCloseTo(75); // only the turret beam (25/s).
    expect(immune.appliedBySource['desync-zone']).toBeUndefined();

    const expired = tick(100, {
      sources: ['desync-zone', 'turret-beam'],
      pulseImmunityRemainingS: 0,
    });
    expect(expired.stability).toBeCloseTo(70);
  });
});

describe('timers and clamping', () => {
  it('ticks countdown clocks down, clamped at 0', () => {
    expect(advanceHarmonyTimer(8, 3)).toBeCloseTo(5);
    expect(advanceHarmonyTimer(2, 5)).toBe(0);
    expect(isDesyncImmune(0.1)).toBe(true);
    expect(isDesyncImmune(0)).toBe(false);
    expect(isElectricContactReady(1)).toBe(true);
    expect(isElectricContactReady(0.5)).toBe(false);
  });

  it('clamps stability at 0 and 100', () => {
    expect(clampStability(-5)).toBe(0);
    expect(clampStability(120)).toBe(100);
    const lethal = tick(1, { deltaS: 10, sources: ['steam-jet'] });
    expect(lethal.stability).toBe(0);
    expect(lethal.damageApplied).toBeCloseTo(1); // only what remained.
    expect(tick(100).stability).toBe(100);
  });

  it('never regenerates passively: idle ticks leave stability untouched', () => {
    expect(tick(42, { deltaS: 100 }).stability).toBe(42);
    expect(tick(0, { deltaS: 100 }).stability).toBe(0);
  });
});

describe('feedback tiers and boundaries (SPEC 05 §1.2)', () => {
  it('maps inclusive tier boundaries', () => {
    expect(feedbackTierIndexOf(100)).toBe(0);
    expect(feedbackTierIndexOf(75)).toBe(0);
    expect(feedbackTierIndexOf(74.9)).toBe(1);
    expect(feedbackTierIndexOf(50)).toBe(1);
    expect(feedbackTierIndexOf(49.9)).toBe(2);
    expect(feedbackTierIndexOf(25)).toBe(2);
    expect(feedbackTierIndexOf(24.9)).toBe(3);
    expect(feedbackTierIndexOf(0)).toBe(3);
  });

  it('matches the tier table at tier tops: aberration 0 / 0.3 / 0.8 / 1.5 px', () => {
    expect(deriveFeedback(75).aberrationPx).toBe(0);
    expect(deriveFeedback(74).aberrationPx).toBeCloseTo(0.3);
    expect(deriveFeedback(49).aberrationPx).toBeCloseTo(0.8);
    expect(deriveFeedback(24).aberrationPx).toBeCloseTo(1.5);
  });

  it('ramps the heartbeat linearly per tier: 60→90→130→170 bpm', () => {
    expect(deriveFeedback(100).heartbeatBpm).toBe(60);
    expect(deriveFeedback(75).heartbeatBpm).toBe(60);
    expect(deriveFeedback(50).heartbeatBpm).toBe(90);
    expect(deriveFeedback(25).heartbeatBpm).toBe(130);
    expect(deriveFeedback(0).heartbeatBpm).toBe(170);
    // Mid tier 1 (top 75, bottom 50): halfway → 75 bpm.
    expect(deriveFeedback(62.5).heartbeatBpm).toBeCloseTo(75);
  });

  it('flags irregular heartbeat only in the last tier', () => {
    expect(deriveFeedback(30).heartbeatIrregular).toBe(false);
    expect(deriveFeedback(10).heartbeatIrregular).toBe(true);
  });

  it('ramps vignette intensity monotonically 0→1 across the full range', () => {
    expect(deriveFeedback(100).vignetteIntensity).toBe(0);
    expect(deriveFeedback(0).vignetteIntensity).toBe(1);
    expect(deriveFeedback(75).vignetteIntensity).toBe(0);
    expect(deriveFeedback(0).tier).toBe(3);
  });
});

describe('monotonicity and reversibility (RF-035)', () => {
  const sweep = (from: number, to: number, step: number) => {
    const dir = Math.sign(to - from);
    const points: number[] = [];
    for (let s = from; dir * (s - to) < 0; s += dir * step) points.push(s);
    points.push(to);
    return points.map((s) => deriveFeedback(s));
  };

  it('is monotone: decreasing stability never softens the feedback', () => {
    const down = sweep(100, 0, 0.5);
    for (let i = 1; i < down.length; i += 1) {
      expect(down[i].vignetteIntensity).toBeGreaterThanOrEqual(
        down[i - 1].vignetteIntensity,
      );
      expect(down[i].heartbeatBpm).toBeGreaterThanOrEqual(down[i - 1].heartbeatBpm);
      expect(down[i].aberrationPx).toBeGreaterThanOrEqual(down[i - 1].aberrationPx);
      expect(down[i].tier).toBeGreaterThanOrEqual(down[i - 1].tier);
    }
  });

  it('is reversible: a full damage-then-station-restore cycle reproduces the snapshot', () => {
    const start = deriveFeedback(100);
    // Damage down to ~37 (turret beam for 2.52 s)…
    let stability = 100;
    for (let i = 0; i < 252; i += 1) {
      stability = tick(stability, { deltaS: 0.01, sources: ['turret-beam'] }).stability;
    }
    expect(stability).toBeCloseTo(37);
    const damaged = deriveFeedback(stability);
    expect(damaged.tier).toBe(2);

    // …then a Calibration Station restores to 100 (SPEC 05 §2) and the
    // derived snapshot is exactly the starting one (pure function).
    const restored = deriveFeedback(100);
    expect(restored).toEqual(start);
    // And re-damaging to the same value reproduces the same snapshot.
    expect(deriveFeedback(37)).toEqual(damaged);
  });

  it('keeps the damage tick and the derivation consistent', () => {
    // Config sanity: every declared continuous source appears with a rate
    // (steam-jet, desync-zone, turret-beam, watcher-cone, boss-laser).
    const continuous = HARMONY_DAMAGE_SOURCES.filter((d) => d.ratePerS != null);
    expect(continuous).toHaveLength(5);
    const result = tick(60, { sources: ['steam-jet'] });
    expect(result.feedback).toEqual(deriveFeedback(result.stability));
  });
});

// ---------------------------------------------------------------------------
// Heat-wave one-shot contact (boss F1, SPEC 08 §2 — E16 part 3)
// ---------------------------------------------------------------------------

describe('tickHarmony — heat-wave contact', () => {
  const BASE = { deltaS: 0.1, sources: ['heat-wave'] as const, pulseImmunityRemainingS: 0 };

  it('applies HARMONY_CONFIG.heatWave.damage (30) once when ready', () => {
    const r = tickHarmony(100, { ...BASE, electricContactElapsedS: 99, heatWaveContactElapsedS: 99 });
    expect(r.stability).toBe(70);
    expect(r.heatWaveContactApplied).toBe(true);
  });

  it('does NOT reapply within the cooldown (caller resets the clock to 0)', () => {
    const r = tickHarmony(70, { ...BASE, electricContactElapsedS: 99, heatWaveContactElapsedS: 0.2 });
    expect(r.stability).toBe(70);
    expect(r.heatWaveContactApplied).toBe(false);
  });

  it('ready defaults when the caller omits the clock (arena-less callers unaffected)', () => {
    const r = tickHarmony(100, { ...BASE, electricContactElapsedS: 99 });
    expect(r.stability).toBe(70);
  });
});
