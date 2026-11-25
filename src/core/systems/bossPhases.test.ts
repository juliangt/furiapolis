import { describe, expect, it } from 'vitest';
import { BOSS_CONFIG, BOSS_PHASES, getBossPhase } from '../config';
import {
  approachValue,
  decideBossTransition,
  f3FlashAmount,
  f3FlashColorForBeat,
  initialBossTimers,
  isF3OverrideActive,
  retryPhase,
  stepWatchersNeutralizedHold,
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

  it('advances F2 → F3 at 2 secondary regulators + the watcher hold (SPEC 08 §3 apertura)', () => {
    // Co-condition: the quota alone does NOT open F3 — the hold must run.
    expect(decideBossTransition(PHASE_2, 2)).toBeNull();
    expect(decideBossTransition(PHASE_2, 2, 9.9)).toBeNull();
    expect(
      decideBossTransition(PHASE_2, 2, BOSS_CONFIG.phase2.watchers.neutralizeHoldS),
    ).toBe('phase-3');
    expect(decideBossTransition(PHASE_2, 2, 60)).toBe('phase-3');
  });

  it('ignores the watcher hold argument outside phase 2', () => {
    expect(decideBossTransition(PHASE_1, 4, 0)).toBe('phase-2');
    expect(decideBossTransition(PHASE_1, 4, 999)).toBe('phase-2');
  });

  it('keeps F2 closed while the hold runs even with the quota met earlier', () => {
    // Order-independence: regulators first, hold later (or the reverse).
    expect(decideBossTransition(PHASE_2, 2, 5)).toBeNull();
    expect(decideBossTransition(PHASE_2, 1, 99)).toBeNull();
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

describe('stepWatchersNeutralizedHold (pure, SPEC 08 §3 co-condition)', () => {
  it('accumulates only while ALL watchers stay neutralized', () => {
    expect(stepWatchersNeutralizedHold(0, true, 1)).toBe(1);
    expect(stepWatchersNeutralizedHold(4, true, 1.5)).toBe(5.5);
  });

  it('resets to 0 the moment any watcher recovers', () => {
    expect(stepWatchersNeutralizedHold(9.9, false, 0.1)).toBe(0);
  });

  it('never accumulates from a broken streak (simultaneous wording)', () => {
    let hold = 0;
    hold = stepWatchersNeutralizedHold(hold, true, 6);
    hold = stepWatchersNeutralizedHold(hold, false, 0.016); // one recovers
    hold = stepWatchersNeutralizedHold(hold, true, 3); // re-stunned: from zero
    expect(hold).toBe(3);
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
    // ring-tilt: period 16 − initialDelay 4 → first tilt at t=12 (E16 part 6
    // duration balance: 8 s tilt cycle + 8 s level rest between firings).
    expect(initialBossTimers(PHASE_2.attackTimers)['ring-tilt']).toBe(12);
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

describe('isF3OverrideActive (pure, SPEC 08 §4 — E16 part 6)', () => {
  it('is active ONLY during phase 3', () => {
    expect(isF3OverrideActive('phase-1', false)).toBe(false);
    expect(isF3OverrideActive('phase-2', false)).toBe(false);
    expect(isF3OverrideActive('phase-3', false)).toBe(true);
  });

  it('latches off on boss defeat (Armonía Cero) regardless of phase', () => {
    expect(isF3OverrideActive('phase-3', true)).toBe(false);
    expect(isF3OverrideActive('phase-1', true)).toBe(false);
  });
});

describe('f3 flash helpers (pure, SPEC 08 §4 destellos)', () => {
  it('alternates red / gold accents per beat', () => {
    expect(f3FlashColorForBeat(0)).toBe('red');
    expect(f3FlashColorForBeat(1)).toBe('gold');
    expect(f3FlashColorForBeat(2)).toBe('red');
    expect(f3FlashColorForBeat(7)).toBe('gold');
  });

  it('flash envelope: full at beat, linear decay with a 25% floor, zero when spent', () => {
    const cfg = { flashIntensity: 0.5, flashDecayS: 1 };
    expect(f3FlashAmount(0, cfg)).toBe(0);
    // Fresh flash reads at full intensity.
    expect(f3FlashAmount(1, cfg)).toBeCloseTo(0.5);
    // Linear decay (t = remaining / decayS) with the 25% floor term.
    expect(f3FlashAmount(0.75, cfg)).toBeCloseTo(0.5 * (0.25 + 0.75 * 0.75));
    expect(f3FlashAmount(0.5, cfg)).toBeCloseTo(0.5 * (0.25 + 0.75 * 0.5));
    // The floor keeps the tail readable until the flash is spent entirely.
    expect(f3FlashAmount(0.01, cfg)).toBeCloseTo(0.5 * 0.25);
  });
});

describe('approachValue (pure ramp helper)', () => {
  it('steps toward the target without overshooting and is reversible', () => {
    expect(approachValue(0, 1, 0.4)).toBeCloseTo(0.4);
    expect(approachValue(0.9, 1, 0.4)).toBe(1);
    expect(approachValue(0.9, 1, 0.1)).toBe(1);
    expect(approachValue(0.5, 0, 0.2)).toBeCloseTo(0.3);
    expect(approachValue(0.5, 0.5, 0.2)).toBe(0.5);
  });
});
