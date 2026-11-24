import { describe, expect, it } from 'vitest';
import { garrisonTurretCount, garrisonWatcherCount } from '@/core/systems';

/**
 * SPEC 07 §5/§6 garrison rounding for N5 (base 4 Watchers / 3 Turrets —
 * the §6 worked example, decision 4 shapes the level): watcher-patrols
 * ×0.75 (cristal) → floor, ×1.25 (hierro) → ceil; turrets add −1/+1.
 * Counts clamp to the mounts the level defines (4 routes / 3 turret
 * mounts, "el máximo que el nivel define") and never below 1 / 0. The
 * first 2 turret mounts are PUZ-05-B's puzzle pair (always mounted); the
 * garrison only adds ambient mounts past them.
 */
describe('garrison05 — Balanza rounding (SPEC 07 §6)', () => {
  it('rounds the 4 watchers to the §6 example values', () => {
    // Cristal: floor(4 × 0.75) = 3 (the §6 "hacia abajo" example).
    expect(garrisonWatcherCount(4, 0.75)).toBe(3);
    // Neutral: the exact base count.
    expect(garrisonWatcherCount(4, 1)).toBe(4);
    // Hierro: ceil(4 × 1.25) = 5, clamped to the 4 routes N5 defines.
    expect(garrisonWatcherCount(4, 1.25)).toBe(4);
  });

  it('never drops below 1 watcher regardless of the scale', () => {
    expect(garrisonWatcherCount(4, 0.5)).toBeGreaterThanOrEqual(1);
    expect(garrisonWatcherCount(1, 0.75)).toBe(1);
  });

  it('rounds the 3 turrets to the §6 example values, clamped to mounts', () => {
    expect(garrisonTurretCount(3, -1, 3)).toBe(2); // cristal: the §6 example
    expect(garrisonTurretCount(3, 0, 3)).toBe(3); // neutral: base 3
    expect(garrisonTurretCount(3, 1, 3)).toBe(3); // hierro: 4 clamps at 3 mounts
    expect(garrisonTurretCount(3, 1, 0)).toBe(0); // no mounts → 0 regardless
  });

  it('leaves the PUZ-05-B puzzle pair alone and only trims ambient mounts', () => {
    const PUZZLE_TURRETS = 2;
    const mounts = 3;
    // Cristal: 2 total = exactly the puzzle pair → 0 ambient mounts.
    const cristal = garrisonTurretCount(mounts, -1, mounts) - PUZZLE_TURRETS;
    expect(cristal).toBe(0);
    // Neutral/hierro: 3 total → the 1 ambient station-approach mount lives.
    const neutral = garrisonTurretCount(mounts, 0, mounts) - PUZZLE_TURRETS;
    expect(neutral).toBe(1);
  });
});
