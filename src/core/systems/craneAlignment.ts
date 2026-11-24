/**
 * Pure gantry-crane alignment rules — PUZ-03-B (SPEC 09 §N3, E11 issue #12).
 *
 * Zero three.js / React / Rapier imports; state held by callers (the scene
 * puzzle component). A crane is ALIGNED when its rotor has been FROZEN by an
 * accepted injection (governance scale 0) with the spin angle inside the
 * tolerance window around the target angle — the frozen deck's suspended
 * container then releases and clears the passage. Alignment persists as a
 * per-crane latch (RF-087); the puzzle solves when all cranes latch.
 */

/** Wrap an angle (rad) into [0, 2π). */
export function wrapAngle(angleRad: number): number {
  const twoPi = Math.PI * 2;
  return ((angleRad % twoPi) + twoPi) % twoPi;
}

/** Smallest absolute difference between two angles (rad, in [0, π]). */
export function angularGap(aRad: number, bRad: number): number {
  const twoPi = Math.PI * 2;
  const d = Math.abs(wrapAngle(aRad) - wrapAngle(bRad));
  return d > Math.PI ? twoPi - d : d;
}

/**
 * True when `angleRad` sits within `toleranceRad` of `targetAngleRad`
 * (wrap-aware, so ±π boundaries read correctly). The caller gates this on
 * the crane actually being governed (frozen) — spinning through the window
 * without an injection is NOT an alignment.
 */
export function isCraneAligned(angleRad: number, targetAngleRad: number, toleranceRad: number): boolean {
  return angularGap(angleRad, targetAngleRad) <= toleranceRad;
}
