/**
 * Pure dome-reflector blind rules (issue #129 — SPEC 08 §3 / GDD §8
 * "cegar a los autómatas manipulando los reflectores de la cúpula").
 *
 * Zero three.js / React / Rapier imports: deterministic, fully
 * unit-testable rules only — same pattern as `bossPhases.ts`. The
 * orchestration store (`core/store/bossStore.ts`) holds the flare timers
 * and calls these helpers from its `tick` / injection actions; nothing
 * here knows about Zustand or the scene.
 */

/**
 * Step every reflector flare countdown by `deltaS` (clamped at 0 — a
 * burned-out reflector stays out until re-injected). Pure: returns a NEW
 * array, never mutates the store's.
 */
export function stepReflectorFlares(flaresS: readonly number[], deltaS: number): number[] {
  return flaresS.map((flareS) => Math.max(0, flareS - deltaS));
}

/**
 * Register an injection into reflector `index`: its flare re-arms to the
 * FULL `durationS` (re-injection refreshes the window, never stacks).
 * Throws on an out-of-range index — a config/mounting error, not gameplay.
 * Pure.
 */
export function lightReflector(
  flaresS: readonly number[],
  index: number,
  durationS: number,
): number[] {
  if (index < 0 || index >= flaresS.length) {
    throw new Error(`Unknown reflector index: ${index}`);
  }
  const next = [...flaresS];
  next[index] = durationS;
  return next;
}

/**
 * True while AT LEAST `requiredLit` reflectors flare simultaneously —
 * that is the condition under which ALL THREE watchers are blinded
 * (SPEC 08 §3: "cegar a los autómatas"). Pure.
 */
export function areWatchersBlinded(
  flaresS: readonly number[],
  requiredLit: number,
): boolean {
  return flaresS.filter((flareS) => flareS > 0).length >= requiredLit;
}
