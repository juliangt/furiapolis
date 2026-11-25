/**
 * La Balanza tunables — SPEC 05 §4 (normative values). All balance numbers
 * MUST live here; the pure system (`core/systems/balance.ts`) consumes this
 * config without hardcoding values, and `balanceStore` exposes the effect
 * set for the next level.
 *
 * Pure constants; no three.js / React / Rapier dependencies (core/config
 * must stay leaf-level).
 */

/** Side of the balance a level-end decision can favor (SPEC 05 §4.1). */
export type BalanceSide = 'cristal' | 'hierro';

/**
 * Total decisions of the campaign (SPEC 05 §4.1: `balance[n]` for
 * n = 1..8, one per level end at the Main Distribution Valve).
 */
export const BALANCE_TOTAL_DECISIONS = 8;

// ---------------------------------------------------------------------------
// Effect matrix (SPEC 05 §4.2) — multipliers/additives over the NEXT level's
// parameters, resolved through this table, never through scattered ifs.
// ---------------------------------------------------------------------------

/** Identifiers of the next-level parameters the matrix can bend. */
export type BalanceEffectParamId =
  | 'watcher-patrols'
  | 'turrets'
  | 'steam-leaks'
  | 'platform-cycle'
  | 'timer-window';

/** How a matrix entry modifies a parameter value. */
export type BalanceEffectKind =
  | /** Multiplicative: new = base × value (patrols, leaks, platforms, timers). */ 'scale'
  | /** Additive: new = base + value (turret count, ±1 unit). */ 'add';

/** One matrix cell pair: effect of a cristal / hierro decision on a parameter. */
export interface BalanceEffectEntry {
  kind: BalanceEffectKind;
  /** Multiplier (scale) or delta (add) when the decision favored cristal. */
  cristal: number;
  /** Multiplier (scale) or delta (add) when the decision favored hierro. */
  hierro: number;
}

/**
 * SPEC 05 §4.2 table, verbatim:
 * - Watcher patrols: −25% cristal / +25% hierro → ×0.75 / ×1.25.
 * - Reflector turrets: −1 unit cristal / +1 unit hierro (additive).
 * - Steam leaks: +25% cristal / −25% hierro → ×1.25 / ×0.75.
 * - Platform cycle: +15% faster cristal / −15% slower hierro → ×1.15 / ×0.85.
 * - Puzzle timer window: −10% cristal / +10% hierro → ×0.9 / ×1.1.
 */
export const BALANCE_EFFECT_MATRIX: Record<BalanceEffectParamId, BalanceEffectEntry> = {
  'watcher-patrols': { kind: 'scale', cristal: 0.75, hierro: 1.25 },
  turrets: { kind: 'add', cristal: -1, hierro: 1 },
  'steam-leaks': { kind: 'scale', cristal: 1.25, hierro: 0.75 },
  'platform-cycle': { kind: 'scale', cristal: 1.15, hierro: 0.85 },
  'timer-window': { kind: 'scale', cristal: 0.9, hierro: 1.1 },
} as const;

/** All five parameter ids, in matrix order (stable iteration for tests/UI). */
export const BALANCE_EFFECT_PARAM_IDS = Object.keys(
  BALANCE_EFFECT_MATRIX,
) as BalanceEffectParamId[];

/**
 * Neutral effect set (no prior decision, SPEC 05 §4.2 "parámetros
 * neutros"): identity multipliers and zero deltas. Derived from the matrix
 * so a cell can never drift away from its neutral value.
 */
export const BALANCE_NEUTRAL_EFFECTS: Record<BalanceEffectParamId, number> = Object.fromEntries(
  BALANCE_EFFECT_PARAM_IDS.map((id) => [id, BALANCE_EFFECT_MATRIX[id].kind === 'add' ? 0 : 1]),
) as Record<BalanceEffectParamId, number>;

// ---------------------------------------------------------------------------
// Endings (SPEC 05 §4.3)
// ---------------------------------------------------------------------------

/** Ending ids resolved after the 8th decision (boss defeated). */
export type BalanceEnding = 'mediador' | 'torre-cristal' | 'subsuelo-hierro';

/**
 * Scene id selected by the EndingDirector for each ending (E17 part 3,
 * issue #18): structural ids only — the player-facing rótulo texts are
 * catalog keys (RF-109) consumed by Part 4's ending scenes. One scene per
 * RF-043 outcome; the pure mapping lives in `core/systems/endings.ts`.
 */
export type EndingSceneId = 'ending-mediador' | 'ending-torre-cristal' | 'ending-subsuelo-hierro';

/** Fixed ending → scene id correspondence (SPEC 10 §4, RF-043). */
export const ENDING_SCENE_IDS: Record<BalanceEnding, EndingSceneId> = {
  mediador: 'ending-mediador',
  'torre-cristal': 'ending-torre-cristal',
  'subsuelo-hierro': 'ending-subsuelo-hierro',
} as const;

/** Aggregate balance config, exported via the config barrel. */
export const BALANCE_CONFIG = {
  totalDecisions: BALANCE_TOTAL_DECISIONS,
  effectMatrix: BALANCE_EFFECT_MATRIX,
  effectParamIds: BALANCE_EFFECT_PARAM_IDS,
  neutralEffects: BALANCE_NEUTRAL_EFFECTS,
  /** Exact 4/4 split → Mediador ending (SPEC 05 §4.3). */
  mediadorSplit: 4,
  /** Strict majority (≥5 of 8) → the favored side's ending (SPEC 05 §4.3). */
  majorityThreshold: 5,
} as const;
