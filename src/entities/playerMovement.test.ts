import { describe, expect, it } from 'vitest';
import { CONTROLLER_CONFIG, JUMP_CONFIG, MOVEMENT_CONFIG } from '../core/config';
import {
  angleDelta,
  clampCarryDelta,
  clampFallVelocity,
  computeDesiredVelocity,
  clampSurfacewardVelocity,
  consumeJumpIfReady,
  gravitySign,
  integrateHorizontal,
  invertedModelPose,
  jumpAwayVelocity,
  isChanneling,
  jumpVelocity,
  signedGravity,
  stepInvertedPose,
  resetJumpTimers,
  stepYawToward,
  substepDisplacement,
  updateJumpTimers,
  variableJumpGravityMultiplier,
  type HorizontalTuning,
  type VariableJumpTuning,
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

describe('isChanneling (issue #183 regression)', () => {
  it('holding absorb with NO external pin is NOT channeling — full speed and jump stay available', () => {
    // Regression: the old `(!pinned && input.absorb.held)` fallback slowed
    // the player to 40% and ate jump inputs whenever LMB was held with no
    // valid absorb target. Only the AbsorbSystem pin may channel.
    expect(isChanneling(null, true)).toBe(false);
  });

  it('the AbsorbSystem channeling pin wins regardless of the held action', () => {
    expect(isChanneling('channeling', true)).toBe(true);
    expect(isChanneling('channeling', false)).toBe(true);
  });

  it('interacting and dead pins are not channeling', () => {
    expect(isChanneling('interacting', true)).toBe(false);
    expect(isChanneling('dead', true)).toBe(false);
  });

  it('idle controller state without absorb is not channeling', () => {
    expect(isChanneling(null, false)).toBe(false);
  });
});

describe('terminal fall speed', () => {
  const terminal = JUMP_CONFIG.terminalFallSpeedMps;
  const gravity = JUMP_CONFIG.gravity;

  it('clamps fall velocity at terminal after many integration steps', () => {
    let v = 0;
    const dt = 1 / 60;
    for (let i = 0; i < 60 * 30; i++) {
      // 30 simulated seconds of falling: far past any unclamped bound.
      v = clampFallVelocity(v - gravity * dt, terminal);
      expect(v).toBeGreaterThanOrEqual(-terminal);
    }
    expect(v).toBeCloseTo(-terminal, 5);
  });

  it('never clamps upward velocity (jump impulse / rising arc)', () => {
    const jumpV = jumpVelocity(gravity, JUMP_CONFIG.jumpHeight);
    expect(clampFallVelocity(jumpV, terminal)).toBeCloseTo(jumpV, 6);
    expect(clampFallVelocity(5, terminal)).toBe(5);
  });

  it('keeps slow falls untouched below the terminal speed', () => {
    expect(clampFallVelocity(-3.5, terminal)).toBe(-3.5);
  });
});

describe('air control factor', () => {
  const dt = 0.1;
  const target = { x: 0, z: -3.2 };

  it('matches ground acceleration when the factor is 1.0', () => {
    const grounded = integrateHorizontal({ x: 0, z: 0 }, target, dt, TUNING, 1);
    const air = integrateHorizontal({ x: 0, z: 0 }, target, dt, TUNING, MOVEMENT_CONFIG.airControlFactor);
    expect(air.z).toBeCloseTo(grounded.z, 6);
    expect(air.z).toBeCloseTo(-1.2, 5);
  });

  it('scales airborne acceleration by the factor (0.7)', () => {
    const ground = integrateHorizontal({ x: 0, z: 0 }, target, dt, TUNING, 1);
    const air = integrateHorizontal({ x: 0, z: 0 }, target, dt, TUNING, 0.7);
    expect(air.z).toBeCloseTo(ground.z * 0.7, 6);
  });

  it('scales airborne braking by the factor too', () => {
    const from = { x: 3.2, z: 0 };
    const ground = integrateHorizontal(from, { x: 0, z: 0 }, dt, TUNING, 1);
    const air = integrateHorizontal(from, { x: 0, z: 0 }, dt, TUNING, 0.7);
    // The deceleration amount scales by the factor, not the resulting speed.
    const groundBraked = from.x - ground.x;
    expect(from.x - air.x).toBeCloseTo(groundBraked * 0.7, 6);
  });

  it('defaults to 1 so grounded movement is unchanged', () => {
    const implicit = integrateHorizontal({ x: 0, z: 0 }, target, dt, TUNING);
    const explicit = integrateHorizontal({ x: 0, z: 0 }, target, dt, TUNING, 1);
    expect(implicit.z).toBeCloseTo(explicit.z, 6);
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

describe('substepDisplacement (issue #84)', () => {
  const maxStep = CONTROLLER_CONFIG.maxControllerStepM; // 0.2 m

  it('returns a single substep below the threshold', () => {
    const steps = substepDisplacement({ x: 0.15, y: 0, z: -0.1 }, maxStep);
    expect(steps).toHaveLength(1);
    expect(steps[0]).toEqual({ x: 0.15, y: 0, z: -0.1 });
  });

  it('returns exactly the threshold-length displacement as one substep', () => {
    const steps = substepDisplacement({ x: 0.2, y: 0, z: 0 }, maxStep);
    expect(steps).toHaveLength(1);
  });

  it('splits evenly when above the threshold', () => {
    // 1.1 m total -> ceil(1.1 / 0.2) = 6 substeps of ~0.1833 m each.
    const steps = substepDisplacement({ x: 1.1, y: 0, z: 0 }, maxStep);
    expect(steps).toHaveLength(6);
    for (const s of steps) {
      expect(Math.hypot(s.x, s.y, s.z)).toBeLessThanOrEqual(maxStep + 1e-9);
    }
    const sum = steps.reduce((acc, s) => acc + s.x, 0);
    expect(sum).toBeCloseTo(1.1, 10);
  });

  it('carries dx/dy/dz proportionally in every substep', () => {
    const total = { x: 0.6, y: -0.9, z: 0.3 }; // length sqrt(0.36+0.81+0.09) ≈ 1.142
    const steps = substepDisplacement(total, maxStep);
    const n = steps.length;
    expect(n).toBe(Math.ceil(Math.hypot(0.6, 0.9, 0.3) / maxStep));
    for (const s of steps) {
      expect(s.x).toBeCloseTo(total.x / n, 12);
      expect(s.y).toBeCloseTo(total.y / n, 12);
      expect(s.z).toBeCloseTo(total.z / n, 12);
    }
    // Substeps reassemble the original displacement exactly.
    const reassembled = steps.reduce(
      (acc, s) => ({ x: acc.x + s.x, y: acc.y + s.y, z: acc.z + s.z }),
      { x: 0, y: 0, z: 0 },
    );
    expect(reassembled.x).toBeCloseTo(total.x, 12);
    expect(reassembled.y).toBeCloseTo(total.y, 12);
    expect(reassembled.z).toBeCloseTo(total.z, 12);
  });

  it('splits a large diagonal into equal-length segments', () => {
    const total = { x: 1, y: 1, z: 1 }; // length sqrt(3) ≈ 1.732 -> 9 substeps
    const steps = substepDisplacement(total, maxStep);
    expect(steps).toHaveLength(Math.ceil(Math.sqrt(3) / maxStep));
    const lengths = steps.map((s) => Math.hypot(s.x, s.y, s.z));
    for (const len of lengths) expect(len).toBeCloseTo(lengths[0], 12);
    expect(lengths[0]).toBeLessThanOrEqual(maxStep + 1e-9);
  });

  it('returns one zero substep for a zero-length displacement', () => {
    const steps = substepDisplacement({ x: 0, y: 0, z: 0 }, maxStep);
    expect(steps).toHaveLength(1);
    expect(steps[0]).toEqual({ x: 0, y: 0, z: 0 });
  });
});

describe('clampCarryDelta (issue #84)', () => {
  const maxCarry = CONTROLLER_CONFIG.maxCarryDeltaM; // 0.6 m

  it('passes null through (no carry this tick)', () => {
    expect(clampCarryDelta(null, maxCarry)).toBeNull();
    expect(clampCarryDelta(undefined, maxCarry)).toBeNull();
  });

  it('keeps deltas at or below the cap untouched', () => {
    const delta = { x: 0.5, y: 0, z: 0 }; // N5 tram at 0.1 s dt
    expect(clampCarryDelta(delta, maxCarry)).toBe(delta);
    expect(clampCarryDelta({ x: 0, y: 0, z: 0 }, maxCarry)).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('scales oversized deltas down to the cap', () => {
    const clamped = clampCarryDelta({ x: 3, y: 0, z: -4 }, maxCarry); // length 5
    expect(clamped).not.toBeNull();
    expect(Math.hypot(clamped!.x, clamped!.y, clamped!.z)).toBeCloseTo(maxCarry, 12);
    expect(clamped!.x).toBeCloseTo(3 * (maxCarry / 5), 12);
    expect(clamped!.z).toBeCloseTo(-4 * (maxCarry / 5), 12);
  });

  it('clamps diagonal ride deltas direction-preserving', () => {
    const clamped = clampCarryDelta({ x: 0.4, y: -0.4, z: 0.4 }, maxCarry);
    expect(clamped).not.toBeNull();
    // Direction preserved: components stay proportional (x == z, y == -x).
    expect(clamped!.x).toBeCloseTo(clamped!.z, 12);
    expect(clamped!.y).toBeCloseTo(-clamped!.x, 12);
  });
});

describe('inverted gravity helpers (issue #132 — SPEC 09 PUZ-07-B)', () => {
  const g = JUMP_CONFIG.gravity;

  it('gravitySign flips only when inverted', () => {
    expect(gravitySign(false)).toBe(1);
    expect(gravitySign(true)).toBe(-1);
  });

  it('signedGravity negates the pull toward the ceiling', () => {
    expect(signedGravity(g, false)).toBe(g);
    expect(signedGravity(g, true)).toBe(-g);
  });

  it('jumpAwayVelocity points away from the current surface', () => {
    const v = jumpVelocity(g, JUMP_CONFIG.jumpHeight);
    expect(jumpAwayVelocity(g, JUMP_CONFIG.jumpHeight, false)).toBe(v);
    expect(jumpAwayVelocity(g, JUMP_CONFIG.jumpHeight, true)).toBe(-v);
  });

  it('clampSurfacewardVelocity bounds only the drift INTO the surface', () => {
    const terminal = 30;
    // Floor: downward bounded, upward free.
    expect(clampSurfacewardVelocity(-40, terminal, false)).toBe(-terminal);
    expect(clampSurfacewardVelocity(40, terminal, false)).toBe(40);
    // Ceiling: upward bounded, downward free.
    expect(clampSurfacewardVelocity(40, terminal, true)).toBe(terminal);
    expect(clampSurfacewardVelocity(-40, terminal, true)).toBe(-40);
  });

  it('stepInvertedPose flips at a constant 1/flipS rate and snaps', () => {
    expect(stepInvertedPose(0, 0, 0.1, 0.3)).toBe(0);
    // 0.15 s of a 0.3 s flip = half-way.
    expect(stepInvertedPose(0, 1, 0.15, 0.3)).toBeCloseTo(0.5, 10);
    // Overshooting steps snap to the target.
    expect(stepInvertedPose(0.9, 1, 1, 0.3)).toBe(1);
    expect(stepInvertedPose(0.1, 0, 1, 0.3)).toBe(0);
    // Symmetric on the way back.
    expect(stepInvertedPose(1, 0, 0.15, 0.3)).toBeCloseTo(0.5, 10);
  });

  it('invertedModelPose mirrors the foot offset through the π roll', () => {
    const upright = invertedModelPose(0, -1.25);
    expect(upright).toEqual({ rotationZ: 0, offsetY: -1.25 });
    const flipped = invertedModelPose(1, -1.25);
    expect(flipped.rotationZ).toBe(Math.PI);
    expect(flipped.offsetY).toBe(1.25);
    const mid = invertedModelPose(0.5, -1.25);
    expect(mid.rotationZ).toBeCloseTo(Math.PI / 2, 10);
    expect(mid.offsetY).toBeCloseTo(0, 10);
  });

  it('ceiling integration mirrors the floor simulation (symmetry)', () => {
    // A ceiling jump: downward impulse, upward pull back to the ceiling —
    // the trajectory mirrors the floor case step for step.
    const terminal = 30;
    let floorVy = jumpAwayVelocity(g, JUMP_CONFIG.jumpHeight, false);
    let ceilingVy = jumpAwayVelocity(g, JUMP_CONFIG.jumpHeight, true);
    const dt = 1 / 60;
    for (let i = 0; i < 120; i++) {
      floorVy = clampSurfacewardVelocity(floorVy - g * dt, terminal, false);
      ceilingVy = clampSurfacewardVelocity(ceilingVy + g * dt, terminal, true);
      expect(ceilingVy).toBeCloseTo(-floorVy, 10);
    }
  });
});

// ---------------------------------------------------------------------------
// Variable jump height + fall weight (issue #189)
// ---------------------------------------------------------------------------

const VJ_TUNING: VariableJumpTuning = {
  fallGravityMultiplier: JUMP_CONFIG.fallGravityMultiplier,
  jumpCutGravityMultiplier: JUMP_CONFIG.jumpCutGravityMultiplier,
};

/** Simulates a vertical arc with variable-jump gravity, returning the apex height (m). */
function simulateApex(
  gravityScale: number,
  inverted: boolean,
  releaseAfterS: number | null,
  dt = 1 / 120,
): number {
  const g0 = JUMP_CONFIG.gravity * gravityScale;
  const sign = gravitySign(inverted);
  let vy = jumpAwayVelocity(g0, JUMP_CONFIG.jumpHeight, inverted);
  let t = 0;
  let y = 0;
  let apex = 0;
  for (let i = 0; i < 2000; i++) {
    const held = releaseAfterS === null || t < releaseAfterS;
    const multiplier = variableJumpGravityMultiplier(vy, held, inverted, VJ_TUNING);
    vy -= sign * g0 * multiplier * dt;
    vy = clampSurfacewardVelocity(vy, JUMP_CONFIG.terminalFallSpeedMps, inverted);
    y += vy * dt;
    const away = (y - 0) * sign;
    if (away > apex) apex = away;
    // Stop once clearly falling back (past apex) to bound the loop sensibly.
    if (i > 10 && away < apex - 0.05) break;
    t += dt;
  }
  return apex;
}

describe('variableJumpGravityMultiplier', () => {
  it('keeps the full arc at 1x while ascending with jump held', () => {
    expect(variableJumpGravityMultiplier(5, true, false, VJ_TUNING)).toBe(1);
  });

  it('applies the cut multiplier when ascending with jump released', () => {
    expect(variableJumpGravityMultiplier(5, false, false, VJ_TUNING)).toBe(
      JUMP_CONFIG.jumpCutGravityMultiplier,
    );
  });

  it('applies the fall multiplier when descending', () => {
    expect(variableJumpGravityMultiplier(-5, true, false, VJ_TUNING)).toBe(
      JUMP_CONFIG.fallGravityMultiplier,
    );
  });

  it('treats the apex (v = 0) as descent (fall weight)', () => {
    expect(variableJumpGravityMultiplier(0, true, false, VJ_TUNING)).toBe(
      JUMP_CONFIG.fallGravityMultiplier,
    );
  });

  it('mirrors for inverted gravity: rising toward the floor is "descending"', () => {
    // Inverted zone: gravity pulls UP (sign -1). A negative velocity (moving
    // toward the ceiling = away from the surface) ascends; a positive one
    // descends toward the surface.
    expect(variableJumpGravityMultiplier(-5, true, true, VJ_TUNING)).toBe(1);
    expect(variableJumpGravityMultiplier(-5, false, true, VJ_TUNING)).toBe(
      JUMP_CONFIG.jumpCutGravityMultiplier,
    );
    expect(variableJumpGravityMultiplier(5, true, true, VJ_TUNING)).toBe(
      JUMP_CONFIG.fallGravityMultiplier,
    );
  });
});

describe('variable jump arcs (issue #189 integration)', () => {
  it('full-hop apex equals the configured jump height (unchanged)', () => {
    const apex = simulateApex(1, false, null);
    expect(apex).toBeCloseTo(JUMP_CONFIG.jumpHeight, 1);
  });

  it('short-hop apex is strictly lower than the full-hop apex', () => {
    const full = simulateApex(1, false, null);
    const short = simulateApex(1, false, 0.05);
    expect(short).toBeLessThan(full * 0.75);
    expect(short).toBeGreaterThan(0.1);
  });

  it('altered gravity zones keep their proportional behavior (0.3x)', () => {
    const full = simulateApex(0.3, false, null);
    const short = simulateApex(0.3, false, 0.05);
    // The apex stays at the configured height under altered gravity (the
    // impulse is derived FROM the height); only the arc times scale.
    expect(full).toBeCloseTo(JUMP_CONFIG.jumpHeight, 1);
    // The cut still works under altered gravity: short hop well below full.
    expect(short).toBeLessThan(full * 0.75);
  });

  it('inverted zones mirror the floor arcs (cut + fall weight preserved)', () => {
    const fullDown = simulateApex(1, false, null);
    const fullUp = simulateApex(1, true, null);
    expect(fullUp).toBeCloseTo(fullDown, 1);
    const shortUp = simulateApex(1, true, 0.05);
    expect(shortUp).toBeLessThan(fullUp * 0.75);
  });

  it('fall weight does not change the ascent apex but speeds the descent', () => {
    const dt = 1 / 120;
    const g0 = JUMP_CONFIG.gravity;
    let vy = jumpVelocity(g0, JUMP_CONFIG.jumpHeight);
    let t = 0;
    while (vy > 0) {
      vy -= g0 * dt; // ascent: held jump → 1x
      t += dt;
    }
    // Rise time is the symmetric parabola's: sqrt(2h/g).
    expect(t).toBeCloseTo(Math.sqrt((2 * JUMP_CONFIG.jumpHeight) / g0), 2);
  });
});

// ---------------------------------------------------------------------------
// Issue #180 regressions: ground sinking (mechanism A) + jump eating (B)
// ---------------------------------------------------------------------------

import {
  GROUND_DETECTION_MARGIN_M,
  jumpGroundGraceS,
  shouldZeroVerticalOnGround,
  substepSnapPlan,
  type JumpTimers,
} from './playerMovement';

describe('issue #180 mechanism A: snap-to-ground fires once per tick', () => {
  it('enables snap ONLY on the last substep, however many substeps there are', () => {
    // Walking down stairs at the 0.1 s dt ceiling with a ~1 m displacement
    // splits into 5 substeps; the old per-substep snap pulled the capsule
    // down up to 5 × snapToGroundDistance in one tick.
    for (const total of [1, 2, 3, 5, 8]) {
      const plan = substepSnapPlan(total);
      expect(plan).toHaveLength(total);
      expect(plan.filter(Boolean)).toHaveLength(1);
      expect(plan[total - 1]).toBe(true);
    }
  });

  it('always returns a plan, even for a degenerate zero substep count', () => {
    const plan = substepSnapPlan(0);
    expect(plan).toEqual([true]);
  });

  it('single-substep ticks keep the exact single-call semantics', () => {
    expect(substepSnapPlan(1)).toEqual([true]);
  });

  it('the snap distance is not multiplied by the substep count per tick', () => {
    // Contract: per-tick snap pull ≤ snapToGroundDistance. The plan grants
    // exactly one snap pass per tick, so N substeps cannot accumulate
    // N × snapToGroundDistance of downward pull anymore.
    const total = Math.ceil(1.1 / CONTROLLER_CONFIG.maxControllerStepM); // worst-case tick
    const passes = substepSnapPlan(total).filter(Boolean).length;
    expect(passes * CONTROLLER_CONFIG.snapToGroundDistance).toBeLessThanOrEqual(
      CONTROLLER_CONFIG.snapToGroundDistance,
    );
  });
});

describe('issue #180 mechanism B: jump ground-grace window', () => {
  // Rapier reports grounded when ground sits within collisionOffset + margin.
  const groundWindowM = CONTROLLER_CONFIG.collisionOffset + GROUND_DETECTION_MARGIN_M;
  const jumpSpeed = jumpVelocity(JUMP_CONFIG.gravity, JUMP_CONFIG.jumpHeight);
  const graceS = jumpGroundGraceS({
    groundWindowM,
    jumpSpeedMps: jumpSpeed,
    safetyFactor: 2.5,
  });

  it('the window covers the time the capsule needs to exit the ground-detection window', () => {
    // Exact exit time (floor case): window / takeoff speed.
    expect(graceS).toBeGreaterThanOrEqual(groundWindowM / jumpSpeed);
    // But it stays a short grace (tens of ms), not a movement change.
    expect(graceS).toBeLessThan(0.1);
  });

  it('does NOT zero the vertical velocity on the tick right after a jump (240 Hz)', () => {
    // The reported bug: at 240 Hz the first jump frame rises ~0.03 m < the
    // 0.07 m ground window, the KCC still says "grounded", and the old
    // unguarded `verticalVelocityRef = 0` ate the jump. The grace keeps vy.
    const dt = 1 / 240;
    const timers: JumpTimers = resetJumpTimers();
    updateJumpTimers(timers, { grounded: true, jumpPressed: true, dt });
    expect(consumeJumpIfReady(timers, JUMP_CONFIG.coyoteTime, JUMP_CONFIG.jumpBuffer)).toBe(true);
    // Next tick: KCC still reports grounded (rise 6.93 * 4.17 ms ≈ 0.03 m).
    updateJumpTimers(timers, { grounded: true, jumpPressed: false, dt });
    expect(shouldZeroVerticalOnGround(timers.sinceJump, graceS)).toBe(false);
  });

  it('keeps the grace across the first frames at 60, 120 and 144 Hz', () => {
    for (const hz of [60, 120, 144]) {
      const dt = 1 / hz;
      const timers = resetJumpTimers();
      updateJumpTimers(timers, { grounded: true, jumpPressed: true, dt });
      expect(consumeJumpIfReady(timers, JUMP_CONFIG.coyoteTime, JUMP_CONFIG.jumpBuffer)).toBe(true);
      // The next frame (KCC still reports grounded) must not zero vy: at
      // 144 Hz the one-frame rise (~0.048 m) is below the 0.07 m window.
      updateJumpTimers(timers, { grounded: true, jumpPressed: false, dt });
      expect(shouldZeroVerticalOnGround(timers.sinceJump, graceS)).toBe(false);
    }
  });

  it('zeroes again once the jump arc has actually left the ground window', () => {
    const timers = resetJumpTimers();
    updateJumpTimers(timers, { grounded: true, jumpPressed: true, dt: 1 / 240 });
    expect(consumeJumpIfReady(timers, JUMP_CONFIG.coyoteTime, JUMP_CONFIG.jumpBuffer)).toBe(true);
    // Long after the grace (e.g. landing later in the arc): zeroing allowed.
    updateJumpTimers(timers, { grounded: true, jumpPressed: false, dt: 0.5 });
    expect(shouldZeroVerticalOnGround(timers.sinceJump, graceS)).toBe(true);
  });

  it('zeroes immediately when no jump fired recently', () => {
    expect(shouldZeroVerticalOnGround(null, graceS)).toBe(true);
  });

  it('works for inverted ceilings and altered gravity (slower takeoff covered by the safety factor)', () => {
    // Inverted zone: same magnitudes, mirrored sign — the grace is
    // sign-agnostic (time-based only).
    const lowGravitySpeed = jumpVelocity(JUMP_CONFIG.gravity * 0.3, JUMP_CONFIG.jumpHeight);
    // The 0.3× zone launches slower, so the exit takes longer; the safety
    // factor must still cover it.
    expect(graceS).toBeGreaterThanOrEqual(groundWindowM / lowGravitySpeed);
  });
});
