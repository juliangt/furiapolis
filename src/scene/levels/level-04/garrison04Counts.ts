import { type BalanceSide } from '@/core/config';
import { balanceEffectsForLevel } from '@/core/systems/balance';
import { garrisonTurretCount, garrisonWatcherCount } from '@/core/systems';
import { LEVEL_04_TURRET_MOUNTS, LEVEL_04_WATCHER_ROUTES } from './level-04.data';

/**
 * N4 garrison resolution (SPEC 07 §5/§6, SPEC 05 §4.1/§4.2): pure logic
 * extracted from `Garrison04` so it is unit-testable without R3F (same
 * pattern as `scene/*Math.ts`).
 *
 * Balance indexing is 1-BASED: decision n (made at the end of level n)
 * shapes level n+1, so N4 is `levelIndex = 4` and its effects resolve from
 * decision #3 — the Válvula #3 the player took to ENTER N4 (array slot 2).
 */
export const GARRISON04_LEVEL_INDEX = 4;

export interface Garrison04Counts {
  watcherCount: number;
  turretCount: number;
}

/**
 * Resolve the N4 garrison counts from the recorded decisions. Base counts
 * are 2 Watchers + 0 Turrets (SPEC 07 §5); decision #3 rounds them per §6
 * (watcher-patrols ×0.75 floor / ×1.25 ceil, min 1; turrets −1/+1),
 * clamped to what the level defines (2 routes / 1 turret mount).
 */
export function resolveGarrison04Counts(decisions: readonly BalanceSide[]): Garrison04Counts {
  const effects = balanceEffectsForLevel(decisions, GARRISON04_LEVEL_INDEX);
  return {
    watcherCount: garrisonWatcherCount(
      LEVEL_04_WATCHER_ROUTES.length,
      effects['watcher-patrols'],
    ),
    turretCount: garrisonTurretCount(0, effects.turrets, LEVEL_04_TURRET_MOUNTS.length),
  };
}
