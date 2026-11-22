import { describe, expect, it } from 'vitest';
import { JUMP_CONFIG, MOVEMENT_CONFIG } from '../core/config';
import {
  angleDelta,
  computeDesiredVelocity,
  consumeJumpIfReady,
  integrateHorizontal,
  jumpVelocity,
  resetJumpTimers,
  stepYawToward,
  updateJumpTimers,
  type HorizontalTuning,
} from './playerMovement';

const TUNING: HorizontalTuning = {
  speedMultiplier: 1,
  walkSpeed: MOVEMENT_CONFIG.walkSpeed,
  runSpeed: MOVEMENT_CONFIG.runSpeed,
  acceleration: MOVEMENT_CONFIG.acceleration,
  braking: MOVEMENT_CONFIG.braking,
};

describe('computeDesiredVelocity', () => {
  it('returns zero for no input', () => {
    const v = computeDesiredVelocity(0, 0, false, TUNING);
    expect(v.x).toBe(0);
    expect(v.z).toBe(0);
  });

  it('reaches walk speed at full input', () => {
    const v = computeDesiredVelocity(0, -1, false, TUNING);
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(MOVEMENT_CONFIG.walkSpeed, 5);
  });

  it('reaches run speed when running', () => {
    const v = computeDesiredVelocity(1, 0, true, TUNING);
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(MOVEMENT_CONFIG.runSpeed, 5);
  });

  it('scales with analog magnitude (half stick → half speed)', () => {
    const full = computeDesiredVelocity(0, -1, false, TUNING);
    const half = computeDesiredVelocity(0, -0.5, false, TUNING);
    expect(Math.hypot(half.x, half.z)).toBeCloseTo(Math.hypot(full.x, full.z) / 2, 5);
  });

  it('clamps inputs above magnitude 1', () => {
    const v = computeDesiredVelocity(1, -1, false, TUNING);
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(MOVEMENT_CONFIG.walkSpeed, 5);
  });

  it('applies the channeling multiplier', () => {
    const v = computeDesiredVelocity(0, -1, false, {
      ...TUNING,
      speedMultiplier: MOVEMENT_CONFIG.channelingSpeedMultiplier,
    });
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(MOVEMENT_CONFIG.walkSpeed * 0.4, 5);
  });
});

describe('integrateHorizontal', () => {
  it('accelerates toward the target without overshooting', () => {
    const dt = 0.1; // 12 m/s² * 0.1 s = 1.2 m/s per step
    const v = integrateHorizontal({ x: 0, z: 0 }, { x: 0, z: -3.2 }, dt, TUNING);
    expect(v.z).toBeCloseTo(-1.2, 5);
    expect(v.x).toBe(0);

    const near = integrateHorizontal({ x: 0, z: -3.0 }, { x: 0, z: -3.2 }, dt, TUNING);
    expect(near.z).toBeCloseTo(-3.2, 5); // clamps to the target
  });

  it('brakes when the target is zero', () => {
    const dt = 0.1; // 18 m/s² * 0.1 s = 1.8 m/s per step
    const v = integrateHorizontal({ x: 3.2, z: 0 }, { x: 0, z: 0 }, dt, TUNING);
    expect(v.x).toBeCloseTo(1.4, 5);
  });

  it('brakes on reversal instead of instantly flipping', () => {
    const dt = 0.1;
    const v = integrateHorizontal({ x: 3.2, z: 0 }, { x: -3.2, z: 0 }, dt, TUNING);
    expect(v.x).toBeCloseTo(1.4, 5); // braking, not accelerating
  });

  it('keeps velocity when already at the target', () => {
    const v = integrateHorizontal({ x: 0, z: -3.2 }, { x: 0, z: -3.2 }, 0.016, TUNING);
    expect(v.z).toBeCloseTo(-3.2, 5);
  });
});

describe('jumpVelocity', () => {
  it('matches v = sqrt(2·g·h)', () => {
    expect(jumpVelocity(JUMP_CONFIG.gravity, JUMP_CONFIG.jumpHeight)).toBeCloseTo(
      Math.sqrt(2 * 20 * 1.2),
      6,
    );
  });
});

describe('coyote time and jump buffer', () => {
  it('allows an immediate grounded jump', () => {
    const timers = resetJumpTimers();
    updateJumpTimers(timers, { grounded: true, jumpPressed: true, dt: 1 / 60 });
    expect(consumeJumpIfReady(timers, JUMP_CONFIG.coyoteTime, JUMP_CONFIG.jumpBuffer)).toBe(true);
  });

  it('honors coyote time shortly after leaving the ground', () => {
    const timers = resetJumpTimers();
    // Left the ground 3 frames ago (grounded flag gone from controller).
    updateJumpTimers(timers, { grounded: false, jumpPressed: false, dt: 0.03 });
    updateJumpTimers(timers, { grounded: false, jumpPressed: false, dt: 0.03 });
    updateJumpTimers(timers, { grounded: false, jumpPressed: true, dt: 0.03 });
    expect(timers.sinceGrounded).toBeCloseTo(0.09, 5); // three airborne 0.03 s ticks
    expect(consumeJumpIfReady(timers, JUMP_CONFIG.coyoteTime, JUMP_CONFIG.jumpBuffer)).toBe(true);
  });

  it('refuses the jump after the coyote window expires', () => {
    const timers = resetJumpTimers();
    for (let i = 0; i < 8; i++) {
      updateJumpTimers(timers, { grounded: false, jumpPressed: i === 7, dt: 0.02 });
    }
    expect(timers.sinceGrounded).toBeGreaterThan(JUMP_CONFIG.coyoteTime);
    expect(consumeJumpIfReady(timers, JUMP_CONFIG.coyoteTime, JUMP_CONFIG.jumpBuffer)).toBe(false);
  });

  it('buffers a press slightly before landing', () => {
    const timers = resetJumpTimers();
    // Press while airborne, then land within the buffer window.
    updateJumpTimers(timers, { grounded: false, jumpPressed: true, dt: 0.016 });
    updateJumpTimers(timers, { grounded: false, jumpPressed: false, dt: 0.05 });
    updateJumpTimers(timers, { grounded: true, jumpPressed: false, dt: 0.05 });
    expect(consumeJumpIfReady(timers, JUMP_CONFIG.coyoteTime, JUMP_CONFIG.jumpBuffer)).toBe(true);
  });

  it('refuses a stale press beyond the buffer window', () => {
    const timers = resetJumpTimers();
    updateJumpTimers(timers, { grounded: false, jumpPressed: true, dt: 0.016 });
    for (let i = 0; i < 12; i++) {
      updateJumpTimers(timers, { grounded: false, jumpPressed: false, dt: 0.016 });
    }
    updateJumpTimers(timers, { grounded: true, jumpPressed: false, dt: 0.016 });
    expect(consumeJumpIfReady(timers, JUMP_CONFIG.coyoteTime, JUMP_CONFIG.jumpBuffer)).toBe(false);
  });

  it('consumes the press so a single press cannot double-jump', () => {
    const timers = resetJumpTimers();
    updateJumpTimers(timers, { grounded: true, jumpPressed: true, dt: 1 / 60 });
    expect(consumeJumpIfReady(timers, JUMP_CONFIG.coyoteTime, JUMP_CONFIG.jumpBuffer)).toBe(true);
    // Still "grounded" flag would normally reset; simulate airborne coyote consume.
    updateJumpTimers(timers, { grounded: false, jumpPressed: false, dt: 1 / 60 });
    expect(consumeJumpIfReady(timers, JUMP_CONFIG.coyoteTime, JUMP_CONFIG.jumpBuffer)).toBe(false);
  });
});

describe('yaw stepping', () => {
  it('computes the shortest arc across the ±PI wrap', () => {
    // -3.0 rad ≡ 3.283 rad, so going 3.0 → -3.0 is a +0.283 step, not -6.
    expect(angleDelta(3.0, -3.0)).toBeCloseTo(0.28318530718, 6);
    expect(angleDelta(-3.0, 3.0)).toBeCloseTo(-0.28318530718, 6);
    expect(angleDelta(0, Math.PI)).toBeCloseTo(Math.PI, 6);
    expect(angleDelta(0.2, -0.2)).toBeCloseTo(-0.4, 6);
  });

  it('steps toward the target at most maxDelta per call', () => {
    const stepped = stepYawToward(0, 1.0, 0.12);
    expect(stepped).toBeCloseTo(0.12, 6);
    expect(stepYawToward(0.9, 1.0, 0.5)).toBe(1.0); // snaps when within range
  });

  it('steps in the correct direction across the wrap', () => {
    const stepped = stepYawToward(3.0, -3.0, 0.1);
    expect(stepped).toBeCloseTo(3.1, 6); // short way across PI, not the long way around
  });
});
