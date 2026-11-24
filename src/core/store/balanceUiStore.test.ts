import { beforeEach, describe, expect, it } from 'vitest';
import { useBalanceStore } from './balanceStore';
import { useBalanceUiStore } from './balanceUiStore';

/**
 * La Balanza overlay flow (E08 part 4, RF-104): step machine + delegation
 * to the irreversible `balanceStore` registry. The decision rules themselves
 * are covered by `balanceStore.test.ts` / `balance.test.ts`; here we pin the
 * UI contract: 2 steps, back undoes only the STEP, confirm is final and
 * closes, a decided slot never reopens.
 */

describe('balanceUiStore', () => {
  beforeEach(() => {
    useBalanceStore.getState().reset();
    useBalanceUiStore.setState({
      levelId: null,
      decisionIndex: null,
      step: 'closed',
      chosen: null,
    });
  });

  it('opens into the choose step for an undecided slot', () => {
    useBalanceUiStore.getState().open('level-01', 0);
    expect(useBalanceUiStore.getState().step).toBe('choose');
    expect(useBalanceUiStore.getState().levelId).toBe('level-01');
    expect(useBalanceUiStore.getState().decisionIndex).toBe(0);
    expect(useBalanceUiStore.getState().chosen).toBeNull();
  });

  it('never opens a slot that is already decided (RF-044)', () => {
    useBalanceStore.getState().confirmDecision('cristal', 'level-01');
    useBalanceUiStore.getState().open('level-01', 0);
    expect(useBalanceUiStore.getState().step).toBe('closed');
  });

  it('choose moves choose → confirm and records the pending lever', () => {
    useBalanceUiStore.getState().open('level-01', 0);
    useBalanceUiStore.getState().choose('hierro');
    expect(useBalanceUiStore.getState().step).toBe('confirm');
    expect(useBalanceUiStore.getState().chosen).toBe('hierro');
  });

  it('back undoes the step choice but stays open (never the decision)', () => {
    useBalanceUiStore.getState().open('level-01', 0);
    useBalanceUiStore.getState().choose('cristal');
    useBalanceUiStore.getState().back();
    expect(useBalanceUiStore.getState().step).toBe('choose');
    expect(useBalanceUiStore.getState().chosen).toBeNull();
    expect(useBalanceStore.getState().decisions).toEqual([]);
  });

  it('confirm records the decision via balanceStore and closes', () => {
    useBalanceUiStore.getState().open('level-01', 0);
    useBalanceUiStore.getState().choose('hierro');
    useBalanceUiStore.getState().confirm();
    expect(useBalanceStore.getState().decisions).toEqual(['hierro']);
    expect(useBalanceUiStore.getState().step).toBe('closed');
    expect(useBalanceUiStore.getState().levelId).toBeNull();
    expect(useBalanceUiStore.getState().chosen).toBeNull();
  });

  it('confirm is a no-op outside the confirm step', () => {
    useBalanceUiStore.getState().open('level-01', 0);
    useBalanceUiStore.getState().confirm(); // still in `choose`
    expect(useBalanceStore.getState().decisions).toEqual([]);
    expect(useBalanceUiStore.getState().step).toBe('choose');
  });

  it('cancel closes without deciding', () => {
    useBalanceUiStore.getState().open('level-01', 0);
    useBalanceUiStore.getState().choose('cristal');
    useBalanceUiStore.getState().cancel();
    expect(useBalanceUiStore.getState().step).toBe('closed');
    expect(useBalanceStore.getState().decisions).toEqual([]);
  });
});
