/**
 * Pure math + geometry for PortRain (issue #193).
 *
 * Split out of `scene/PortRain.tsx` so the rain behavior is unit-testable:
 * - `rainTiltRad`: the streak tilt that aligns each drop with its wind
 *   velocity (drift along +X, fall along -Y);
 * - `createRainStreakGeometry`: a 2-quad crossed strip (4 triangles) that
 *   replaces the 12-triangle box per drop (420 drops × 12 tris = 5,040 tris
 *   → 1,680 tris, one instanced draw either way);
 * - `rainWorldY`: the vertical placement fix — `drop.y` now stores height
 *   above the box BOTTOM (range [-hy, hy]), so the world position is
 *   `py + drop.y` (the old `py + hy - drop.y` on a decreasing `drop.y`
 *   moved the rain UPWARD).
 */

/** Rotation about +Z (rad) aligning a streak with velocity (driftX, -fall).
 *  A centered, Y-scaled streak is symmetric, so colinearity is what
 *  matters: axis = (-sinφ, cosφ) ∝ (-driftX, +fall). */
export function rainTiltRad(driftXMps: number, fallSpeedMps: number): number {
  return Math.atan2(driftXMps, fallSpeedMps);
}

/**
 * World-space Y of a drop whose `drop.y` spans [-hy, +hy] relative to the
 * player anchor (the follower box is centered on `py`, not on `py + hy`).
 */
export function rainWorldY(playerY: number, dropY: number): number {
  return playerY + dropY;
}

/**
 * Build the crossed-strip streak geometry: two perpendicular 1×1 quads
 * sharing the Y axis (visible from all yaw angles), 8 vertices / 4
 * triangles, normals unnecessary (`meshBasicMaterial`). Returns a plain
 * `{ positions, indices }` spec so the test needs no three.js.
 */
export function crossedStripSpec(): {
  positions: number[];
  indices: number[];
} {
  // Quad A in the XY plane, quad B in the ZY plane; unit size, centered.
  //        3─────2          7─────6
  //        │  A  │          │  B  │
  //        0─────1          4─────5
  const positions = [
    -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, // A (XY)
    0, -0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0, 0.5, -0.5, // B (ZY)
  ];
  const indices = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
  return { positions, indices };
}

/** Triangle count of the crossed strip (4 tris per drop). */
export function crossedStripTriCount(): number {
  return crossedStripSpec().indices.length / 3;
}
