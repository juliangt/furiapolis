import { t } from '../i18n';
import { LEVELS, getLevelConfig } from '../config/levels.config';

/**
 * TEN-HOUR CLOCK (GDD §1/§6/§3/§9, issue #134 decision A). PURE module —
 * no three.js, no React.
 *
 * The city runs on the Reloj de Diez Horas (10 ticks per full cycle, hours
 * 0..9). The campaign covers ONE complete cycle: the manifest assigns each
 * level a `clockHour` that climbs from 0 (N1, deep night in the Abisal
 * vaults) to 9 (N8, the arena under Babel — the cycle's last hour). The
 * Mediador ending recalibrates the clock back to hora 0 (the "ciclo nuevo").
 *
 * Consumers:
 *  - `scene/levels/ClockSign.tsx` renders the diegetic plates (depth-plate
 *    companions at spawn + the Obelisco Cronométrico face) from this math.
 *  - the Mediador ending scene mounts a recalibrated (hora 0) face.
 */

/** Hours in one full cycle of the Reloj de Diez Horas. */
export const CLOCK_HOURS_PER_CYCLE = 10;

/** Highest clock value; the cycle wraps 9 → 0 on recalibration. */
export const CLOCK_LAST_HOUR = CLOCK_HOURS_PER_CYCLE - 1;

/**
 * Cycle progress of an hour as a 0..1 fraction (clamped — config is
 * compile-checked but the dial math must stay total for any input).
 */
export function clockCycleProgress(hour: number): number {
  const clamped = Math.min(Math.max(hour, 0), CLOCK_LAST_HOUR);
  return clamped / CLOCK_LAST_HOUR;
}

/**
 * Dial pointer angle (radians) for an hour: 12-o'clock start sweeping
 * CLOCKWISE a full turn across the cycle (screen convention — canvas y is
 * inverted, so "clockwise on screen" = positive angle here).
 */
export function clockPointerAngle(hour: number): number {
  return -Math.PI / 2 + clockCycleProgress(hour) * Math.PI * 2;
}

/** The cycle's tick angles (radians, same sweep) for the dial face. */
export function clockTickAngles(): number[] {
  return Array.from({ length: CLOCK_HOURS_PER_CYCLE }, (_, hour) => clockPointerAngle(hour));
}

/** Whether `hour` is a valid face value (0..9). */
export function isValidClockHour(hour: number): boolean {
  return Number.isInteger(hour) && hour >= 0 && hour <= CLOCK_LAST_HOUR;
}

/**
 * Diegetic plate text for a clock face (RF-109 — resolved from the catalog,
 * never a literal in scene code).
 */
export function clockPlateText(hour: number, recalibrated = false): string {
  return recalibrated ? t('clock.sign.recalibrated', { hour: 0 }) : t('clock.sign.hour', { hour });
}

/**
 * The manifest's clock value for a level id (throws on unknown ids — config
 * is compile-checked). Exposed so scene code reads the assignment through
 * this module instead of reaching into the raw definition.
 */
export function clockHourForLevel(id: string): number {
  return getLevelConfig(id).clockHour;
}

/**
 * Campaign invariant (issue #134 decision A — "one full cycle across the 8
 * levels"): every level carries a valid face value, the sequence never goes
 * backwards, and it spans the whole cycle from hora 0 (first level) to the
 * last hora 9 (final level). Exported for the regression test AND usable as
 * a cheap runtime guard.
 */
export function clockCycleIsCoherent(
  levels: ReadonlyArray<{ clockHour: number }> = LEVELS,
): boolean {
  if (levels.length === 0) return false;
  let previous = -1;
  for (const level of levels) {
    const hour = level.clockHour;
    if (!isValidClockHour(hour) || hour <= previous) return false;
    previous = hour;
  }
  return levels[0].clockHour === 0 && levels[levels.length - 1].clockHour === CLOCK_LAST_HOUR;
}
