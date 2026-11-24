import { describe, expect, it } from 'vitest';
import { MasterValveRuntime } from './masterValveRuntime';

describe('MasterValveRuntime (PUZ-02-C state machine)', () => {
  it('does not engage without the PUZ-02-B gate solved', () => {
    const rt = new MasterValveRuntime();
    // The gate check is the caller's guard (canEngage): with the gate
    // unsolved the component never calls startCycle.
    expect(rt.canEngage(false)).toBe(false);
  });

  it('engages once the gate is solved and runs the cycle', () => {
    const rt = new MasterValveRuntime();
    expect(rt.canEngage(true)).toBe(true);
    rt.startCycle(90);
    expect(rt.isRunning()).toBe(true);
    expect(rt.progress()).toBe(0);
    expect(rt.canEngage(true)).toBe(false); // already running
  });

  it('solves on an injection delivered during a running cycle', () => {
    const rt = new MasterValveRuntime();
    rt.startCycle(90);
    rt.tick(10);
    expect(rt.deliverInjection()).toBe(true);
    expect(rt.isSolved()).toBe(true);
    expect(rt.isRunning()).toBe(false);
    // Solved ignores further engagement and injections.
    expect(rt.canEngage(true)).toBe(false);
    expect(rt.deliverInjection()).toBe(false);
    rt.tick(1000);
    expect(rt.isExpired()).toBe(false);
  });

  it('rejects injections outside a running cycle', () => {
    const rt = new MasterValveRuntime();
    expect(rt.deliverInjection()).toBe(false);
  });

  it('expires after the full duration and reset returns to idle', () => {
    const rt = new MasterValveRuntime();
    rt.startCycle(90);
    rt.tick(89);
    expect(rt.isExpired()).toBe(false);
    rt.tick(1.5);
    expect(rt.isExpired()).toBe(true);
    expect(rt.isRunning()).toBe(false);
    expect(rt.progress()).toBe(1);
    // Expiry reset: retryable, no soft-lock (fresh idle state).
    rt.reset();
    expect(rt.isExpired()).toBe(false);
    expect(rt.canEngage(true)).toBe(true);
    rt.startCycle(90);
    expect(rt.isRunning()).toBe(true);
  });

  it('a death reset aborts a half-run cycle (never persists)', () => {
    const rt = new MasterValveRuntime();
    rt.startCycle(90);
    rt.tick(40);
    rt.reset();
    expect(rt.isRunning()).toBe(false);
    expect(rt.isExpired()).toBe(false);
    expect(rt.progress()).toBe(0);
  });

  it('restoreSolved remounts disarmed and ignores resets', () => {
    const rt = new MasterValveRuntime();
    rt.restoreSolved();
    expect(rt.isSolved()).toBe(true);
    expect(rt.canEngage(true)).toBe(false);
    rt.startCycle(90);
    expect(rt.isRunning()).toBe(false);
    rt.reset();
    expect(rt.isSolved()).toBe(true);
  });

  it('an unsolved valve ignores expiry reset after a solve', () => {
    const rt = new MasterValveRuntime();
    rt.startCycle(90);
    rt.deliverInjection();
    rt.reset();
    expect(rt.isSolved()).toBe(true);
    expect(rt.canEngage(true)).toBe(false);
  });
});
