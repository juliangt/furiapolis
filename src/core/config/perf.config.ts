/**
 * Render budgets (issue #47 phase 3): draw-call ceilings checked by the
 * dev-only tooling (`DebugPanel` display + `?perf=1` probe warning).
 *
 * History of the N1 budget (dev build, 1280x720, main+shadow pass):
 *   - pre-#47: 12,252 draw calls (every kit piece a separate mesh);
 *   - phase 2 (kit instancing): 1,607;
 *   - phase 3 (mechanism static merge): 988 (see
 *     docs/plan/issue-47-phase-1-render-breakdown.md for the method).
 *
 * Why NOT the aspirational < 600 discussed in the issue: after phase 3 the
 * mechanism entities cost only ~64 meshes (coil 238→21, turbine 210→20,
 * station 170→10, valve →10, floodgate →3). The remaining bulk is the ~524
 * kit `InstancedMesh`es from phase 2 (one per asset sub-mesh; each draws in
 * the main pass AND the shadow pass). Getting under 600 requires merging
 * kit sub-mesh geometry per asset (phase 4), not entity work.
 *
 * The budget is a REGRESSION tripwire, not a target: dev-only code compares
 * the sampled per-frame `renderer.info.render.calls` against it and warns /
 * shows an over-budget flag in the DebugPanel. Production builds strip the
 * checks (they never read this config at runtime).
 */

/** Per-level draw-call budgets; the global default covers unlisted levels. */
export const RENDER_BUDGET_CONFIG = {
  /** Fallback budget for levels without an explicit entry. */
  defaultMaxDrawCalls: 1200,
  /**
   * Measured per level after issue #47 phase 3 (see doc above). N2–N5
   * measured at the spawn view during the integration pass (dev build,
   * 1280×720, main+shadow pass); budgets add ~6–13% headroom over the
   * measured value. Other views may sit a bit higher — the budget is a
   * tripwire, not a target.
   */
  perLevel: {
    // Issue #21 part 1 audit (dev build 1280x720, entry-gate/gameplay spawn
    // view, main+shadow pass; deco per view ≤ 5, RF-123 budget < 50 met on
    // every level): all eight levels measured far below the 1,500 goal.
    // Budgets tightened where the old tripwire allowed > 1,500 draws
    // (N2/N3) and an explicit arena entry added (previously the global
    // default). Historic pre-#47 / #47 / #67 numbers kept in the comments
    // below for regression context.
    'level-01': 1100, // measured 988 at spawn (issue #47); #21 audit: 466
    'level-02': 1400, // was 1750 (measured 1613 pre-rework); #21 audit: 821
    'level-03': 1400, // was 1750 (measured 1611 pre-rework); #21 audit: 406
    'level-04': 1350, // measured 1251 at spawn
    'level-05': 700, // measured 616 at spawn
    // Issue #67: re-measured after batching the level's rigid props
    // (`mergeStaticExcept` on box-seat/stage-rig/resonator) and the
    // reveal-layer ghost merge — 233 at the spawn view, 365 with Visión
    // Esquemática ON (previously 785 / ~969, the ON state tripping the
    // 900 budget). Dev build 1280x720, main+shadow(+Normal) pass.
    'level-06': 900,
    // E15 part 6: measured across the whole ascent — 263 at the course-entry
    // spawn view and 314 at the busiest view (PUZ-07-C corridor, 4 swarms +
    // rods + coils active; lab with 3 setback Watchers measured 293). Budget
    // anchors to the busiest view + ~11% headroom (issue #47 convention).
    'level-07': 350, // #21 audit: 26 at spawn
    // Issue #21 part 1: explicit entry (previously the 1200 global default).
    // Measured across boss phases 1–3 after entering the arena — 1042 / 1160
    // / 1059 (phase 2 busiest, Moloch rings + N8 props). Budget anchors to
    // the busiest phase + ~16% headroom.
    'level-08': 1350,
  } as Record<string, number>,
} as const;

/** Budget for a level id (explicit entry or the global default). */
export function renderBudgetForLevel(levelId: string | undefined): number {
  if (levelId && RENDER_BUDGET_CONFIG.perLevel[levelId] !== undefined) {
    return RENDER_BUDGET_CONFIG.perLevel[levelId];
  }
  return RENDER_BUDGET_CONFIG.defaultMaxDrawCalls;
}
