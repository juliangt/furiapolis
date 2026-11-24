import { describe, expect, it } from 'vitest';
import {
  BALANCE_CONFIG,
  BALANCE_NEUTRAL_EFFECTS,
  type BalanceSide,
} from '../config';
import {
  applyBalanceEffects,
  balanceConsumerScales,
  balanceDecisionIndex,
  balanceEffectsForLevel,
  balanceTally,
  buildSaveBalance,
  computeBalanceEnding,
  countCristal,
  countHierro,
  previewBalanceEffects,
  recordBalanceDecision,
  restoreBalanceDecisions,
} from './balance';

const c = 'cristal' as const;
const h = 'hierro' as const;

const sides = (n: number, first: BalanceSide): BalanceSide[] =>
  Array.from({ length: n }, () => first);

// ---------------------------------------------------------------------------
// Decision recording (SPEC 05 §4.1)
// ---------------------------------------------------------------------------

describe('recordBalanceDecision', () => {
  it('appends a decision without mutating the input', () => {
    const before: BalanceSide[] = [c];
    const next = recordBalanceDecision(before, h);
    expect(next).toEqual([c, h]);
    expect(before).toEqual([c]);
  });

  it('accepts the 8th decision but throws on a 9th (campaign is 8)', () => {
    let decisions: BalanceSide[] = [];
    for (let i = 0; i < BALANCE_CONFIG.totalDecisions; i += 1) {
      decisions = recordBalanceDecision(decisions, i % 2 === 0 ? c : h);
    }
    expect(decisions).toHaveLength(8);
    expect(() => recordBalanceDecision(decisions, c)).toThrow();
  });
});

describe('balanceDecisionIndex', () => {
  it('returns 1-based n for the next slot', () => {
    expect(balanceDecisionIndex([])).toBe(1);
    expect(balanceDecisionIndex([c, h, c])).toBe(4);
  });
});

describe('tally', () => {
  it('counts each side (SPEC 05 §5 "2 Cristal · 1 Hierro")', () => {
    expect(balanceTally([c, c, h])).toEqual({ cristal: 2, hierro: 1 });
    expect(countCristal([])).toBe(0);
    expect(countHierro([h, h])).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// Ending truth table (SPEC 05 §4.3)
// ---------------------------------------------------------------------------

describe('computeBalanceEnding', () => {
  it('returns null before all 8 decisions', () => {
    for (const n of [0, 1, 5, 7]) {
      expect(computeBalanceEnding(sides(n, c))).toBeNull();
    }
  });

  it('4/4 split → mediador', () => {
    expect(computeBalanceEnding([c, c, c, c, h, h, h, h])).toBe('mediador');
    expect(computeBalanceEnding([h, h, h, h, c, c, c, c])).toBe('mediador');
  });

  it('strict cristal majority → torre-cristal (5-3, 6-2, 7-1, 8-0)', () => {
    const withMajority = (majority: number, rest: number, side: BalanceSide) => [
      ...sides(majority, side),
      ...sides(rest, side === c ? h : c),
    ];
    for (const [maj, rest] of [[5, 3], [6, 2], [7, 1], [8, 0]] as const) {
      expect(computeBalanceEnding(withMajority(maj, rest, c))).toBe('torre-cristal');
    }
  });

  it('strict hierro majority → subsuelo-hierro (5-3, 6-2, 7-1, 8-0)', () => {
    const withMajority = (majority: number, rest: number, side: BalanceSide) => [
      ...sides(majority, side),
      ...sides(rest, side === c ? h : c),
    ];
    for (const [maj, rest] of [[5, 3], [6, 2], [7, 1], [8, 0]] as const) {
      expect(computeBalanceEnding(withMajority(maj, rest, h))).toBe('subsuelo-hierro');
    }
  });

  it('resolves EVERY valid 8-entry array (256 splits exhaustively)', () => {
    // With valid sides, impossible totals cannot be constructed — the throw
    // guards corrupted/tampered registries. Exhaustively prove the truth
    // table covers all 2^8 arrays without gaps or throws.
    const endings = new Set<string>();
    for (let mask = 0; mask < 256; mask += 1) {
      const decisions = Array.from({ length: 8 }, (_, i) =>
        (mask & (1 << i)) !== 0 ? c : h,
      );
      const ending = computeBalanceEnding(decisions);
      expect(ending).not.toBeNull();
      endings.add(ending as string);
    }
    expect([...endings].sort()).toEqual(['mediador', 'subsuelo-hierro', 'torre-cristal']);
  });
});

// ---------------------------------------------------------------------------
// Effect matrix (SPEC 05 §4.2)
// ---------------------------------------------------------------------------

describe('balanceEffectsForLevel', () => {
  it('neutral set when there is no prior decision (level 1 / campaign start)', () => {
    expect(balanceEffectsForLevel([], 1)).toEqual(BALANCE_NEUTRAL_EFFECTS);
    expect(balanceEffectsForLevel([c], 1)).toEqual(BALANCE_NEUTRAL_EFFECTS); // decision 1 shapes level 2, not 1
  });

  it('decision n shapes level n+1 with the cristal column', () => {
    expect(balanceEffectsForLevel([c], 2)).toEqual({
      'watcher-patrols': 0.75,
      turrets: -1,
      'steam-leaks': 1.25,
      'platform-cycle': 1.15,
      'timer-window': 0.9,
    });
  });

  it('decision n shapes level n+1 with the hierro column', () => {
    expect(balanceEffectsForLevel([h], 2)).toEqual({
      'watcher-patrols': 1.25,
      turrets: 1,
      'steam-leaks': 0.75,
      'platform-cycle': 0.85,
      'timer-window': 1.1,
    });
  });

  it('each level is shaped only by ITS prior decision (no stacking)', () => {
    const decisions: BalanceSide[] = [c, h, c];
    expect(balanceEffectsForLevel(decisions, 2)['watcher-patrols']).toBe(0.75);
    expect(balanceEffectsForLevel(decisions, 3)['watcher-patrols']).toBe(1.25);
    expect(balanceEffectsForLevel(decisions, 4)['watcher-patrols']).toBe(0.75);
    expect(balanceEffectsForLevel(decisions, 5)).toEqual(BALANCE_NEUTRAL_EFFECTS);
  });
});

describe('applyBalanceEffects', () => {
  it('scales multiplicatively and adds additively', () => {
    const base = {
      'watcher-patrols': 4,
      turrets: 3,
      'steam-leaks': 8,
      'platform-cycle': 10,
      'timer-window': 20,
    };
    expect(applyBalanceEffects(base, balanceEffectsForLevel([c], 2))).toEqual({
      'watcher-patrols': 3,
      turrets: 2,
      'steam-leaks': 10,
      'platform-cycle': 11.5,
      'timer-window': 18,
    });
    expect(applyBalanceEffects(base, balanceEffectsForLevel([h], 2))).toEqual({
      'watcher-patrols': 5,
      turrets: 4,
      'steam-leaks': 6,
      'platform-cycle': 8.5,
      'timer-window': 22,
    });
  });

  it('neutral effects leave the base parameters untouched', () => {
    const base = { 'watcher-patrols': 4, turrets: 3, 'timer-window': 20 };
    expect(applyBalanceEffects(base, BALANCE_NEUTRAL_EFFECTS)).toEqual(base);
  });

  it('does not mutate the base object', () => {
    const base = { 'watcher-patrols': 4 };
    applyBalanceEffects(base, balanceEffectsForLevel([c], 2));
    expect(base['watcher-patrols']).toBe(4);
  });
});

// ---------------------------------------------------------------------------
// Save round-trip (SPEC 02 §4 `balance: string[]`)
// ---------------------------------------------------------------------------

describe('balance save round-trip', () => {
  it('serializes and restores verbatim', () => {
    const decisions: BalanceSide[] = [c, h, h];
    expect(restoreBalanceDecisions(buildSaveBalance(decisions))).toEqual(decisions);
  });

  it('rejects corrupt payloads', () => {
    expect(restoreBalanceDecisions(['cristal', 'plata'])).toBeNull();
    expect(restoreBalanceDecisions('cristal')).toBeNull();
    expect(restoreBalanceDecisions(Array(9).fill(c))).toBeNull();
    expect(restoreBalanceDecisions([])).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Effect-matrix preview (RF-104 consequence step, E08 part 4)
// ---------------------------------------------------------------------------

describe('previewBalanceEffects', () => {
  it('returns the chosen side matrix column for the NEXT decision', () => {
    const expected = {
      'watcher-patrols': 0.75,
      turrets: -1,
      'steam-leaks': 1.25,
      'platform-cycle': 1.15,
      'timer-window': 0.9,
    };
    expect(previewBalanceEffects([], c)).toEqual(expected);
    expected['watcher-patrols'] = 1.25;
    expected.turrets = 1;
    expected['steam-leaks'] = 0.75;
    expected['platform-cycle'] = 0.85;
    expected['timer-window'] = 1.1;
    expect(previewBalanceEffects([], h)).toEqual(expected);
  });

  it('previews the next slot, independent of already recorded decisions', () => {
    // Existing decisions do not change the NEXT decision's column.
    expect(previewBalanceEffects([h, h], c)).toEqual(previewBalanceEffects([], c));
  });

  it('is neutral when the registry is full (the decision would be rejected)', () => {
    expect(previewBalanceEffects(sides(BALANCE_CONFIG.totalDecisions, c), h)).toEqual(
      BALANCE_NEUTRAL_EFFECTS,
    );
  });
});

// ---------------------------------------------------------------------------
// Gameplay consumer scales (SPEC 05 §4.2 application, E08 part 5)
// ---------------------------------------------------------------------------

describe('balanceConsumerScales', () => {
  it('is identity on every factor for the neutral effect set', () => {
    expect(balanceConsumerScales(BALANCE_NEUTRAL_EFFECTS)).toEqual({
      steamDensity: 1,
      carrierSpeed: 1,
      timedWindow: 1,
      steamWindow: 1,
      lampEmissive: 1,
    });
  });

  it('maps each matrix parameter to its documented consumer factor', () => {
    const cristal = balanceConsumerScales(
      balanceEffectsForLevel([c], 2), // decision 1 (cristal) shapes level 2
    );
    expect(cristal.steamDensity).toBeCloseTo(1.25);
    expect(cristal.carrierSpeed).toBeCloseTo(1.15);
    expect(cristal.timedWindow).toBeCloseTo(0.9);
    expect(cristal.steamWindow).toBeCloseTo(1.25);
    expect(cristal.lampEmissive).toBeCloseTo(1.25);

    const hierro = balanceConsumerScales(balanceEffectsForLevel([h], 2));
    expect(hierro.steamDensity).toBeCloseTo(0.75);
    expect(hierro.carrierSpeed).toBeCloseTo(0.85);
    expect(hierro.timedWindow).toBeCloseTo(1.1);
  });
});
