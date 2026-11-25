/**
 * Pure ending→scene mapping — RF-043, SPEC 05 §4.3, SPEC 10 §4 (E17 part 3,
 * issue #18).
 *
 * Thin composition over `core/systems/balance.ts`: the Balanza computation
 * resolves the ending, this module maps it to the ending scene id the
 * EndingDirector (scene layer) selects and hands to the Part 4 scene
 * renderer. Zero three.js / React imports; deterministic and pure so the
 * RF-043 truth table can be proven exhaustively (256 sequences).
 */

import { ENDING_SCENE_IDS, type BalanceEnding, type EndingSceneId, type BalanceSide } from '../config';
import { computeBalanceEnding } from './balance';

/**
 * Resolve the ending scene id for a decision sequence: `null` before all 8
 * decisions are in (resolution happens at boss defeat, `boss:defeated` /
 * Armonía Cero — RF-043), otherwise exactly one of the 3 scene ids.
 * Deterministic: a persisted sequence always re-resolves to the same scene.
 */
export function resolveEndingSceneId(
  decisions: readonly BalanceSide[],
): EndingSceneId | null {
  const ending: BalanceEnding | null = computeBalanceEnding(decisions);
  return ending === null ? null : ENDING_SCENE_IDS[ending];
}
