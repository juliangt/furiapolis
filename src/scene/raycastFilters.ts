/**
 * Shared Rapier raycast filter predicates (issue #184).
 *
 * Sensor colliders (volume triggers: steam columns, damage volumes, kill
 * zones…) are non-solid by definition — rays used for camera occlusion or
 * targeting line-of-sight must pass through them, otherwise an invisible
 * trigger "yanks" the camera in or blocks the Tuning Fork aim.
 *
 * The predicates are pure: `Rapier`'s `Collider` is passed in structurally
 * (only `isSensor()` and `parent()` are used) so they can be unit-tested
 * with fakes. The player rigid body handle is an explicit argument.
 */

/** Minimal structural shape of a Rapier collider used by these filters. */
export interface RayFilterCollider {
  /** True for volume triggers (non-solid). */
  isSensor(): boolean;
  /** Owning rigid body, or null for orphan colliders. */
  parent(): { handle: number } | null;
}

/**
 * True when the collider should BLOCK a solid ray (camera boom, targeting
 * line-of-sight): skip sensors and the player's own body. Orphan colliders
 * (no rigid body) count as level geometry.
 */
export function blocksSolidRay(
  collider: RayFilterCollider,
  playerBodyHandle: number,
): boolean {
  if (collider.isSensor()) return false;
  const parent = collider.parent();
  if (parent === null) return true;
  return parent.handle !== playerBodyHandle;
}
