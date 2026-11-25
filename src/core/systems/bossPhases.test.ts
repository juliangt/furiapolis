import { describe, expect, it } from 'vitest';
import { BOSS_PHASES, getBossPhase } from '../config';
import {
  decideBossTransition,
  initialBossTimers,
  retryPhase,
  tickBossTimers,
  type BossTimerState,
} from './bossPhases';

const PHASE_1 = getBossPhase('phase-1');
const PHASE_2 = getBossPhase('phase-2');
const PHASE_3 = getBossPhase('phase-3');

describe('decideBossTransition (pure, SPEC 08 §2–§4)', () => {
  it('returns null while the regulator quota is unmet', () => {
    expect(decideBossTransition(PHASE_1, 0)).toBeNull();
    expect(decideBossTransition(PHASE_1, 3)).toBeNull();
    expect(decideBossTransition(PHASE_2, 1)).toBeNull();
  });

  it('advances F1 → F2 at 4 regulators (SPEC 08 §2 apertura)', () => {
    expect(decideBossTransition(PHASE_1, 4)).toBe('phase-2');
    expect(decideBossTransition(PHASE_1, 7)).toBe('phase-2');
  });

  it('advances F2 → F3 at 2 secondary regulators (SPEC 08 §3 apertura)', () => {
    expect(decideBossTransition(PHASE_2, 2)).toBe('phase-3');
  });

  it('never auto-advances phase 3 (victory sequence, not regulators)', () => {
    expect(PHASE_3.regulators).toBe(0);
    expect(decideBossTransition(PHASE_3, 0)).toBeNull();
    expect(decideBossTransition(PHASE_3, 99)).toBeNull();
  });

  it('walks the whole progression from the config alone', () => {
    expect(BOSS_PHASES.map((p) => p.id)).toEqual(['phase-1', 'phase-2', 'phase-3']);
  });
});

describe('retryPhase (pure, RF-074 / SPEC 08 §5)', () => {
  it('keeps the current phase when it is the highest reached', () => {
    expect(retryPhase('phase-2', 'phase-1')).toBe('phase-2');
    expect(retryPhase('phase-3', 'phase-3')).toBe('phase-3');
  });

  it('restarts at the checkpoint phase when it is ahead (session anchor)', () => {
    expect(retryPhase('phase-1', 'phase-3')).toBe('phase-3');
    expect(retryPhase('phase-2', 'phase-3')).toBe('phase-3');
  });

  it('never rewinds below the reached phase', () => {
    expect(retryPhase('phase-3', 'phase-1')).toBe('phase-3');
  });
});

describe('boss attack timers (pure)', () => {
  const TIMERS = PHASE_1.attackTimers;

  it('initializes elapsed at period minus initial delay', () => {
    const timers = initialBossTimers(TIMERS);
    const heat = TIMERS.find((t) => t.id === 'heat-wave');
    expect(heat?.initialDelayS).toBeUndefined();
    expect(timers['heat-wave']).toBe(0); // full period → fires on first tick boundary
    // Phase 1 has no delayed timers; phase 2's ring-tilt delays 4 s.
    expect(initialBossTimers(PHASE_2.attackTimers)['ring-tilt']).toBe(4);
    expect(initialBossTimers(PHASE_2.attackTimers)['laser-sweep']).toBe(0);
  });

  it('accumulates elapsed without firing before the period', () => {
    const result = tickBossTimers(TIMERS, initialBossTimers(TIMERS), 2);
    expect(result.fired).toEqual([]);
    expect(result.timers['heat-wave']).toBe(2);
  });

  it('fires exactly the timers whose period elapsed and wraps them', () => {
    const elapsed: BossTimerState = { 'heat-wave': 5.5, 'vapor-jets': 4.2 };
    const result = tickBossTimers(TIMERS, elapsed, 1);
    // heat-wave 5.5+1 → fires (wrap 0.5); vapor-jets 4.2+1 → also fires (wrap 0.2).
    expect(result.fired).toEqual(['heat-wave', 'vapor-jets']);
    expect(result.timers['heat-wave']).toBeCloseTo(0.5);
    expect(result.timers['vapor-jets']).toBeCloseTo(0.2);
  });

  it('keeps cadence exact under a long frame (overshoot carry)', () => {
    // A single tick fires AT MOST once per timer: 13 s ≫ period 6 fires once
    // and carries the remainder (7) into the next window, so no beat is lost
    // and cadence stays exact.
    const result = tickBossTimers([{ id: 'heat-wave', periodS: 6 }], { 'heat-wave': 0 }, 13);
    expect(result.fired).toEqual(['heat-wave']);
    expect(result.timers['heat-wave']).toBeCloseTo(7);
  });

  it('re-fires every period under repeated ticks', () => {
    let timers = initialBossTimers(TIMERS);
    const fired: string[] = [];
    for (let i = 0; i < 60; i++) {
      const result = tickBossTimers(TIMERS, timers, 1);
      timers = result.timers;
      fired.push(...result.fired);
    }
    expect(fired.filter((id) => id === 'heat-wave')).toHaveLength(10);
    expect(fired.filter((id) => id === 'vapor-jets')).toHaveLength(12);
  });
});
