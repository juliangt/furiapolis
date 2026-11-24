/**
 * Pure La Balanza system — SPEC 05 §4.
 *
 * Zero three.js / React / Rapier imports; rules only, state held by callers
 * (`balanceStore`). Config values come from
 * `core/config/balance.config.ts`. All functions are pure: they take
 * explicit inputs and return explicit results, never mutating arguments.
 *
 * Domain (SPEC 05 §4.1): at the end of each level the Main Distribution
 * Valve records ONE irreversible decision (RF-044) `balance[n] =
 * 'cristal' | 'hierro'` for n = 1..8. Decision n bends the parameters of
 * level n+1 through the effect matrix; levels with no prior decision stay
 * neutral. After the 8 decisions the ending resolves per §4.3.
 */

import {
  BALANCE_CONFIG,
  type BalanceEffectParamId,
  type BalanceEnding,
  type BalanceSide,
} from '../config';

// ---------------------------------------------------------------------------
// Decision recording (SPEC 05 §4.1)
// ---------------------------------------------------------------------------

/**
 * Append one decision, returning a NEW array. `n` (1-based, derived from
 * the current length) must be within 1..8 — the 8 campaign decisions are
 * fixed; a 9th is a caller bug and throws. Irreversibility (RF-044) is a
 * store concern: the pure layer simply never exposes removal.
 */
export function recordBalanceDecision(
  decisions: readonly BalanceSide[],
  side: BalanceSide,
): BalanceSide[] {
  if (decisions.length >= BALANCE_CONFIG.totalDecisions) {
    throw new Error(
      `Balance: cannot record more than ${BALANCE_CONFIG.totalDecisions} decisions`,
    );
  }
  return [...decisions, side];
}

/** Current 1-based decision index n (next slot in the `balance[n]` registry). */
export function balanceDecisionIndex(decisions: readonly BalanceSide[]): number {
  return decisions.length + 1;
}

/** Cristal decision count. */
export function countCristal(decisions: readonly BalanceSide[]): number {
  return decisions.filter((side) => side === 'cristal').length;
}

/** Hierro decision count. */
export function countHierro(decisions: readonly BalanceSide[]): number {
  return decisions.length - countCristal(decisions);
}

/**
 * Running tally for the decision screen / final summary (SPEC 05 §5:
 * "2 Cristal · 1 Hierro").
 */
export function balanceTally(decisions: readonly BalanceSide[]): {
  cristal: number;
  hierro: number;
} {
  return { cristal: countCristal(decisions), hierro: countHierro(decisions) };
}

// ---------------------------------------------------------------------------
// Ending computation (SPEC 05 §4.3)
// ---------------------------------------------------------------------------

/**
 * Resolve the ending. Returns `null` before all 8 decisions are in
 * (resolution happens at boss defeat). With exactly 8 decisions the totals
 * MUST be 4/4 (mediador) or a strict majority ≥5 on one side — any other
 * totals are arithmetically impossible, so a violation throws (data
 * corruption guard, e.g. a tampered save).
 */
export function computeBalanceEnding(
  decisions: readonly BalanceSide[],
): BalanceEnding | null {
  if (decisions.length < BALANCE_CONFIG.totalDecisions) return null;
  const { cristal, hierro } = balanceTally(decisions);
  if (cristal === BALANCE_CONFIG.mediadorSplit && hierro === BALANCE_CONFIG.mediadorSplit) {
    return 'mediador';
  }
  if (cristal >= BALANCE_CONFIG.majorityThreshold) return 'torre-cristal';
  if (hierro >= BALANCE_CONFIG.majorityThreshold) return 'subsuelo-hierro';
  throw new Error(
    `Balance: impossible totals after ${decisions.length} decisions (${cristal} cristal / ${hierro} hierro)`,
  );
}

// ---------------------------------------------------------------------------
// Effect matrix application (SPEC 05 §4.2)
// ---------------------------------------------------------------------------

/**
 * Effect set for a level: the resolved value per matrix parameter
 * (multiplier for `scale` entries, delta for `add` entries). Neutral
 * (identity) when the level has no prior decision.
 *
 * Decision n (made at the end of level n) affects level n+1, so level
 * `levelIndex` (1-based) is shaped by decision n = levelIndex − 1, i.e.
 * array slot `levelIndex − 2`. Levels 1 (and any index with no recorded
 * decision) get the neutral set.
 */
export function balanceEffectsForLevel(
  decisions: readonly BalanceSide[],
  levelIndex: number,
): Record<BalanceEffectParamId, number> {
  const effects = { ...BALANCE_CONFIG.neutralEffects };
  const slot = levelIndex - 2; // decision n = levelIndex − 1, slot n − 1.
  if (slot < 0 || slot >= decisions.length) return effects;
  const side = decisions[slot];
  for (const id of BALANCE_CONFIG.effectParamIds) {
    const entry = BALANCE_CONFIG.effectMatrix[id];
    effects[id] = side === 'cristal' ? entry.cristal : entry.hierro;
  }
  return effects;
}

/**
 * Effect-set PREVIEW for the valve's consequence step (RF-104, SPEC 11 §3):
 * what `balanceEffectsForLevel(decisions + [side], decisions.length + 2)`
 * would resolve to if `side` were confirmed as the NEXT decision. Neutral
 * when the registry is full (the decision would be rejected anyway).
 */
export function previewBalanceEffects(
  decisions: readonly BalanceSide[],
  side: BalanceSide,
): Record<BalanceEffectParamId, number> {
  const effects = { ...BALANCE_CONFIG.neutralEffects };
  if (decisions.length >= BALANCE_CONFIG.totalDecisions) return effects;
  for (const id of BALANCE_CONFIG.effectParamIds) {
    const entry = BALANCE_CONFIG.effectMatrix[id];
    effects[id] = side === 'cristal' ? entry.cristal : entry.hierro;
  }
  return effects;
}

/**
 * Apply the effect set to the next level's base parameters, returning NEW
 * values: `scale` entries multiply, `add` entries add. Keys not present in
 * the base object are ignored; the base object is never mutated.
 */
export function applyBalanceEffects(
  base: Partial<Record<BalanceEffectParamId, number>>,
  effects: Readonly<Record<BalanceEffectParamId, number>>,
): Partial<Record<BalanceEffectParamId, number>> {
  const result: Partial<Record<BalanceEffectParamId, number>> = {};
  for (const [id, value] of Object.entries(base) as [BalanceEffectParamId, number][]) {
    const entry = BALANCE_CONFIG.effectMatrix[id];
    if (!entry) continue; // Defensive: unknown param ids are ignored, never crash.
    result[id] = entry.kind === 'add' ? value + effects[id] : value * effects[id];
  }
  return result;
}

// ---------------------------------------------------------------------------
// Gameplay consumer scales (SPEC 05 §4.2 application, E08 part 5)
// ---------------------------------------------------------------------------

/**
 * Per-consumer scale factors derived from a resolved effect set. This is the
 * SINGLE mapping from matrix parameters to the gameplay/visual consumers a
 * level can have today; scene code multiplies its base values by these
 * factors and never re-implements the matrix.
 *
 * Interim notes (until the E09/E13 enemies and level-02+ land):
 * - `watcher-patrols` / `turrets` have no consumers yet (they only scale
 *   spawn-list activation, SPEC 05 §4.2) — deliberately absent here.
 * - `steam-leaks` is a COUNT multiplier by spec; until level data defines
 *   actual leak counts, its consumers are the steam presence proxies:
 *   fog/steam density, the steam hazard's ON window and lamp emissive
 *   vigor ("las fugas de vapor arderán con más presión").
 * - `timer-window` applies to every timed window a consumer exposes (today:
 *   carrier dwell windows and puzzle countdown cycles — PUZ-02-C's master
 *   valve scales its cycle duration at engage time, SPEC 09 §N2).
 */
export interface BalanceConsumerScales {
  /** FogExp2 density / steam presence (steam-leaks). */
  steamDensity: number;
  /** KinematicCarrier cruise + orbit speeds (platform-cycle). */
  carrierSpeed: number;
  /** Timed windows: carrier dwell etc. (timer-window). */
  timedWindow: number;
  /** Steam hazard ON-window duration (steam-leaks). */
  steamWindow: number;
  /** Decorative lamp-head emissive intensity (steam-leaks interim). */
  lampEmissive: number;
}

/**
 * Resolve the consumer scales for an effect set (pure). Neutral effects give
 * identity on every factor, so un-decided levels render byte-identical.
 */
export function balanceConsumerScales(
  effects: Readonly<Record<BalanceEffectParamId, number>>,
): BalanceConsumerScales {
  return {
    steamDensity: effects['steam-leaks'],
    carrierSpeed: effects['platform-cycle'],
    timedWindow: effects['timer-window'],
    steamWindow: effects['steam-leaks'],
    lampEmissive: effects['steam-leaks'],
  };
}

// ---------------------------------------------------------------------------
// Save serialization (SPEC 02 §4 `balance: string[]`)
// ---------------------------------------------------------------------------

/**
 * Serialize decisions for the save schema (plain side strings, order =
 * decision order). Round-trips with `restoreBalanceDecisions`.
 */
export function buildSaveBalance(decisions: readonly BalanceSide[]): string[] {
  return [...decisions];
}

/**
 * Restore decisions from a validated save. Returns `null` when the payload
 * is structurally invalid (wrong length, unknown side) so the caller can
 * discard the save — never silently truncates or coerces.
 */
export function restoreBalanceDecisions(raw: unknown): BalanceSide[] | null {
  if (!Array.isArray(raw)) return null;
  if (raw.length > BALANCE_CONFIG.totalDecisions) return null;
  const sides: BalanceSide[] = [];
  for (const entry of raw) {
    if (entry !== 'cristal' && entry !== 'hierro') return null;
    sides.push(entry);
  }
  return sides;
}
