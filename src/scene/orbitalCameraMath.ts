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
 * @param minDistance Hard floor when colliding (m).
 * @param maxDistance Hard ceiling (m).
 * @param collisionMargin Safety gap kept from the hit surface (m).
 */
export function boomDistance(
  hitDistance: number | null,
  desiredDistance: number,
  minDistance: number,
  maxDistance: number,
  collisionMargin: number,
): number {
  const desired = clamp(desiredDistance, minDistance, maxDistance);
  if (hitDistance === null) return desired;
  // Only ever pull in: a hit beyond the desired boom leaves the camera where
  // it is (with clearance), never pushed out.
  return clamp(Math.min(desired, hitDistance - collisionMargin), minDistance, maxDistance);
}

/** Exponential smoothing of the boom distance so collision pull-in doesn't pop. */
export function smoothDistance(current: number, target: number, alpha: number): number {
  return current + (target - current) * alpha;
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
