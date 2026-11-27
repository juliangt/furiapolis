import { describe, expect, it } from 'vitest';
import { shadowBudgetAction } from './schematicShadowBudget';

describe('shadowBudgetAction (issue #199 draw-call budget)', () => {
  it('freezes once when the mix saturates at 1', () => {
    expect(shadowBudgetAction(1, false)).toBe('freeze');
  });

  it('does not re-freeze while frozen and saturated', () => {
    expect(shadowBudgetAction(1, true)).toBeNull();
  });

  it('does nothing below saturation when not frozen', () => {
    expect(shadowBudgetAction(0, false)).toBeNull();
    expect(shadowBudgetAction(0.5, false)).toBeNull();
    expect(shadowBudgetAction(0.999, false)).toBeNull();
  });

  it('resumes exactly once when the mix drops below 1 while frozen', () => {
    expect(shadowBudgetAction(0.999, true)).toBe('resume');
    expect(shadowBudgetAction(0, true)).toBe('resume');
  });

  it('does not re-resume after resuming', () => {
    expect(shadowBudgetAction(0.5, false)).toBeNull();
    expect(shadowBudgetAction(0, false)).toBeNull();
  });

  it('follows a full on/off cycle with exactly one freeze and one resume', () => {
    const steps = [0, 0.3, 0.7, 1, 1, 1, 0.8, 0.2, 0];
    let frozen = false;
    const actions = steps.map((mix) => {
      const action = shadowBudgetAction(mix, frozen);
      if (action === 'freeze') frozen = true;
      if (action === 'resume') frozen = false;
      return action;
    });
    expect(actions.filter((a) => a === 'freeze')).toHaveLength(1);
    expect(actions.filter((a) => a === 'resume')).toHaveLength(1);
    expect(actions).toEqual([null, null, null, 'freeze', null, null, 'resume', null, null]);
  });

  it('handles mid-ramp reversal: freeze then immediate resume', () => {
    let frozen = false;
    const a1 = shadowBudgetAction(1, frozen);
    frozen = a1 === 'freeze';
    const a2 = shadowBudgetAction(0.5, frozen);
    frozen = false; // 'resume' clears the frozen flag.
    expect([a1, a2, shadowBudgetAction(1, frozen)]).toEqual(['freeze', 'resume', 'freeze']);
  });
});
