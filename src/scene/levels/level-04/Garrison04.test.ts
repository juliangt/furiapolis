import { describe, expect, it } from 'vitest';
import { garrisonTurretCount, garrisonWatcherCount } from '@/core/systems';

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
});
