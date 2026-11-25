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

import {
  ENDING_SCENE_IDS,
  LEVELS,
  type BalanceEnding,
  type BalanceSide,
  type EndingSceneId,
} from '../config';
import { computeBalanceEnding } from './balance';

/**
 * One row of the post-scene summary screen (E17 part 5, SPEC 10 §4 / SPEC 05
 * §5 "resumen del cómputo"): decision n was made at level n's end valve, so
 * the row pairs the 1-based index with the manifest level that owns it and
 * the side the player confirmed. Pure derivation from the ACTUAL played run
 * (`balanceStore.decisions`, persisted as the save's `balance` field) — the
 * summary can never disagree with the run that produced the ending.
 */
export interface EndingSummaryEntry {
  /** 1-based decision number (`balance[n]`, SPEC 05 §4.1). */
  index: number;
  /** Manifest level whose valve produced the decision (decision n → level n). */
  levelId: string;
  /** Player-facing level name (already a catalog-resolved string). */
  levelName: string;
  /** Confirmed side. */
  side: BalanceSide;
}

/**
 * Build the 8-row summary of the actual played run: one entry per confirmed
 * decision, in order, mapped to its owning level. `null` before all 8
 * decisions are in (the summary screen only exists post-ending, RF-043).
 */
export function buildEndingSummary(
  decisions: readonly BalanceSide[],
): EndingSummaryEntry[] | null {
  if (decisions.length < LEVELS.length) return null;
  return decisions.map((side, i) => ({
    index: i + 1,
    levelId: LEVELS[i].id,
    levelName: LEVELS[i].name,
    side,
  }));
}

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
