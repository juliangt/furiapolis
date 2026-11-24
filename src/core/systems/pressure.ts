/**
 * Pure boiler-pressure puzzle model — SPEC 09 §N2 PUZ-02-B (E10 part 3).
 *
 * Four boilers each hold a normalized pressure (0..max, dimensionless). A
 * NORMAL-phase injection RAISES pressure; an INVERTED-phase injection LOWERS
 * it (RF-013: the receiver maps `direction` +1/−1 to pressurize/vent — the
 * Diapasón only delivers the sample with its phase). Between injections every
 * boiler LEAKS toward ambient (0) at a slow constant rate, so tuning boiler 4
 * drains boiler 1: the puzzle is only solved when all boilers sit inside the
 * stable band SIMULTANEOUSLY (no hold timer — SPEC 09 §N2 does not define
 * one; the leak itself makes "eventually" impossible).
 *
 * Zero three.js / React / Rapier imports. Time is injected (`dt`), never a
 * real timer, so everything is deterministic and unit-testable. The scene
 * component (`BoilerPressure`) applies this model each frame.
 */

/** Tunable puzzle parameters (declared per level in the level data). */
export interface PressurePuzzleConfig {
  /** Initial normalized pressure per boiler (problem layout). */
  readonly initial: readonly number[];
  /** Stable band [min, max] — a boiler inside it counts as stabilized. */
  readonly stableMin: number;
  readonly stableMax: number;
  /** Pressure delta magnitude of ONE accepted injection (signed by phase). */
  readonly injectStep: number;
  /** Passive leak toward ambient (0), pressure units per second. */
  readonly leakPerSecond: number;
  /** Hard clamp (boilers cannot exceed their rating). */
  readonly maxPressure: number;
}

/** Advance one boiler's passive leak by `dt` toward ambient (never below 0). */
export function leakPressure(pressure: number, dt: number, leakPerSecond: number): number {
  return Math.max(0, pressure - leakPerSecond * dt);
}

/**
 * Apply ONE accepted injection: `direction` +1 (normal phase) pressurizes,
 * −1 (inverted phase) vents. Clamped to [0, maxPressure].
 */
export function applyPressureInjection(
  pressure: number,
  direction: 1 | -1,
  injectStep: number,
  maxPressure: number,
): number {
  const next = pressure + direction * injectStep;
  return Math.min(maxPressure, Math.max(0, next));
}

/** True when a boiler sits inside the stable band. */
export function isPressureStable(pressure: number, stableMin: number, stableMax: number): boolean {
  return pressure >= stableMin && pressure <= stableMax;
}

/** Solved condition: ALL boilers stable SIMULTANEOUSLY (SPEC 09 §N2). */
export function isPressureSolved(
  pressures: readonly number[],
  stableMin: number,
  stableMax: number,
): boolean {
  return pressures.every((p) => isPressureStable(p, stableMin, stableMax));
}

/** Midpoint of the stable band (where a solved puzzle pins its gauges). */
export function bandCenter(stableMin: number, stableMax: number): number {
  return (stableMin + stableMax) / 2;
}
