/**
 * Pure garrison-count helpers — SPEC 07 §5/§6 (E12 part 8, issue #13).
 *
 * The per-level base counts (§5 table: "el máximo que el nivel define") are
 * rounded by La Balanza's effect set (SPEC 05 §4.2): watcher patrols scale
 * DOWN with cristal (floor) and UP with hierro (ceil); turret counts are
 * additive. Both clamp to the mounts the level actually defines, and never
 * drop below one watcher / zero turrets.
 *
 * Zero three.js / React / Rapier imports — pure arithmetic with tests.
 */

/**
 * Watcher count over `base` routes under the `watcher-patrols` scale:
 * floor with cristal (scale < 1), ceil with hierro (scale > 1), minimum 1,
 * clamped to `base` (the level's defined maximum).
 */
export function garrisonWatcherCount(base: number, scale: number): number {
  const rounded = scale < 1 ? Math.floor(base * scale) : Math.ceil(base * scale);
  return Math.min(base, Math.max(1, rounded));
}

/**
 * Turret count: `base + delta` clamped to the mounts the level defines,
 * never negative.
 */
export function garrisonTurretCount(base: number, delta: number, mounts: number): number {
  return Math.min(mounts, Math.max(0, base + delta));
}
