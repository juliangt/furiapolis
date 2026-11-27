/**
 * Pure math for the player-following key shadow frustum (issue #192).
 *
 * The level key `directionalLight` used to sit static, centered on the
 * world origin with a default `.target` — levels whose playable space sits
 * far from the origin (N2 at x≈203..231) got zero key shadows, and wide
 * levels starved shadow texel density. The fix: move light + target with
 * `playerRuntime.position`, preserving the level's light direction vector,
 * and snap the frustum center to light-space texel increments so shadow
 * edges do not swim while walking.
 *
 * Zero three.js imports — plain-math and fully unit-testable (same
 * precedent as `interactionMarkerMath`). The frame component
 * (`levelFramework.tsx`) applies the returned positions each tick.
 */

/** Plain 3-tuple style vector (no three.js dependency). */
export interface ShadowVec3 {
  x: number;
  y: number;
  z: number;
}

/** Positions to apply to the key light and its `.target` this frame. */
export interface ShadowFollowResult {
  lightX: number;
  lightY: number;
  lightZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

/** World-space size of one shadow-map texel for an ortho extent + map size. */
export function shadowTexelWorldSizeM(extentM: number, shadowMapSize: number): number {
  return (2 * extentM) / Math.max(shadowMapSize, 1);
}

/** Dot product helper. */
function dot(a: ShadowVec3, b: ShadowVec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/**
 * Orthonormal light-space basis: `right` = normalize(dir × up) with a +X
 * fallback for (near-)vertical light directions, `lateralUp` = right × dir.
 * Returns already-normalized vectors.
 */
export function shadowLightBasis(dir: ShadowVec3): {
  right: ShadowVec3;
  lateralUp: ShadowVec3;
} {
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const d = { x: dir.x / len, y: dir.y / len, z: dir.z / len };
  // up = (0,1,0) × ... use cross(dir, up) = (dir.z*1 - 0, 0 - dir.x*... )
  // cross(d, (0,1,0)) = (d.y*0 - d.z*1, d.z*0 - d.x*0, d.x*1 - d.y*0)
  let rx = -d.z;
  let ry = 0;
  let rz = d.x;
  const rLen = Math.hypot(rx, ry, rz);
  if (rLen < 1e-6) {
    // Light points straight down/up: fall back to the +X axis.
    rx = 1;
    ry = 0;
    rz = 0;
  } else {
    rx /= rLen;
    rz /= rLen;
  }
  // lateralUp = cross(right, dir)
  const ux = ry * d.z - rz * d.y;
  const uy = rz * d.x - rx * d.z;
  const uz = rx * d.y - ry * d.x;
  return { right: { x: rx, y: ry, z: rz }, lateralUp: { x: ux, y: uy, z: uz } };
}

/**
 * Compute the per-frame key light + target positions so the shadow frustum
 * stays centered on the player with texel-snapped edges (issue #192).
 *
 * - `dir`: the light direction (from light toward the scene, i.e. the
 *   normalized NEGATIVE of the configured key position when the target is
 *   the origin). Does not need to be normalized.
 * - `distanceM`: |configured key position| — keeps the light at the same
 *   distance along `-dir` from the followed center.
 * - `extentM`: ortho half-extent of the shadow camera; clamped here to
 *   `maxExtentM` so oversized level values cannot starve texel density.
 * - The frustum center is snapped to texel increments in light space
 *   (right/lateralUp axes) so walking does not make shadow edges swim.
 */
export function shadowFollowTransform(
  player: ShadowVec3,
  dir: ShadowVec3,
  distanceM: number,
  extentM: number,
  shadowMapSize: number,
  maxExtentM: number,
): ShadowFollowResult {
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const d = { x: dir.x / len, y: dir.y / len, z: dir.z / len };
  const extent = Math.min(extentM, maxExtentM);
  const texel = shadowTexelWorldSizeM(extent, shadowMapSize);
  const { right, lateralUp } = shadowLightBasis(d);

  // Project the player onto the lateral light-space axes and snap.
  const along = dot(player, d);
  const snappedR = Math.round(dot(player, right) / texel) * texel;
  const snappedU = Math.round(dot(player, lateralUp) / texel) * texel;

  const cx = right.x * snappedR + lateralUp.x * snappedU + d.x * along;
  const cy = right.y * snappedR + lateralUp.y * snappedU + d.y * along;
  const cz = right.z * snappedR + lateralUp.z * snappedU + d.z * along;

  return {
    lightX: cx - d.x * distanceM,
    lightY: cy - d.y * distanceM,
    lightZ: cz - d.z * distanceM,
    targetX: cx,
    targetY: cy,
    targetZ: cz,
  };
}
