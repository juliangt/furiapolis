import { describe, expect, it } from 'vitest';
import { BALANCE_CONFIG } from '@/core/config';
import { arenaGateOpensOnDecision, arenaGateStartsOpen } from './arenaGateRules';

describe('arenaGate08 rules (issue #112)', () => {
  it('opens only on the FINAL decision (1-based index 8)', () => {
    expect(arenaGateOpensOnDecision(BALANCE_CONFIG.totalDecisions)).toBe(true);
    for (let i = 1; i < BALANCE_CONFIG.totalDecisions; i++) {
      expect(arenaGateOpensOnDecision(i)).toBe(false);
    }
    // Out-of-domain indices never open (the store rejects confirms past 8).
    expect(arenaGateOpensOnDecision(0)).toBe(false);
    expect(arenaGateOpensOnDecision(BALANCE_CONFIG.totalDecisions + 1)).toBe(false);
  });

  it('mounts open only when the save already carries all 8 decisions', () => {
    expect(arenaGateStartsOpen(BALANCE_CONFIG.totalDecisions)).toBe(true);
    expect(arenaGateStartsOpen(BALANCE_CONFIG.totalDecisions + 2)).toBe(true);
    for (const count of [0, 1, 7]) {
      expect(arenaGateStartsOpen(count)).toBe(false);
    }
  });
});
