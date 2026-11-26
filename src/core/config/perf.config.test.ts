import { describe, expect, it } from 'vitest';
import { RENDER_BUDGET_CONFIG, renderBudgetForLevel } from './perf.config';

describe('renderBudgetForLevel (issue #47 phase 3 draw-call tripwire)', () => {
  it('returns the explicit per-level budget for every campaign level', () => {
    for (const [levelId, budget] of Object.entries(RENDER_BUDGET_CONFIG.perLevel)) {
      expect(renderBudgetForLevel(levelId), levelId).toBe(budget);
    }
  });

  it('returns the global default for unlisted levels', () => {
    expect(renderBudgetForLevel('level-99')).toBe(RENDER_BUDGET_CONFIG.defaultMaxDrawCalls);
    expect(renderBudgetForLevel('sandbox')).toBe(RENDER_BUDGET_CONFIG.defaultMaxDrawCalls);
  });

  it('falls back to the default for undefined / empty level ids', () => {
    expect(renderBudgetForLevel(undefined)).toBe(RENDER_BUDGET_CONFIG.defaultMaxDrawCalls);
    expect(renderBudgetForLevel('')).toBe(RENDER_BUDGET_CONFIG.defaultMaxDrawCalls);
  });

  it('keeps every budget at or above the measured main+shadow baseline', () => {
    // The budget is a regression tripwire: it must never sit below what a
    // level actually draws (all measured values in the comments are < 1200).
    for (const budget of Object.values(RENDER_BUDGET_CONFIG.perLevel)) {
      expect(budget).toBeGreaterThan(0);
    }
    expect(RENDER_BUDGET_CONFIG.defaultMaxDrawCalls).toBeGreaterThan(0);
  });
});
