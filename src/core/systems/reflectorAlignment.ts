
/**
 * Reflector ALIGNMENT rules (E13 part 4, issue #14 — PUZ-05-A, SPEC 09 §N5).
 * Pure data + math — no three.js / React / stores (pattern of
 * `reflectorFocus.ts`); the scene consumer is `scene/levels/level-05/
 * Puzzle05A.tsx` and the latch lives in the save registry (RF-087).
 *
 * PUZ-05-A: the avenue's three surveillance reflectors park aiming ACROSS
 * the avenue (the crossing lane lit — detection condition 3 passes there).
 * Injecting MEDIA into each zone's governance receiver rotates the rotor
 * (`stepReflectorRotor`); each reflector has a level-data SHADOW yaw (±90°
 * off its parked aim — the beam sweeps ALONG the avenue and the crossing
 * lane goes dark). The puzzle solves when ALL THREE rotors park within
 * tolerance of their shadow yaw, in ANY order (zones are independent).
 */

/**
 * Wrapped angular distance between two yaws into [0, π] — the rotor yaw
 * wraps into [-π, π) (`stepReflectorRotor`), so comparisons must NOT be
 * plain subtraction across the ±π seam.
 */
export function angularDistanceRad(a: number, b: number): number {
  const wrapped = ((a - b + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return Math.abs(wrapped);
}

/**
 * Rotor yaw recovered from a registered focus direction: the inverse of
 * `reflectorAimDirection`'s yaw component (`atan2(sin·cosP, cos·cosP)` —
 * the pitch factor cancels on the XZ plane). Lets the puzzle read the LIVE
 * aim straight from the reflector registry without a second state channel.
 */
export function reflectorYawFromDirection(direction: readonly number[]): number {
  const wrapped = Math.atan2(direction[0], direction[2]);
  return wrapped === Math.PI ? Math.PI : wrapped;
}

/**
 * Whether one rotor parks within `toleranceRad` of its shadow yaw (the
 * per-reflector "aligned" read that drives the zone indicator).
 */
export function reflectorIsAligned(
  yawRad: number,
  shadowYawRad: number,
  toleranceRad: number,
): boolean {
  return angularDistanceRad(yawRad, shadowYawRad) <= toleranceRad;
}
