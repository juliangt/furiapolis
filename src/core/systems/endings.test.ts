import { describe, expect, it } from 'vitest';
import type { BalanceSide, EndingSceneId } from '../config';
import { resolveEndingSceneId } from './endings';
import { buildSaveBalance, restoreBalanceDecisions } from './balance';

const c: BalanceSide = 'cristal';
const h: BalanceSide = 'hierro';
const sides = (n: number, side: BalanceSide): BalanceSide[] => Array.from({ length: n }, () => side);

/**
 * RF-043 truth table → scene selection (SPEC 05 §4.3 / SPEC 10 §4, E17
 * part 3, issue #18). `computeBalanceEnding` is already exhaustively
 * proven against all 256 decision sequences in `balance.test.ts`; these
 * tests prove the MAPPING layer exhaustively too: every one of the 2^8
 * sequences selects exactly the scene id RF-043 mandates, with no gaps,
 * no throws and no fourth scene.
 */
describe('resolveEndingSceneId (RF-043 → scene id)', () => {
  it('returns null before all 8 decisions', () => {
    for (const n of [0, 1, 5, 7]) {
      expect(resolveEndingSceneId(sides(n, c))).toBeNull();
    }
  });

  it('exact 4/4 split → Mediador scene (both orders)', () => {
    expect(resolveEndingSceneId([c, c, c, c, h, h, h, h])).toBe('ending-mediador');
    expect(resolveEndingSceneId([h, h, h, h, c, c, c, c])).toBe('ending-mediador');
  });

  it('cristal majority 5..8 → Torre de Cristal scene', () => {
    for (const [maj, rest] of [[5, 3], [6, 2], [7, 1], [8, 0]] as const) {
      expect(resolveEndingSceneId([...sides(maj, c), ...sides(rest, h)])).toBe(
        'ending-torre-cristal',
      );
    }
  });

  it('hierro majority 5..8 → Subsuelo de Hierro scene', () => {
    for (const [maj, rest] of [[5, 3], [6, 2], [7, 1], [8, 0]] as const) {
      expect(resolveEndingSceneId([...sides(maj, h), ...sides(rest, c)])).toBe(
        'ending-subsuelo-hierro',
      );
    }
  });

  it('selects a scene for EVERY valid 8-entry sequence (256 exhaustively), agreeing with computeBalanceEnding', () => {
    const scenes = new Set<EndingSceneId>();
    for (let mask = 0; mask < 256; mask += 1) {
      const decisions = Array.from({ length: 8 }, (_, i) => ((mask & (1 << i)) !== 0 ? c : h));
      const cristal = decisions.filter((d) => d === c).length;
      const expected: EndingSceneId =
        cristal === 4 ? 'ending-mediador' : cristal >= 5 ? 'ending-torre-cristal' : 'ending-subsuelo-hierro';
      expect(resolveEndingSceneId(decisions)).toBe(expected);
      scenes.add(resolveEndingSceneId(decisions) as EndingSceneId);
    }
    // Exactly the 3 RF-043 outcomes, each reachable.
    expect(scenes).toEqual(new Set<EndingSceneId>([
      'ending-mediador',
      'ending-torre-cristal',
      'ending-subsuelo-hierro',
    ]));
  });

  it('save round-trip preserves the selected scene (sequence persistence to the ending flow)', () => {
    for (const decisions of [
      [c, c, c, c, h, h, h, h],
      [c, c, c, c, c, h, h, h],
      [h, h, h, h, h, c, c, c],
      [c, c, c, c, h, h, h] as BalanceSide[], // 7 — still in campaign
    ]) {
      const restored = restoreBalanceDecisions(buildSaveBalance(decisions));
      expect(restored).toEqual(decisions);
      expect(resolveEndingSceneId(restored as BalanceSide[])).toBe(
        resolveEndingSceneId(decisions),
      );
    }
  });
});
