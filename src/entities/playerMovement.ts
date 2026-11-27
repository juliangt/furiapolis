/**
 * Pure movement math for the Player controller (E02 part 3).
 *
 * No three.js / React / Rapier dependencies: fully unit-testable. The frame
 * driver (`Player.tsx`) calls these each tick and applies results to the
 * Rapier kinematic body. All tunables come from `core/config/player.config.ts`.
 */
import type { PlayerControllerState } from '@/core/config';

/** 2D vector in the XZ plane. */
export interface XZVector {
  x: number;
  z: number;
}

/** 3D world-space vector (plain object — no three.js dependency). */
export interface Vec3 {
  x: number;
  y: number;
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
 * Channeling state resolution (issue #183): channeling comes STRICTLY from
 * the external pin set by `AbsorbSystem` when an actual absorb channel
 * starts. `absorbHeld` is accepted for the regression contract but
 * deliberately ignored — holding LMB with no valid target starts no
 * channel, so it must not slow the player or eat jump inputs.
 */
export function isChanneling(
  pinned: PlayerControllerState | null,
  absorbHeld: boolean,
): boolean {
  void absorbHeld;
  return pinned === 'channeling';
}

// ---------------------------------------------------------------------------
// Inverted gravity (issue #132 — SPEC 09 PUZ-07-B ceiling walk)
// ---------------------------------------------------------------------------

/** Gravity pull sign: +1 toward the floor, −1 toward the ceiling. */
export function gravitySign(inverted: boolean): 1 | -1 {
  return inverted ? -1 : 1;
}

/** Signed gravity acceleration (m/s²): negative when gravity pulls UP. */
export function signedGravity(gravity: number, inverted: boolean): number {
  return gravitySign(inverted) * gravity;
}

/** Initial vertical velocity for a jump AWAY from the current surface. */
export function jumpAwayVelocity(
  gravity: number,
  height: number,
  inverted: boolean,
): number {
  return gravitySign(inverted) * jumpVelocity(gravity, height);
}

/**
 * Clamps the drift velocity TOWARD the current ground (SPEC 06 §1.1
 * terminal bound, signed): downward on a floor, upward on a ceiling. The
 * velocity away from the surface (jump arc) is never clamped.
 */
export function clampSurfacewardVelocity(
  velocity: number,
  terminalSpeed: number,
  inverted: boolean,
): number {
  return inverted
    ? Math.min(velocity, terminalSpeed)
    : Math.max(velocity, -terminalSpeed);
}

// ---------------------------------------------------------------------------
// Variable jump height + fall weight (issue #189)
// ---------------------------------------------------------------------------

/** Variable-jump tuning (mirrors the issue #189 JUMP_CONFIG additions). */
export interface VariableJumpTuning {
  /** Gravity multiplier while descending (moving toward the surface). */
  fallGravityMultiplier: number;
  /** Gravity multiplier while ascending with jump released early. */
  jumpCutGravityMultiplier: number;
}

/**
 * Gravity multiplier for this tick's vertical integration (issue #189):
 *
 * - Ascending (moving AWAY from the current surface) with jump held → 1
 *   (full-hop arc unchanged: same 1.2 m apex, SPEC 06 §1.1).
 * - Ascending with jump released early → `jumpCutGravityMultiplier` — the
 *   short-hop brake that smoothly kills the remaining rise.
 * - Descending (or at the apex, v ≈ 0) → `fallGravityMultiplier` — the
 *   weighted fall for crisp descent timing.
 *
 * Pure multiplier: the caller stacks it on top of the signed gravity already
 * scaled by the resolved GravityZone value, so altered (0.3×) and inverted
 * zones (issue #132) keep their proportional behavior — in an inverted zone
 * "ascending" means moving away from the ceiling, driven by the sign alone.
 */
export function variableJumpGravityMultiplier(
  velocity: number,
  jumpHeld: boolean,
  inverted: boolean,
  tuning: VariableJumpTuning,
): number {
  const movingAway = velocity * gravitySign(inverted) > 0;
  if (movingAway) return jumpHeld ? 1 : tuning.jumpCutGravityMultiplier;
  return tuning.fallGravityMultiplier;
}

/**
 * Visual pose factor for the inversion flip: 0 = upright, 1 = upside down,
 * advanced at a constant 1/flipS rate (snaps on arrival). Pure — the frame
 * driver maps it onto the model group and the camera pivot.
 */
export function stepInvertedPose(
  current: number,
  target: number,
  dt: number,
  flipS: number,
): number {
  const delta = target - current;
  if (delta === 0) return current;
  const step = (1 / flipS) * dt;
  if (Math.abs(delta) <= step) return target;
  return current + Math.sign(delta) * step;
}

/**
 * Maps the pose factor onto the character model rig: a π roll about Z plus
 * the foot offset mirrored (feet at the capsule bottom upright, at the top
 * inverted). `footOffset` is the feet-at-origin shift (negative).
 */
export function invertedModelPose(
  pose: number,
  footOffset: number,
): { rotationZ: number; offsetY: number } {
  return { rotationZ: Math.PI * pose, offsetY: footOffset * (1 - 2 * pose) };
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
  /**
   * Seconds since a jump actually FIRED (issue #180); null when no jump has
   * fired recently. Drives the jump ground-grace window that stops the KCC's
   * narrow ground-detection window from eating the first frames of a jump at
   * high refresh rates.
   */
  sinceJump: number | null;
}

/** Resets timers to a grounded, no-press state. */
export function resetJumpTimers(): JumpTimers {
  return { sinceGrounded: null, sinceJumpPressed: null, sinceJump: null };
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
  if (timers.sinceJump !== null) {
    timers.sinceJump += input.dt;
    if (timers.sinceJump > 1) timers.sinceJump = null; // safety cap: grace is ≤ tens of ms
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
    // Start the jump ground-grace clock (issue #180): the next few ticks are
    // still inside the KCC's ground-detection window and must not be treated
    // as "landing".
    timers.sinceJump = 0;
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Ground sinking / jump-eating fixes (issue #180)
// ---------------------------------------------------------------------------

/**
 * Extra height Rapier's KCC adds on top of `collisionOffset` when deciding
 * `computedGrounded` (a ground probe with a small stability margin). Together
 * they form the ground-detection window that a jump's first frames must clear.
 */
export const GROUND_DETECTION_MARGIN_M = 0.05;

/** Jump ground-grace tuning (issue #180 mechanism B). */
export interface JumpGraceTuning {
  /** Ground-detection window height in m (`collisionOffset` + margin). */
  groundWindowM: number;
  /** Jump takeoff speed in m/s (`jumpVelocity(gravity, height)`). */
  jumpSpeedMps: number;
  /**
   * Safety factor over the exact window-exit time — covers altered gravity
   * (a 0.3× zone launches slower, so the exit takes longer) and the quantized
   * per-frame kinematic writes at high refresh rates.
   */
  safetyFactor: number;
}

/**
 * Length of the jump ground-grace window in seconds (issue #180 mechanism B):
 * how long after a jump fires the KCC may still report `grounded` because the
 * capsule has not yet cleared the ground-detection window
 * (`groundWindowM / jumpSpeedMps`). Any zeroing of the vertical velocity
 * inside this window eats the jump (one frame's rise per jump press at high
 * refresh rates — the reported multi-jump escape).
 */
export function jumpGroundGraceS(tuning: JumpGraceTuning): number {
  return (tuning.groundWindowM / tuning.jumpSpeedMps) * tuning.safetyFactor;
}

/**
 * Whether the grounded branch may zero the vertical velocity this tick
 * (issue #180 mechanism B): zeroing must be suppressed while inside the jump
 * ground-grace window (a jump fired recently and the capsule may still be
 * reported grounded despite already rising). `sinceJumpS` null = no recent
 * jump → zeroing allowed.
 */
export function shouldZeroVerticalOnGround(
  sinceJumpS: number | null,
  graceS: number,
): boolean {
  return sinceJumpS === null || sinceJumpS > graceS;
}

/**
 * Which substeps of a tick's displacement carry the KCC snap-to-ground pass
 * (issue #180 mechanism A): only the LAST one. Rapier applies snap
 * independently inside every `computeColliderMovement` call whose translation
 * does not move away from the surface — a purely horizontal walking substep
 * qualifies — and the substep scheme (#84) sums the corrected movements, so
 * per-substep snap pulled the capsule down up to N × snapToGroundDistance per
 * tick (the reported gradual sinking on stairs/ramps/seams). Snapting exactly
 * once, on the final substep (whose translation matches the frame's end
 * position), keeps ramp/stair glue with at most one snap per tick — identical
 * semantics to the single-call scheme when there is only 1 substep.
 */
export function substepSnapPlan(totalSubsteps: number): boolean[] {
  const count = Math.max(1, totalSubsteps);
  const plan = new Array<boolean>(count).fill(false);
  plan[count - 1] = true;
  return plan;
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

/**
 * Splits a tick displacement into N substeps, each with length at most
 * `maxStepMeters` (issue #84): a single long `computeColliderMovement` call
 * can shape-cast clean over a thin collider (barandas, funicular walls), so
 * the KCC query is fed shorter segments. The split is even, so every substep
 * carries dx/dy/dz proportionally. Always returns at least 1 substep; a
 * zero-length displacement yields one zero substep (keeps the caller's loop
 * branch-free and still runs the grounded/snap query once).
 */
export function substepDisplacement(total: Vec3, maxStepMeters: number): Vec3[] {
  const length = Math.hypot(total.x, total.y, total.z);
  const count = Math.max(1, Math.ceil(length / maxStepMeters));
  const substeps: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    substeps.push({ x: total.x / count, y: total.y / count, z: total.z / count });
  }
  return substeps;
}

/**
 * Clamps a carrier ride/carry delta's magnitude to `maxMeters` (issue #84):
 * bounds a stalled/degenerate carrier from teleporting the player through a
 * wall in one tick while still covering the fastest platform (N5 tram) at the
 * 0.1 s dt ceiling. Null/undefined passes through as null (no carry this
 * tick); zero-length deltas are returned as-is.
 */
export function clampCarryDelta(delta: Vec3 | null | undefined, maxMeters: number): Vec3 | null {
  if (!delta) return null;
  const length = Math.hypot(delta.x, delta.y, delta.z);
  if (length <= maxMeters || length === 0) return delta;
  const scale = maxMeters / length;
  return { x: delta.x * scale, y: delta.y * scale, z: delta.z * scale };
}
