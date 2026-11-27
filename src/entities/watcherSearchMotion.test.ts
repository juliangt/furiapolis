import { describe, expect, it } from 'vitest';
import { WATCHER_FSM_CONFIG } from '@/core/config';
import {
  approachYaw,
  searchSweepYaw,
  stepSearchYaw,
  yawDiff,
} from './watcherSearchMotion';

const TURN = WATCHER_FSM_CONFIG.turnRateRadS;
const AMP = WATCHER_FSM_CONFIG.searchYawAmplitudeRad;
const ARRIVE = WATCHER_FSM_CONFIG.searchArrivalRadiusM;

describe('yawDiff', () => {
  it('wraps into (-PI, PI] the short way around', () => {
    expect(yawDiff(0.1, 0)).toBeCloseTo(0.1, 12);
    // −π+0.1 → π+0.2 crosses the seam going up (0.1), not the long way.
    expect(yawDiff(Math.PI + 0.2, -Math.PI + 0.1)).toBeCloseTo(0.1, 12);
    // 3.1 → −3.1: shortest way is up through PI (+0.083), not −6.2.
    expect(yawDiff(-3.1, 3.1)).toBeCloseTo(2 * Math.PI - 6.2, 12);
  });
});

describe('approachYaw', () => {
  it('moves at most maxTurn per call (turn-rate clamp)', () => {
    const next = approachYaw(0, 2, 0.1);
    expect(next).toBeCloseTo(0.1, 12);
  });

  it('snaps exactly onto the target within maxTurn', () => {
    expect(approachYaw(0.05, 0.08, 0.1)).toBeCloseTo(0.08, 12);
  });

  it('takes the shortest direction across the ±PI seam', () => {
    // 3.1 → -3.1 is +0.116 going through PI, not -6.2 the long way.
    const next = approachYaw(3.1, -3.1, 0.2);
    expect(next).toBeGreaterThan(3.1);
  });

  it('never moves with a non-positive maxTurn', () => {
    expect(approachYaw(0.5, -0.5, 0)).toBe(0.5);
    expect(approachYaw(0.5, -0.5, -1)).toBe(0.5);
  });
});

describe('searchSweepYaw', () => {
  it('is baseYaw - amplitude at t=0 and rises linearly', () => {
    expect(searchSweepYaw(0, 1, AMP)).toBeCloseTo(1 - AMP, 12);
    expect(searchSweepYaw(0.5, 1, AMP)).toBeCloseTo(1, 12);
    expect(searchSweepYaw(1, 1, AMP)).toBeCloseTo(1 + AMP, 12);
  });

  it('is periodic with period 2 s', () => {
    expect(searchSweepYaw(2.3, 0.4, AMP)).toBeCloseTo(searchSweepYaw(0.3, 0.4, AMP), 12);
    expect(searchSweepYaw(4, 0.4, AMP)).toBeCloseTo(searchSweepYaw(0, 0.4, AMP), 12);
  });

  it('wraps negative state times (no NaN / discontinuity)', () => {
    expect(searchSweepYaw(-0.5, 0.4, AMP)).toBeCloseTo(searchSweepYaw(1.5, 0.4, AMP), 12);
  });

  it('stays within baseYaw ± amplitude', () => {
    for (let t = 0; t < 2; t += 0.05) {
      const yaw = searchSweepYaw(t, 0.4, AMP);
      expect(yaw).toBeGreaterThanOrEqual(0.4 - AMP - 1e-12);
      expect(yaw).toBeLessThanOrEqual(0.4 + AMP + 1e-12);
    }
  });
});

describe('stepSearchYaw (regression: issue #186 yaw snap)', () => {
  const DELTA = 1 / 60;

  it('while walking, yaw chases the walk direction — NOT the sweep wave', () => {
    // Old bug: even far from lastSeen the yaw was set to the raw triangle
    // wave, i.e. up to ±amplitude away from the walking direction in ONE
    // frame. The fix: yaw may only approach the walk direction.
    let yaw = 0.2;
    const walkYaw = 1.5;
    for (let i = 0; i < 30; i++) {
      const next = stepSearchYaw(yaw, 3, walkYaw, i * DELTA, DELTA);
      expect(Math.abs(yawDiff(next, yaw))).toBeLessThanOrEqual(TURN * DELTA + 1e-12);
      yaw = next;
    }
    expect(yaw).toBeCloseTo(walkYaw, 6);
    // And it never equals a sweep target (± amplitude) in a single step.
    expect(Math.abs(yawDiff(yaw, walkYaw))).toBeLessThan(AMP);
  });

  it('once arrived, yaw chases the sweep target with the same rate clamp', () => {
    let yaw = 0;
    const baseYaw = 0;
    for (let i = 0; i < 120; i++) {
      const next = stepSearchYaw(yaw, ARRIVE - 0.01, baseYaw, i * DELTA, DELTA);
      expect(Math.abs(yawDiff(next, yaw))).toBeLessThanOrEqual(TURN * DELTA + 1e-12);
      yaw = next;
    }
    // Settled onto the sweep.
    expect(Math.abs(yawDiff(yaw, searchSweepYaw(119 * DELTA, baseYaw, AMP)))).toBeLessThan(1e-6);
  });

  it('is CONTINUOUS across the arrival boundary (no snap frame)', () => {
    // Walk in from far away while the state clock runs; the frame that
    // crosses dist from > arrival to <= arrival must not jump more than
    // one frame's turn budget.
    let yaw = 0;
    const walkYaw = -0.4;
    let dist = 1.2;
    for (let i = 0; i < 200 && dist > 0; i++) {
      const next = stepSearchYaw(yaw, dist, walkYaw, i * DELTA, DELTA);
      const jump = Math.abs(yawDiff(next, yaw));
      expect(jump).toBeLessThanOrEqual(TURN * DELTA + 1e-12);
      yaw = next;
      dist -= DELTA * 0.6; // approach lastSeen slowly (~0.01 m per frame)
    }
    expect(dist).toBeLessThanOrEqual(ARRIVE); // boundary actually crossed
  });

  it('never returns NaN for degenerate inputs', () => {
    expect(Number.isNaN(stepSearchYaw(0, 0, 0, 0, 0))).toBe(false);
  });
});
