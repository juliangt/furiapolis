import { describe, expect, it } from 'vitest';
import { garrisonTurretCount, garrisonWatcherCount } from '@/core/systems';
import { resolveGarrison04Counts } from './garrison04Counts';

/**
 * SPEC 07 §5/§6 garrison rounding for N4 (base 2 Watchers / 0 Turrets,
 * decision 3 shapes the level): watcher-patrols ×0.75 (cristal) → floor,
 * ×1.25 (hierro) → ceil; turrets add −1/+1. Counts clamp to the mounts the
 * level defines (2 routes / 1 turret mount) and never below 1 / 0.
 */
describe('garrison04 — Balanza rounding (SPEC 07 §6)', () => {
  it('rounds watchers down with cristal and keeps the max with hierro', () => {
    // Cristal: floor(2 × 0.75) = 1 (the §6 "hacia abajo").
    expect(garrisonWatcherCount(2, 0.75)).toBe(1);
    // Neutral: the exact base count.
    expect(garrisonWatcherCount(2, 1)).toBe(2);
    // Hierro: ceil(2 × 1.25) = 3, clamped to the 2 routes N4 defines (the
    // §5 counts are "el máximo que el nivel define").
    expect(garrisonWatcherCount(2, 1.25)).toBe(2);
  });

  it('never drops below 1 watcher regardless of the scale', () => {
    expect(garrisonWatcherCount(2, 0.5)).toBeGreaterThanOrEqual(1);
    expect(garrisonWatcherCount(1, 0.75)).toBe(1);
  });

  it('adds at most one turret with hierro and none with cristal', () => {
    expect(garrisonTurretCount(0, -1, 1)).toBe(0); // cristal: −1 clamps at 0
    expect(garrisonTurretCount(0, 0, 1)).toBe(0); // neutral: base 0
    expect(garrisonTurretCount(0, 1, 1)).toBe(1); // hierro: the mount fills
    expect(garrisonTurretCount(0, 1, 0)).toBe(0); // no mounts → 0 regardless
  });

  // Regression (issue #113): the garrison must be shaped by decision #3
  // (the 1-based levelIndex 4), NOT decision #2. With [cristal, cristal,
  // hierro] recorded, decision #3 (hierro) yields 2 Watchers + 1 turret;
  // the pre-fix bug read decision #2 (cristal) instead: 1 Watcher, 0
  // turrets — exactly the wrong shape this test must keep failing on.
  it('resolves the garrison from decision 3, not decision 2 (issue #113)', () => {
    expect(resolveGarrison04Counts(['cristal', 'cristal', 'hierro'])).toEqual({
      watcherCount: 2, // ceil(2 × 1.25) clamped to the 2 defined routes
      turretCount: 1, // hierro fills the single mount
    });
  });

  it('keeps the level neutral before any decision exists', () => {
    expect(resolveGarrison04Counts([])).toEqual({
      watcherCount: 2, // exact base count
      turretCount: 0, // base 0
    });
  });

  it('applies decision 3 even when only three decisions are recorded', () => {
    // Cristal decision #3: floor(2 × 0.75) = 1 watcher, 0 turrets.
    expect(resolveGarrison04Counts(['hierro', 'hierro', 'cristal'])).toEqual({
      watcherCount: 1,
      turretCount: 0,
    });
  });
});
