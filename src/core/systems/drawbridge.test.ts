import { describe, expect, it } from 'vitest';
import {
  advanceDrawbridge,
  deckPitchAngle,
  isColliderActive,
  type DrawbridgeState,
} from './drawbridge';

/** Frame helper: advance from a state once. */
function step(state: DrawbridgeState, speed = 0.5, delta = 1) {
  return advanceDrawbridge(state, speed, delta);
}

describe('isColliderActive (RF-055 push-free rule)', () => {
  it('is active while fully raised (open)', () => {
    expect(isColliderActive({ phase: 'open', progress: 0 })).toBe(true);
  });

  it('is active only when fully deployed (closed)', () => {
    expect(isColliderActive({ phase: 'closed', progress: 1 })).toBe(true);
  });

  it('is RETIRED during the whole opening animation', () => {
    expect(isColliderActive({ phase: 'opening', progress: 0 })).toBe(false);
    expect(isColliderActive({ phase: 'opening', progress: 0.999 })).toBe(false);
  });
});

describe('advanceDrawbridge', () => {
  it('stays open without a trigger', () => {
    const result = step({ phase: 'open', progress: 0 });
    expect(result.state).toEqual({ phase: 'open', progress: 0 });
    expect(result.justClosed).toBe(false);
  });

  it('is terminal once closed (one-way latch)', () => {
    const result = step({ phase: 'closed', progress: 1 }, 0.5, 10);
    expect(result.state).toEqual({ phase: 'closed', progress: 1 });
    expect(result.justClosed).toBe(false);
  });

  it('progresses at deploySpeed per second', () => {
    const result = step({ phase: 'opening', progress: 0.25 }, 0.5, 1);
    expect(result.state).toEqual({ phase: 'opening', progress: 0.75 });
    expect(result.justClosed).toBe(false);
  });

  it('flips to closed and reports justClosed exactly once at progress 1', () => {
    const first = step({ phase: 'opening', progress: 0.9 }, 0.5, 0.2);
    expect(first.state).toEqual({ phase: 'closed', progress: 1 });
    expect(first.justClosed).toBe(true);
    // Subsequent frames keep it closed without re-reporting.
    const second = step(first.state, 0.5, 1);
    expect(second.justClosed).toBe(false);
  });

  it('clamps overshooting progress (large frame delta)', () => {
    const result = step({ phase: 'opening', progress: 0.5 }, 0.5, 100);
    expect(result.state.progress).toBe(1);
    expect(result.state.phase).toBe('closed');
  });

  it('never regresses or reverses phase (negative delta guard by clamp)', () => {
    const result = step({ phase: 'opening', progress: 0.5 }, 0.5, -3);
    expect(result.state.progress).toBe(0);
    expect(result.state.phase).toBe('opening');
  });
});

describe('deckPitchAngle', () => {
  const RAISED = Math.PI / 2;

  it('is the raised angle at progress 0', () => {
    expect(deckPitchAngle(0, RAISED)).toBe(RAISED);
  });

  it('is 0 (horizontal) when deployed', () => {
    expect(deckPitchAngle(1, RAISED)).toBe(0);
  });

  it('interpolates linearly while lowering', () => {
    expect(deckPitchAngle(0.5, RAISED)).toBeCloseTo(RAISED / 2, 12);
    expect(deckPitchAngle(0.25, RAISED)).toBeCloseTo(RAISED * 0.75, 12);
  });

  it('clamps out-of-range progress', () => {
    expect(deckPitchAngle(2, RAISED)).toBe(0);
    expect(deckPitchAngle(-1, RAISED)).toBe(RAISED);
  });
});
