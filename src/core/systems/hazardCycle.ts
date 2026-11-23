/**
 * Pure hazard on/off cycle math (RF-133, SPEC 13 §9).
 *
 * Zero three.js / React / Rapier imports: deterministic, fully unit-testable
 * rules only — same pattern as `carrier.ts`. The scene-side entity
 * (`DamageVolume`) advances its own game-clock accumulator and queries this
 * function per frame; nothing here knows about the scene.
 *
 * Cycle model: a square wave. Within each period the hazard is ACTIVE during
 * the first `onDurationS` seconds and OFF for the rest. `phaseS` shifts the
 * whole wave in time (t = phaseS is the start of the first ON window), so a
 * row of steam jets can be staggered from level data alone. `t` is the
 * caller's clock (game time, RF-137 — the cycle must freeze while paused).
 */

/** On/off cycle configuration (units: seconds; all from level data). */
export interface HazardCycleConfig {
  /** Full on+off period. Must be > 0. */
  periodS: number;
  /** Active duration within each period (default: half the period). */
  onDurationS?: number;
  /**
   * Time shift of the wave: the k-th ON window starts at
   * `phaseS + k * periodS` (default 0; may be negative — it wraps modulo
   * the period).
   */
  phaseS?: number;
}

/** Wraps any `t` into `[0, period)` without branches on sign. */
function modulo(time: number, period: number): number {
  return ((time % period) + period) % period;
}

/**
 * Is the hazard ACTIVE at absolute time `t`?
 * Boundary (t exactly at the OFF edge) counts as OFF so the first inactive
 * sample cannot bite; the active window is closed at its start (`local < on`).
 */
export function isHazardActive(config: HazardCycleConfig, t: number): boolean {
  const period = config.periodS;
  const on = config.onDurationS ?? period / 2;
  const local = modulo(t - (config.phaseS ?? 0), period);
  return local < on;
}

/**
 * Seconds until the cycle next toggles (ON→OFF while active, OFF→ON while
 * off). Useful for visuals (fade-outs timed to the cycle) and tests; pure.
 */
export function secondsToNextToggle(config: HazardCycleConfig, t: number): number {
  const period = config.periodS;
  const on = config.onDurationS ?? period / 2;
  const local = modulo(t - (config.phaseS ?? 0), period);
  return local < on ? on - local : period - local;
}
