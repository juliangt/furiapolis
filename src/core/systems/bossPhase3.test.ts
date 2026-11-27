import { describe, expect, it } from 'vitest';
import {
  PHASE3_STEPS,
  creditPhase3Absorb,
  creditPhase3Invert,
  initialPhase3Sequence,
  phase3UpwardImpulseMps2,
  isPhase3AbsorbWindowOpen,
  isPhase3BacklashActive,
  isPhase3PulseActive,
  resetPhase3BeatTimers,
  resolvePhase3Projection,
  startPhase3Backlash,
  startPhase3Beat,
  tickPhase3BeatTimers,
  type Phase3SequenceState,
} from './bossPhase3';

const HEART_EMITTER = 'boss.heart-chaos';
const HEART_RECEPTOR = 'boss.heart-receptor';

/** Absorb → invert-at-station shortcut to reach the projection step. */
function absorbedAndInverted(): Phase3SequenceState {
  const absorbed = creditPhase3Absorb(initialPhase3Sequence(), {
    sourceId: HEART_EMITTER,
    expectedSourceId: HEART_EMITTER,
  });
  return creditPhase3Invert(absorbed, {
    atStation: true,
    sourceId: HEART_EMITTER,
    phase: -1,
    expectedSourceId: HEART_EMITTER,
  });
}

describe('PHASE3_STEPS', () => {
  it('orders the taught sequence absorb → invert → project', () => {
    expect(PHASE3_STEPS).toEqual(['absorb', 'invert', 'project']);
  });
});

describe('beat windows', () => {
  it('startBeat opens the pulse and the absorb window', () => {
    const timers = resetPhase3BeatTimers();
    startPhase3Beat(timers, { pulseDurationS: 3, absorbWindowS: 2 });
    expect(isPhase3PulseActive(timers)).toBe(true);
    expect(isPhase3AbsorbWindowOpen(timers)).toBe(true);
    expect(isPhase3BacklashActive(timers)).toBe(false);
  });

  it('the pulse outlasts the absorb window (3 s vs 2 s)', () => {
    const timers = resetPhase3BeatTimers();
    startPhase3Beat(timers, { pulseDurationS: 3, absorbWindowS: 2 });
    tickPhase3BeatTimers(timers, 2.5);
    expect(isPhase3AbsorbWindowOpen(timers)).toBe(false);
    expect(isPhase3PulseActive(timers)).toBe(true);
    tickPhase3BeatTimers(timers, 0.5);
    expect(isPhase3PulseActive(timers)).toBe(false);
  });

  it('tick never drives timers negative', () => {
    const timers = resetPhase3BeatTimers();
    startPhase3Beat(timers, { pulseDurationS: 3, absorbWindowS: 2 });
    tickPhase3BeatTimers(timers, 10);
    expect(timers).toEqual({ pulseLeftS: 0, absorbLeftS: 0, backlashLeftS: 0 });
  });

  it('backlash gravity is independent of the beat windows', () => {
    const timers = resetPhase3BeatTimers();
    startPhase3Backlash(timers, 2);
    expect(isPhase3BacklashActive(timers)).toBe(true);
    expect(isPhase3PulseActive(timers)).toBe(false);
    expect(isPhase3AbsorbWindowOpen(timers)).toBe(false);
    tickPhase3BeatTimers(timers, 2);
    expect(isPhase3BacklashActive(timers)).toBe(false);
  });
});

describe('creditPhase3Absorb', () => {
  it('advances step 0 on the chaotic Heart sample', () => {
    const next = creditPhase3Absorb(initialPhase3Sequence(), {
      sourceId: HEART_EMITTER,
      expectedSourceId: HEART_EMITTER,
    });
    expect(next.stepIndex).toBe(1);
  });

  it('ignores foreign emitters', () => {
    const state = initialPhase3Sequence();
    const next = creditPhase3Absorb(state, {
      sourceId: 'boss.pendulum-0',
      expectedSourceId: HEART_EMITTER,
    });
    expect(next).toBe(state);
    expect(next.stepIndex).toBe(0);
  });

  it('ignores out-of-order credits (already past absorb)', () => {
    const state = absorbedAndInverted();
    const next = creditPhase3Absorb(state, {
      sourceId: HEART_EMITTER,
      expectedSourceId: HEART_EMITTER,
    });
    expect(next).toBe(state);
  });
});

describe('creditPhase3Invert', () => {
  it('advances step 1 only when the chaotic sample is inverted AT the station', () => {
    const absorbed = creditPhase3Absorb(initialPhase3Sequence(), {
      sourceId: HEART_EMITTER,
      expectedSourceId: HEART_EMITTER,
    });
    const next = creditPhase3Invert(absorbed, {
      atStation: true,
      sourceId: HEART_EMITTER,
      phase: -1,
      expectedSourceId: HEART_EMITTER,
    });
    expect(next.stepIndex).toBe(2);
  });

  it('does not credit an inversion away from the station', () => {
    const absorbed = creditPhase3Absorb(initialPhase3Sequence(), {
      sourceId: HEART_EMITTER,
      expectedSourceId: HEART_EMITTER,
    });
    const next = creditPhase3Invert(absorbed, {
      atStation: false,
      sourceId: HEART_EMITTER,
      phase: -1,
      expectedSourceId: HEART_EMITTER,
    });
    expect(next).toBe(absorbed);
  });

  it('does not credit a foreign sample or the wrong phase', () => {
    const absorbed = creditPhase3Absorb(initialPhase3Sequence(), {
      sourceId: HEART_EMITTER,
      expectedSourceId: HEART_EMITTER,
    });
    expect(
      creditPhase3Invert(absorbed, {
        atStation: true,
        sourceId: 'boss.coil-0',
        phase: -1,
        expectedSourceId: HEART_EMITTER,
      }),
    ).toBe(absorbed);
    expect(
      creditPhase3Invert(absorbed, {
        atStation: true,
        sourceId: HEART_EMITTER,
        phase: 1,
        expectedSourceId: HEART_EMITTER,
      }),
    ).toBe(absorbed);
  });
});

describe('resolvePhase3Projection', () => {
  it('VICTORY when the full order was credited and the sample is inverted', () => {
    const state = absorbedAndInverted();
    const result = resolvePhase3Projection(state, {
      sourceId: HEART_EMITTER,
      phase: -1,
      receptorId: HEART_RECEPTOR,
      expectedReceptorId: HEART_RECEPTOR,
      expectedSourceId: HEART_EMITTER,
    });
    expect(result.outcome).toBe('victory');
    expect(result.state.complete).toBe(true);
  });

  it('BACKLASH when injecting WITHOUT the invert step (RF-073 castigo)', () => {
    const state = creditPhase3Absorb(initialPhase3Sequence(), {
      sourceId: HEART_EMITTER,
      expectedSourceId: HEART_EMITTER,
    });
    const result = resolvePhase3Projection(state, {
      sourceId: HEART_EMITTER,
      phase: -1, // inverted away from the station — order not credited
      receptorId: HEART_RECEPTOR,
      expectedReceptorId: HEART_RECEPTOR,
      expectedSourceId: HEART_EMITTER,
    });
    expect(result.outcome).toBe('backlash');
    expect(result.state.stepIndex).toBe(0);
    expect(result.state.complete).toBe(false);
  });

  it('BACKLASH when injecting the uninverted (phase 1) chaotic sample', () => {
    const state = absorbedAndInverted();
    const result = resolvePhase3Projection(state, {
      sourceId: HEART_EMITTER,
      phase: 1,
      receptorId: HEART_RECEPTOR,
      expectedReceptorId: HEART_RECEPTOR,
      expectedSourceId: HEART_EMITTER,
    });
    expect(result.outcome).toBe('backlash');
    expect(result.state.stepIndex).toBe(0);
  });

  it('IGNORES foreign receptors and samples (no punishment)', () => {
    const state = initialPhase3Sequence();
    expect(
      resolvePhase3Projection(state, {
        sourceId: HEART_EMITTER,
        phase: -1,
        receptorId: 'some.regulator',
        expectedReceptorId: HEART_RECEPTOR,
        expectedSourceId: HEART_EMITTER,
      }).outcome,
    ).toBe('ignored');
    expect(
      resolvePhase3Projection(state, {
        sourceId: 'boss.coil-0',
        phase: 1,
        receptorId: HEART_RECEPTOR,
        expectedReceptorId: HEART_RECEPTOR,
        expectedSourceId: HEART_EMITTER,
      }).outcome,
    ).toBe('ignored');
    expect(state.stepIndex).toBe(0);
  });

  it('never re-fires victory after completion (latched)', () => {
    const state = absorbedAndInverted();
    const done = resolvePhase3Projection(state, {
      sourceId: HEART_EMITTER,
      phase: -1,
      receptorId: HEART_RECEPTOR,
      expectedReceptorId: HEART_RECEPTOR,
      expectedSourceId: HEART_EMITTER,
    });
    expect(done.outcome).toBe('victory');
    expect(
      resolvePhase3Projection(done.state, {
        sourceId: HEART_EMITTER,
        phase: -1,
        receptorId: HEART_RECEPTOR,
        expectedReceptorId: HEART_RECEPTOR,
        expectedSourceId: HEART_EMITTER,
      }).outcome,
    ).toBe('ignored');
  });
});

describe('phase3UpwardImpulseMps2 (issue #132 — SPEC 08 §6 rule 6)', () => {
  const G = 20;
  const cfg = { impulseScale: 0.5, ceilingYM: 10 };

  it('publishes impulseScale × gravity while the pulse is active', () => {
    expect(phase3UpwardImpulseMps2(true, 0.1, G, cfg)).toBe(10);
  });

  it('is zero when the pulse is off', () => {
    expect(phase3UpwardImpulseMps2(false, 0.1, G, cfg)).toBe(0);
  });

  it('shuts off above the soft ceiling (bounded float)', () => {
    expect(phase3UpwardImpulseMps2(true, 10, G, cfg)).toBe(10);
    expect(phase3UpwardImpulseMps2(true, 10.01, G, cfg)).toBe(0);
  });

  it('scales linearly with the configured impulse scale', () => {
    expect(phase3UpwardImpulseMps2(true, 1, G, { impulseScale: 0, ceilingYM: 10 })).toBe(0);
    expect(phase3UpwardImpulseMps2(true, 1, G, { impulseScale: 1, ceilingYM: 10 })).toBe(G);
  });
});
