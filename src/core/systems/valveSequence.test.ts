import { describe, expect, it } from 'vitest';
import {
  engageValveSequence,
  idleValveSequence,
  operateValveStation,
  tickValveSequence,
  type ValveSequenceConfig,
} from './valveSequence';

/** Shared fixture: the shipped PUZ-04-B numbers (3 stations, generous). */
const CONFIG: ValveSequenceConfig = {
  stations: ['rx.n4.valvula.1', 'rx.n4.valvula.2', 'rx.n4.valvula.3'],
  stepWindowS: 30,
  keepStepsOnFailure: 1,
};

describe('valveSequence — PUZ-04-B pure rule', () => {
  it('starts idle and grants a full window on engage', () => {
    const idle = idleValveSequence(CONFIG);
    expect(idle).toEqual({ nextIndex: 0, windowS: 0, running: false, stationCount: 3 });
    const engaged = engageValveSequence(idle, CONFIG);
    expect(engaged.running).toBe(true);
    expect(engaged.nextIndex).toBe(0);
    expect(engaged.windowS).toBeCloseTo(30, 6);
  });

  it('advances step by step with a fresh window each and solves on the last', () => {
    let state = engageValveSequence(idleValveSequence(CONFIG), CONFIG);
    for (const [i, station] of CONFIG.stations.entries()) {
      const result = operateValveStation(state, CONFIG, station);
      const last = i === CONFIG.stations.length - 1;
      expect(result.event).toBe(last ? 'solve' : 'step');
      state = result.state;
      if (!last) {
        expect(state.running).toBe(true);
        expect(state.windowS).toBeCloseTo(30, 6);
      }
    }
    expect(state.running).toBe(false);
    expect(state.nextIndex).toBe(3);
    // Re-engaging a complete sequence is a no-op (never re-arms a solve).
    expect(engageValveSequence(state, CONFIG).running).toBe(false);
  });

  it('a WRONG operation is a kind failure that keeps the configured head of steps', () => {
    let state = engageValveSequence(idleValveSequence(CONFIG), CONFIG);
    state = operateValveStation(state, CONFIG, CONFIG.stations[0]).state; // 1 done
    state = operateValveStation(state, CONFIG, CONFIG.stations[0]).state; // WRONG (repeat)
    state = engageValveSequence(state, CONFIG); // re-engage from the kept step
    const result = operateValveStation(state, CONFIG, CONFIG.stations[2]); // another wrong
    expect(result.event).toBe('fail');
    // Partial reset: the first completed step SURVIVES (keepStepsOnFailure: 1).
    expect(result.state.nextIndex).toBe(1);
    expect(result.state.running).toBe(false);
    expect(result.state.windowS).toBe(0);
    // The run resumes from the kept step and completes.
    state = engageValveSequence(result.state, CONFIG);
    state = operateValveStation(state, CONFIG, CONFIG.stations[1]).state;
    const solved = operateValveStation(state, CONFIG, CONFIG.stations[2]);
    expect(solved.event).toBe('solve');
  });

  it('a LATE operation (window expiry) is the same kind failure', () => {
    let state = engageValveSequence(idleValveSequence(CONFIG), CONFIG);
    let event: string | null = null;
    for (let i = 0; i < 10 && event === null; i += 1) {
      const result = tickValveSequence(state, CONFIG, 5);
      state = result.state;
      event = result.event;
    }
    expect(event).toBe('fail');
    expect(state.running).toBe(false);
    expect(state.nextIndex).toBe(0);
  });

  it('expiry mid-sequence keeps the partial head too', () => {
    let state = engageValveSequence(idleValveSequence(CONFIG), CONFIG);
    state = operateValveStation(state, CONFIG, CONFIG.stations[0]).state;
    state = engageValveSequence(state, CONFIG);
    state = operateValveStation(state, CONFIG, CONFIG.stations[1]).state; // 2 done
    state = engageValveSequence(state, CONFIG);
    // Drain the whole window in one big tick (pause-edge safe granularity).
    const result = tickValveSequence(state, CONFIG, 30);
    expect(result.event).toBe('fail');
    expect(result.state.nextIndex).toBe(1); // keepStepsOnFailure: 1
  });

  it('never rolls a solve back (keepStepsOnFailure clamps below completion)', () => {
    const config: ValveSequenceConfig = { ...CONFIG, keepStepsOnFailure: 99 };
    let state = engageValveSequence(idleValveSequence(config), config);
    for (const station of config.stations) state = operateValveStation(state, config, station).state;
    expect(state.nextIndex).toBe(3);
    // Failure paths cannot run once solved (not running), but the clamp is
    // still exercised by a late-stage failure: keep = stations.length - 1 max.
    let mid = engageValveSequence(idleValveSequence(config), config);
    mid = operateValveStation(mid, config, config.stations[0]).state;
    mid = operateValveStation(mid, config, config.stations[1]).state;
    const failed = operateValveStation(mid, config, 'rx.n4.valvula.1'); // WRONG (repeat)
    expect(failed.event).toBe('fail');
    expect(failed.state.nextIndex).toBe(2); // clamp to length - 1
  });

  it('keeps the window generous and the partial reset configurable', () => {
    // "The player should smile, not rage": ≥ 20 s per step, and the shipped
    // config keeps the first step on failure.
    expect(CONFIG.stepWindowS).toBeGreaterThanOrEqual(20);
    expect(CONFIG.keepStepsOnFailure).toBeGreaterThanOrEqual(1);
    const zero: ValveSequenceConfig = { ...CONFIG, keepStepsOnFailure: 0 };
    const state = engageValveSequence(idleValveSequence(zero), zero);
    const failed = operateValveStation(state, zero, 'rx.n4.valvula.2');
    expect(failed.event).toBe('fail');
    expect(failed.state.nextIndex).toBe(0); // full restart when 0 kept
  });
});
