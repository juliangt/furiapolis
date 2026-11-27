/**
 * Pure orbital camera math (SPEC 06 §2). No three.js / React / Rapier
 * dependencies so the geometry can be unit-tested in isolation; the
 * `OrbitPlayerCamera` rig in `scene/CameraRig.tsx` applies it per frame.
 *
 * Conventions:
 * - `yaw` 0 places the camera behind the player at +Z, looking toward -Z.
 * - `pitch` positive raises the camera above the pivot (default 0 = horizon).
 */

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/** Clamps `value` to [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Clamps the orbit pitch to [min, max] (SPEC 06 §2: −65° … +55°). */
export function clampPitch(pitch: number, min: number, max: number): number {
  return clamp(pitch, min, max);
}

/**
 * Integrates an orbit angle (yaw or pitch) by an input delta already scaled
 * to rad. Wraps the result to (-π, π] so long sessions don't grow unbounded.
 */
export function integrateAngle(current: number, deltaRad: number): number {
  let next = current + deltaRad;
  // Normalize into (-π, π].
  next = ((next + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return next;
}

/**
 * Framerate-independent exponential smoothing factor: α = 1 − e^(−rate·dt)
 * (SPEC 06 §2: rate 12/s). Multiply `dt` by 0 for the first frame.
 */
export function smoothingAlpha(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}

/**
 * Desired boom distance after a collision ray cast along the boom.
 *
 * @param hitDistance Time-of-impact of the boom ray, in m; `null` when clear.
 * @param desiredDistance Unobstructed orbit distance (m).
 * @param minDistance User-zoom floor when there is no obstruction (m).
 * @param maxDistance Hard ceiling (m).
 * @param collisionMargin Safety gap kept from the hit surface (m).
 * @param collisionFloor Absolute floor when a surface forces the boom in
 *   (m). Must be below `minDistance`: `minDistance` is the SPEC 06 §2 user
 *   zoom clamp (2.5 m), but a thin wall can require the camera to pull in
 *   much closer — clamping collision pull-in to the zoom floor would push
 *   the camera THROUGH the wall instead.
 */
export function boomDistance(
  hitDistance: number | null,
  desiredDistance: number,
  minDistance: number,
  maxDistance: number,
  collisionMargin: number,
  collisionFloor: number = minDistance,
): number {
  const desired = clamp(desiredDistance, minDistance, maxDistance);
  if (hitDistance === null) return desired;
  // Only ever pull in: a hit beyond the desired boom leaves the camera where
  // it is (with clearance), never pushed out. Collision pull-in may go below
  // the user-zoom floor, down to `collisionFloor`.
  return clamp(Math.min(desired, hitDistance - collisionMargin), collisionFloor, maxDistance);
}

/**
 * Exponential smoothing of the boom distance so collision pull-in doesn't pop.
 */
export function smoothDistance(current: number, target: number, alpha: number): number {
  return current + (target - current) * alpha;
}

/**
 * Asymmetric boom smoothing (issue #184): when an occlusion hit forces the
 * camera IN (`target < current`) the boom snaps toward the target at
 * `pullInRate` (near-instant) so fast sweeps never show wall interiors for
 * several frames; when clear again, the camera eases back out at the gentler
 * `pullOutRate` (SPEC 06 §2 smoothing). Framerate-independent exponential
 * approach, monotonic, no overshoot.
 */
export function approachBoomDistance(
  current: number,
  target: number,
  dt: number,
  pullInRate: number,
  pullOutRate: number,
): number {
  const rate = target < current ? pullInRate : pullOutRate;
  return smoothDistance(current, target, smoothingAlpha(rate, dt));
}

/**
 * Boom offset from the pivot for a given orbit state: the desired camera
 * position sits at pivot + offset(yaw, pitch) * distance.
 */
export function boomOffset(yaw: number, pitch: number, distance: number): Vec3Like {
  const cosPitch = Math.cos(pitch);
  return {
    x: Math.sin(yaw) * cosPitch * distance,
    y: Math.sin(pitch) * distance,
    z: Math.cos(yaw) * cosPitch * distance,
  };
}

/** Right vector of the camera basis on the XZ plane (shoulder-offset direction). */
export function cameraRightXZ(yaw: number): Vec3Like {
  return { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) };
}

/**
 * Wraps any angle to the shortest representation in (-π, π]. Used to take
 * the shortest arc between two yaws before easing (issue #91 AC2).
 */
export function wrapAnglePi(angle: number): number {
  return (((angle + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
}

/**
 * Shortest-arc exponential approach of `current` yaw toward `target` yaw.
 * The delta is wrapped to [−π, π] so the camera always turns the short way
 * (never the long way around), then eased by `alpha` (a `smoothingAlpha`
 * factor): step = delta · alpha — monotonic, no overshoot, and stable at
 * zero delta (issue #91 AC2 soft auto-follow).
 */
export function approachYaw(current: number, target: number, alpha: number): number {
  const delta = wrapAnglePi(target - current);
  return integrateAngle(current, delta * alpha);
}

/**
 * Orbit yaw that places the camera BEHIND a player moving along the
 * normalized horizontal direction (`vx`, `vz`). Convention: yaw 0 keeps the
 * camera at +Z looking toward −Z, so the view forward is (−sin yaw, −cos yaw);
 * solving forward = move direction gives yaw = atan2(−vx, −vz). Result is
 * wrapped to (−π, π].
 */
export function movementYaw(vx: number, vz: number): number {
  return wrapAnglePi(Math.atan2(-vx, -vz));
}

/**
 * Vertical pivot offset (from the capsule center) while the player's gravity
 * is inverted (issue #132): the eye height mirrors below the center
 * (`baseLift` flips sign through the `invertedFactor` pose ramp, 0 = upright
 * → 1 = upside down) and sinks a further `dropM` so the ceiling-walking
 * player stays framed. No camera roll — the pivot does the handling.
 */
export function invertedPivotLift(
  baseLift: number,
  dropM: number,
  invertedFactor: number,
): number {
  const f = clamp(invertedFactor, 0, 1);
  return baseLift * (1 - 2 * f) - dropM * f;
}
