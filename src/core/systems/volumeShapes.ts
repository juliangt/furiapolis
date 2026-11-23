/**
 * Pure hazard/trigger volume shape math (RF-133, SPEC 13 §9).
 *
 * Zero three.js / React / Rapier imports: deterministic, fully unit-testable
 * containment tests only — same pattern as `killVolumeMath.ts` (which stays
 * as the entity-layer AABB helper for E02 kill volumes). The entities
 * (`DamageVolume`, `TriggerVolume`) call these per frame against
 * `playerRuntime.position`; nothing here knows about the scene.
 *
 * Shapes (SPEC 13 §9 "Forma / comportamiento necesario"):
 * - Oriented box: box rotated about +Y by `yawRad` (covers the N3/N5/N8
 *   oriented-box needs; walls and beams in levels are yaw-oriented).
 * - Sphere: bobinas eléctricas de N3/N7.
 * - Beam: capsule segment (base + direction + length + radius) — the
 *   oriented turret beam with per-end caps.
 */

/** 3D vector (structural, mirrors `Vec3` without importing core/config). */
export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/** Half extents of an oriented box per axis, meters. */
export interface HalfExtents {
  hx: number;
  hy: number;
  hz: number;
}

/**
 * Oriented-box containment: is `point` inside the box centered at `center`,
 * rotated about +Y by `yawRad`? Boundary counts as inside so a resting
 * player is caught reliably. Allocation-free (no vectors created).
 */
export function isInsideOrientedBox(
  point: Vec3Like,
  center: Vec3Like,
  half: HalfExtents,
  yawRad: number,
): boolean {
  // World → box frame: rotate the delta by −yaw about +Y.
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const dz = point.z - center.z;
  const cos = Math.cos(yawRad);
  const sin = Math.sin(yawRad);
  const lx = cos * dx - sin * dz;
  const lz = sin * dx + cos * dz;
  return Math.abs(lx) <= half.hx && Math.abs(dy) <= half.hy && Math.abs(lz) <= half.hz;
}

/** Sphere containment (boundary inside, same convention as the box). */
export function isInsideSphere(point: Vec3Like, center: Vec3Like, radius: number): boolean {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const dz = point.z - center.z;
  return dx * dx + dy * dy + dz * dz <= radius * radius;
}

/**
 * Beam containment: capsule segment from `base` along `direction` (normalized
 * internally, so callers may pass an unnormalized level-data vector) with
 * `length` meters and `radius` meters (hemispherical caps included, so the
 * beam end never cuts a touching player in half). Boundary counts as inside.
 */
export function isInsideBeam(
  point: Vec3Like,
  base: Vec3Like,
  direction: Vec3Like,
  length: number,
  radius: number,
): boolean {
  const mag = Math.sqrt(direction.x * direction.x + direction.y * direction.y + direction.z * direction.z);
  const invMag = mag > 0 ? 1 / mag : 0;
  const ux = direction.x * invMag;
  const uy = direction.y * invMag;
  const uz = direction.z * invMag;
  // Projection of the point onto the segment, clamped to [0, length]
  // (before the base / past the tip → nearest cap sphere).
  const wx = point.x - base.x;
  const wy = point.y - base.y;
  const wz = point.z - base.z;
  let t = wx * ux + wy * uy + wz * uz;
  if (t < 0) t = 0;
  else if (t > length) t = length;
  const qx = base.x + ux * t;
  const qy = base.y + uy * t;
  const qz = base.z + uz * t;
  const dx = point.x - qx;
  const dy = point.y - qy;
  const dz = point.z - qz;
  return dx * dx + dy * dy + dz * dz <= radius * radius;
}
