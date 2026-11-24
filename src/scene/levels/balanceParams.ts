import { useMemo } from 'react';
import { useBalanceStore } from '@/core/store';
import {
  balanceConsumerScales,
  balanceEffectsForLevel,
  type BalanceConsumerScales,
} from '@/core/systems/balance';

/**
 * Balance-scaled gameplay params (SPEC 05 §4.2 application, E08 part 5).
 *
 * React bridge between `balanceStore` (decision registry) and the scene
 * consumers: resolves the effect set for a 1-based level index and maps it
 * to the consumer scale factors (`core/systems/balance.ts` owns the mapping
 * — this module only subscribes and memoizes). Level 1 is always neutral
 * (decision n shapes level n+1), so campaign N1 renders with identity
 * factors until level-02 exists.
 *
 * Re-renders only when the decisions array changes (array-ref selector —
 * NEVER select a fresh object here, see the BalanceMarker note in E08 part 4).
 */
export function useBalanceScaledParams(levelIndex: number): BalanceConsumerScales {
  const decisions = useBalanceStore((state) => state.decisions);
  return useMemo(
    () => balanceConsumerScales(balanceEffectsForLevel(decisions, levelIndex)),
    [decisions, levelIndex],
  );
}
