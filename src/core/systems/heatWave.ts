/**
 * Pure heat-wave ring math (RF-070 F1 / SPEC 08 §2 + §6 rule 5).
 *
 * Zero three.js / React / Rapier imports: deterministic rules only — same
 * pattern as `hazardCycle.ts` and `carrier.ts`. The scene-side attack entity
 * (`entities/HeatWave.tsx`) advances wave instances on the GAME clock
 * (RF-137) and queries these helpers per frame; nothing here knows about
 * the scene.
 *
 * Model: an expanding annulus (ring wave) at ground level, `heightM` tall.
 * The JUMP WINDOW contract (SPEC 08 §6 rule 5) is GEOMETRIC, not timed: the
 * band width must be >= expansion speed x window seconds, so the wave takes
 * at least `jumpWindowS` to sweep across any given radius. A player who
 * jumps while the band crosses their position stays airborne (feet above
 * `heightM`) for the whole transit — that is the "generous 0.25 s window".
 */

/** Heat-wave tunables (all from `core/config/boss.config.ts`). */
export interface HeatWaveConfig {
  /** Radius (m) the wave spawns at (the core sphere footprint). */
  startRadiusM: number;
  /** Radius (m) at which the wave dissipates. */
  maxRadiusM: number;
  /** Expansion speed, m/s. */
  speedMPerS: number;
  /**
   * Fairness window (s): minimum time the band must take to cross any
   * given radius. Drives the minimum band width (see `heatWaveBandWidth`).
   */
  jumpWindowS: number;
  /** Visual/hazard band width FLOOR, m (never narrower than this). */
  minWidthM: number;
  /** Physical wave height, m — a jumping player's feet must clear this. */
  heightM: number;
}

/** Mutable per-wave instance state (owned by the scene entity). */
export interface HeatWaveState {
  /** Current leading radius, m. */
  radiusM: number;
  /** True once the wave reached `maxRadiusM` (dissipated). */
  finished: boolean;
}

/** Fresh wave at the spawn radius (inactive until the first tick). */
export function createHeatWave(cfg: HeatWaveConfig): HeatWaveState {
  return { radiusM: cfg.startRadiusM, finished: false };
}

/**
 * Band width honoring the jump-window contract (§6 rule 5): at least
 * `speed x window` (so the transit across any radius takes >= window s),
 * never narrower than the visual floor.
 */
export function heatWaveBandWidth(cfg: HeatWaveConfig): number {
  return Math.max(cfg.minWidthM, cfg.speedMPerS * cfg.jumpWindowS);
}

/** Half band width (hit-test radius tolerance). */
export function heatWaveBandHalfWidth(cfg: HeatWaveConfig): number {
  return heatWaveBandWidth(cfg) / 2;
}

/**
 * Fairness gate: a wave is jumpable iff its band transit time at any radius
 * is >= the jump window (§6 rule 5). Redundant with `heatWaveBandWidth` by
 * construction, but kept as an explicit config-validity predicate so tests
 * and dev overlays can assert the CONTRACT, not the arithmetic.
 */
export function isHeatWaveJumpable(cfg: HeatWaveConfig): boolean {
  return heatWaveBandWidth(cfg) >= cfg.speedMPerS * cfg.jumpWindowS;
}

/**
 * Advance one wave by `deltaS` (game clock). Mutates `state` in place
 * (frame-cheap, same contract as the carrier cycle); clamps tab-refocus
 * spikes in the CALLER.
 */
export function tickHeatWave(state: HeatWaveState, cfg: HeatWaveConfig, deltaS: number): void {
  if (state.finished) return;
  const radius = state.radiusM + cfg.speedMPerS * deltaS;
  state.radiusM = radius;
  if (radius >= cfg.maxRadiusM) {
    state.radiusM = cfg.maxRadiusM;
    state.finished = true;
  }
}

/** Wave active check (spawned but not yet dissipated). */
export function isHeatWaveActive(state: HeatWaveState, cfg: HeatWaveConfig): boolean {
  return !state.finished && state.radiusM > cfg.startRadiusM;
}

/**
 * Contact test for one wave against a player probe.
 *
 * `playerRadiusM` is the player's horizontal distance from the arena
 * center; `playerFeetY` the height of the feet above the ring plane. A
 * player is HIT iff the wave band overlaps their radius AND their feet are
 * below the wave height (a jump whose feet clear `heightM` for the whole
 * band transit is safe — that is the window contract in practice).
 */
export function isHeatWaveHit(
  state: HeatWaveState,
  cfg: HeatWaveConfig,
  playerRadiusM: number,
  playerFeetY: number,
): boolean {
  if (!isHeatWaveActive(state, cfg)) return false;
  if (playerFeetY >= cfg.heightM) return false;
  const half = heatWaveBandHalfWidth(cfg);
  return Math.abs(playerRadiusM - state.radiusM) <= half;
}
