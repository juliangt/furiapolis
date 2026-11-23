/**
 * Pure kill-volume math (E02 part 5). No three.js / React / Rapier
 * dependencies: fully unit-testable. The `KillVolume` entity applies these
 * helpers per frame against `playerRuntime.position`.
 */

/** 3D vector (mirrors `Vec3` without importing core/config). */
export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/** Axis-aligned box: full extents (not half extents) per axis. */
export interface BoxExtents {
  width: number;
  height: number;
  depth: number;
}

/**
 * AABB containment test: is `point` inside the box centered at `center`?
 * Boundary counts as inside so a resting player is caught reliably.
 */
export function isInsideBox(point: Vec3Like, center: Vec3Like, extents: BoxExtents): boolean {
  return (
    Math.abs(point.x - center.x) <= extents.width / 2 &&
    Math.abs(point.y - center.y) <= extents.height / 2 &&
    Math.abs(point.z - center.z) <= extents.depth / 2
  );
}

/**
 * Edge-trigger for the fall event: emit only on the low→high transition
 * (entering the volume), never per frame while inside. Re-armed when the
 * player leaves the volume.
 */
export function fallTriggerShouldEmit(insideNow: boolean, wasInside: boolean): boolean {
  return insideNow && !wasInside;
}
