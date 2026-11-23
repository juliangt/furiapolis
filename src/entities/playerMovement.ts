/**
 * Pure movement math for the Player controller (E02 part 3).
 *
 * No three.js / React / Rapier dependencies: fully unit-testable. The frame
 * driver (`Player.tsx`) calls these each tick and applies results to the
 * Rapier kinematic body. All tunables come from `core/config/player.config.ts`.
 */

/** 2D vector in the XZ plane. */
export interface XZVector {
  x: number;
  z: number;
}

/** Horizontal movement tuning (mirrors MOVEMENT_CONFIG subset). */
export interface HorizontalTuning {
  /** Target speed magnitude multiplier (channeling 0.4, locked 0). */
  speedMultiplier: number;
  /** Max walk speed, m/s. */
  walkSpeed: number;
  /** Max run speed, m/s. */
  runSpeed: number;
  /** Ground acceleration, m/s². */
  acceleration: number;
  /** Braking deceleration, m/s². */
  braking: number;
}

/**
 * Integrates horizontal velocity toward `target` (already scaled by input
 * magnitude and max speed). Accelerates while gaining speed in a compatible
 * direction, brakes otherwise (reversing, stopping). Never overshoots.
 */
export function integrateHorizontal(
  current: XZVector,
  target: XZVector,
  dt: number,
  tuning: HorizontalTuning,
  airControlFactor = 1,
): XZVector {
  const dx = target.x - current.x;
  const dz = target.z - current.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 1e-6) return { x: target.x, z: target.z };

  const targetSpeed = Math.hypot(target.x, target.z);
  // Accelerate only while building speed toward the input direction; any
  // reversal or stop uses braking for a snappier feel (SPEC 06 §1.1).
  const dot = current.x * target.x + current.z * target.z;
  const accelerating = targetSpeed > 1e-6 && dot >= 0;
  // Air control (SPEC 06 §1.1): airborne ticks scale the rate by
  // `airControlFactor` (1.0 = same as ground). Grounded callers pass 1.
  const rate =
    (accelerating ? tuning.acceleration : tuning.braking) * airControlFactor;
  const step = Math.min(rate * dt, distance);

  return {
    x: current.x + (dx / distance) * step,
    z: current.z + (dz / distance) * step,
  };
}

/**
 * Desired horizontal velocity from a movement input (components in [-1, 1],
 * analog magnitude preserved). Direction is world-space; pass the result
 * through `rotateXZ` with the camera yaw for camera-relative movement.
 */
export function computeDesiredVelocity(
  moveX: number,
  moveZ: number,
  running: boolean,
  tuning: HorizontalTuning,
): XZVector {
  const magnitude = Math.hypot(moveX, moveZ);
  if (magnitude < 1e-6) return { x: 0, z: 0 };
  const clamped = Math.min(magnitude, 1);
  const maxSpeed = (running ? tuning.runSpeed : tuning.walkSpeed) * tuning.speedMultiplier;
  const scale = maxSpeed * clamped / magnitude;
  return { x: moveX * scale, z: moveZ * scale };
}

/** Initial vertical velocity to reach `height` under `gravity`. */
/**
 * Rotates a horizontal vector by `yaw` around the Y axis. At yaw 0 the basis
 * is world-aligned (forward = -Z, right = +X); with the camera yaw this maps
 * local movement input into the camera-relative world basis.
 */
export function rotateXZ(v: XZVector, yaw: number): XZVector {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return { x: v.x * cos + v.z * sin, z: -v.x * sin + v.z * cos };
}

export function jumpVelocity(gravity: number, height: number): number {
  return Math.sqrt(2 * gravity * height);
}

/**
 * Clamps falling (negative) vertical velocity to `-terminalFallSpeed` so long
 * falls are bounded (SPEC 06 §1.1). Upward velocity (jump impulse, rising
 * arc) is never clamped.
 */
export function clampFallVelocity(
  velocity: number,
  terminalFallSpeed: number,
): number {
  return Math.max(velocity, -terminalFallSpeed);
}

/** Coyote-time + jump-buffer timer bookkeeping (all values in seconds). */
export interface JumpTimers {
  /** Seconds since last grounded tick; null when grounded. */
  sinceGrounded: number | null;
  /** Seconds since the jump press was registered; null when consumed/none. */
  sinceJumpPressed: number | null;
}

/** Resets timers to a grounded, no-press state. */
export function resetJumpTimers(): JumpTimers {
  return { sinceGrounded: null, sinceJumpPressed: null };
}

interface JumpTickInput {
  grounded: boolean;
  jumpPressed: boolean;
  dt: number;
}

/** Ages timers one tick and records grounding / jump presses. */
export function updateJumpTimers(timers: JumpTimers, input: JumpTickInput): void {
  if (input.grounded) {
    timers.sinceGrounded = null;
  } else {
    // First airborne tick starts the clock at 0 (just left the ground).
    timers.sinceGrounded = (timers.sinceGrounded ?? 0) + input.dt;
  }
  if (input.jumpPressed) {
    timers.sinceJumpPressed = 0;
  } else if (timers.sinceJumpPressed !== null) {
    timers.sinceJumpPressed += input.dt;
    if (timers.sinceJumpPressed > 10) timers.sinceJumpPressed = null; // safety cap
  }
}

/**
 * True when a buffered jump can fire: press within the buffer window and
 * either grounded or inside the coyote window. Consumes the press on success.
 */
export function consumeJumpIfReady(
  timers: JumpTimers,
  coyoteTime: number,
  jumpBuffer: number,
): boolean {
  const buffered =
    timers.sinceJumpPressed !== null && timers.sinceJumpPressed <= jumpBuffer;
  const canLeaveGround =
    timers.sinceGrounded === null || timers.sinceGrounded <= coyoteTime;
  if (buffered && canLeaveGround) {
    timers.sinceJumpPressed = null;
    // Consume the coyote window so a single press cannot chain.
    timers.sinceGrounded = Number.POSITIVE_INFINITY;
    return true;
  }
  return false;
}

/** Shortest signed angular distance from `from` to `to`, wrapped to [-PI, PI]. */
export function angleDelta(from: number, to: number): number {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

/**
 * Steps `yaw` toward `targetYaw` by at most `maxDelta` rad via the shortest
 * arc. Returns the new yaw.
 */
export function stepYawToward(yaw: number, targetYaw: number, maxDelta: number): number {
  const delta = angleDelta(yaw, targetYaw);
  if (Math.abs(delta) <= maxDelta) return targetYaw;
  return yaw + Math.sign(delta) * maxDelta;
}
