import type { Vec3Like } from '@/core/systems/volumeShapes';

/**
 * Spherical-cap detection-volume math (RF-065 / SPEC 04 §6 AC 3: "Cono
 * dibujado = cono real de detección ±5%", issue #117).
 *
 * `isInsideCone` (`core/systems/detection.ts`) accepts a target when BOTH the
 * SLANT distance (eye → target) is within reach AND the angle to the axis is
 * within half the cone angle: the detection volume is a SPHERICAL CAP centered
 * on the eye, not a flat cone. Drawing a flat cone of axial depth `distance`
 * overstated detection near the rim (rim slant `distance / cos(halfAngle)`
 * reached ≈15% beyond the real reach at the Watcher's 60° × 20 m defaults).
 *
 * This module is the single source of the drawn-shape numbers for every
 * vision volume (`WatcherCones`, `ReflectorVolumes`, `RevealCone`): a
 * `three` `SphereGeometry` patch (radius = slant reach, polar arc =
 * `angle / 2`) whose boundary circle is given by {@link rimCirclePoints}.
 * Kept free of `three` imports so the drawn surface can be regression-tested
 * directly against `isInsideCone`.
 */

/** Parameters of the spherical-cap surface matching `isInsideCone`. */
export interface SphericalCapParams {
  /** Sphere radius = the detection slant reach (m). */
  radius: number;
  /** Polar arc of the cap = half the full cone angle (rad). */
  thetaLength: number;
  /** Axial depth of the rim circle (m) — `radius * cos(thetaLength)`. */
  rimDepth: number;
  /** Rim circle radius (m) — `radius * sin(thetaLength)`. */
  rimRadius: number;
}

/**
 * Pure derivation of the drawn cap from the SAME `(angle, distance)` the
 * detection consumes. In the +Z-forward local frame (apex/eye at the origin)
 * the rim sits at `z = rimDepth`.
 */
export function sphericalCapParams(distance: number, angle: number): SphericalCapParams {
  const thetaLength = angle / 2;
  return {
    radius: distance,
    thetaLength,
    rimDepth: distance * Math.cos(thetaLength),
    rimRadius: distance * Math.sin(thetaLength),
  };
}

/**
 * Points on the drawn rim circle, in the +Z-forward local frame (apex at the
 * origin). `segments` points evenly spaced around the circle; these are the
 * exact vertices fed to the rim `LineLoop`, so the tested surface is the
 * drawn one.
 */
export function rimCirclePoints(
  distance: number,
  angle: number,
  segments: number,
): { x: number; y: number; z: number }[] {
  const { rimDepth, rimRadius } = sphericalCapParams(distance, angle);
  const points: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < segments; i += 1) {
    const theta = (i / segments) * Math.PI * 2;
    points.push({ x: Math.cos(theta) * rimRadius, y: Math.sin(theta) * rimRadius, z: rimDepth });
  }
  return points;
}

/** Vector helpers over `Vec3Like`-ish points (local to this module's tests). */
export function slantDistance(from: Vec3Like, to: Vec3Like): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
