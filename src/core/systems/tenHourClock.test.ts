import { describe, expect, it } from 'vitest';
import { LEVELS } from '../config/levels.config';
import {
  CLOCK_HOURS_PER_CYCLE,
  CLOCK_LAST_HOUR,
  clockCycleIsCoherent,
  clockCycleProgress,
  clockHourForLevel,
  clockPlateText,
  clockPointerAngle,
  clockTickAngles,
  isValidClockHour,
} from './tenHourClock';

describe('Ten-Hour Clock — cycle math', () => {
  it('defines a ten-hour cycle (hours 0..9)', () => {
    expect(CLOCK_HOURS_PER_CYCLE).toBe(10);
    expect(CLOCK_LAST_HOUR).toBe(9);
  });

  it('maps cycle progress linearly across the cycle', () => {
    expect(clockCycleProgress(0)).toBe(0);
    expect(clockCycleProgress(9)).toBe(1);
    expect(clockCycleProgress(3)).toBeCloseTo(1 / 3, 12);
  });

  it('clamps out-of-range hours (dial math stays total)', () => {
    expect(clockCycleProgress(-4)).toBe(0);
    expect(clockCycleProgress(15)).toBe(1);
    expect(clockCycleProgress(NaN)).toBeNaN(); // Math.min/max propagate NaN — caller passes integers
  });

  it('starts the pointer at 12 o\'clock and sweeps a full clockwise turn', () => {
    expect(clockPointerAngle(0)).toBe(-Math.PI / 2);
    // Full cycle = one complete revolution.
    expect(clockPointerAngle(9) - clockPointerAngle(0)).toBeCloseTo(Math.PI * 2, 12);
    // Half the cycle points at 6 o'clock (opposite direction on the dial).
    expect(clockPointerAngle(4.5)).toBeCloseTo(Math.PI / 2, 12);
  });

  it('emits one tick per cycle hour at the matching pointer angles', () => {
    const ticks = clockTickAngles();
    expect(ticks).toHaveLength(CLOCK_HOURS_PER_CYCLE);
    for (let hour = 0; hour < CLOCK_HOURS_PER_CYCLE; hour++) {
      expect(ticks[hour]).toBe(clockPointerAngle(hour));
    }
  });

  it('validates face values (integers 0..9)', () => {
    expect(isValidClockHour(0)).toBe(true);
    expect(isValidClockHour(9)).toBe(true);
    expect(isValidClockHour(-1)).toBe(false);
    expect(isValidClockHour(10)).toBe(false);
    expect(isValidClockHour(2.5)).toBe(false);
    expect(isValidClockHour(NaN)).toBe(false);
  });
});

describe('Ten-Hour Clock — campaign assignment (issue #134 decision A)', () => {
  it('covers ONE full cycle across the manifest: hora 0 (N1) → hora 9 (N8), never backwards', () => {
    expect(clockCycleIsCoherent()).toBe(true);
    expect(LEVELS).toHaveLength(8);
    expect(clockHourForLevel('level-01')).toBe(0);
    expect(clockHourForLevel('level-08')).toBe(9);
  });

  it('rejects incoherent synthetic manifests (guard stays honest)', () => {
    expect(clockCycleIsCoherent([])).toBe(false);
    // Doesn't START the cycle.
    expect(clockCycleIsCoherent([{ clockHour: 1 }, { clockHour: 9 }])).toBe(false);
    // Doesn't END the cycle.
    expect(clockCycleIsCoherent([{ clockHour: 0 }, { clockHour: 5 }])).toBe(false);
    // Goes backwards / repeats.
    expect(clockCycleIsCoherent([{ clockHour: 0 }, { clockHour: 4 }, { clockHour: 4 }, { clockHour: 9 }])).toBe(false);
    // Out-of-range face value.
    expect(clockCycleIsCoherent([{ clockHour: 0 }, { clockHour: 12 }])).toBe(false);
    // A minimal coherent two-beat cycle still passes.
    expect(clockCycleIsCoherent([{ clockHour: 0 }, { clockHour: 9 }])).toBe(true);
  });

  it('gives every level a distinct, strictly increasing clock value', () => {
    const hours = LEVELS.map((level) => level.clockHour);
    expect(new Set(hours).size).toBe(LEVELS.length);
    for (let i = 1; i < hours.length; i++) {
      expect(hours[i]).toBeGreaterThan(hours[i - 1]);
    }
  });

  it('throws on unknown level ids (config is compile-checked)', () => {
    expect(() => clockHourForLevel('level-99')).toThrowError(/unknown level id/);
  });
});

describe('Ten-Hour Clock — diegetic plate text (RF-109)', () => {
  it('resolves cycle faces from the catalog with the hour interpolated', () => {
    expect(clockPlateText(3)).toBe('RELOJ DE DIEZ HORAS · HORA 3 / 9');
  });

  it('resolves the recalibrated face (Mediador ending: hora 0, ciclo nuevo)', () => {
    expect(clockPlateText(9, true)).toBe('RELOJ RECALIBRADO · HORA 0 / 9 — CICLO NUEVO');
  });
});
