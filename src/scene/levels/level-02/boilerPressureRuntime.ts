import {
  applyPressureInjection,
  bandCenter,
  isPressureSolved,
  isPressureStable,
  leakPressure,
  type PressurePuzzleConfig,
} from '@/core/systems/pressure';

/**
 * Scene-side runtime for PUZ-02-B (SPEC 09 §N2, E10 part 3).
 *
 * Thin stateful wrapper over the PURE pressure model
 * (`core/systems/pressure.ts`): the `BoilerPressure` component calls
 * `tick(dt)` every frame (passive leak), `applyInjection` when the inject
 * system delivers a receiver effect (direction +1 = normal phase RAISES,
 * −1 = inverted phase LOWERS, RF-013), and `checkSolved` for the all-4-
 * stable-SIMULTANEOUSLY latch. Death reset restores the initial layout;
 * a solved puzzle pins every gauge at the band center and ignores resets.
 * Kept framework-free (no three.js / React) so the frame step is
 * unit-testable headlessly — same pattern as the other `*Runtime` modules.
 */
export class BoilerPressureRuntime {
  readonly config: PressurePuzzleConfig;
  private pressures: number[];
  private solved = false;

  constructor(config: PressurePuzzleConfig) {
    this.config = config;
    this.pressures = [...config.initial];
  }

  /** Current pressure per boiler (index-aligned with the level data). */
  getBoilerPressure(index: number): number {
    return this.isSolved() ? bandCenter(this.config.stableMin, this.config.stableMax) : this.pressures[index];
  }

  /** Raw stored pressure (no solved pinning) — dev telemetry only. */
  getRawPressure(index: number): number {
    return this.pressures[index] ?? 0;
  }

  /** Stable-band membership for one boiler (solved puzzles are always stable). */
  isBoilerStable(index: number): boolean {
    return (
      this.solved ||
      isPressureStable(this.pressures[index], this.config.stableMin, this.config.stableMax)
    );
  }

  /** True once the all-4-simultaneous latch has fired. */
  isSolved(): boolean {
    return this.solved;
  }

  /** Passive leak toward ambient for one frame (no-op once solved). */
  tick(dt: number): void {
    if (this.solved) return;
    for (let i = 0; i < this.pressures.length; i += 1) {
      this.pressures[i] = leakPressure(this.pressures[i], dt, this.config.leakPerSecond);
    }
  }

  /**
   * Consume one delivered injection on boiler `index`. Returns true when the
   * call changed the latch from unsolved to solved (all 4 in band now).
   */
  applyInjection(index: number, direction: 1 | -1): boolean {
    if (this.solved) return false;
    this.pressures[index] = applyPressureInjection(
      this.pressures[index],
      direction,
      this.config.injectStep,
      this.config.maxPressure,
    );
    return this.checkSolved();
  }

  /** Latch check: fires exactly once when all boilers are stable together. */
  checkSolved(): boolean {
    if (this.solved) return false;
    if (!isPressureSolved(this.pressures, this.config.stableMin, this.config.stableMax)) {
      return false;
    }
    this.solved = true;
    return true;
  }

  /** Death reset (RF-087): unsolved → back to the initial layout. */
  reset(): void {
    if (this.solved) return;
    this.pressures = [...this.config.initial];
  }

  /** Restore the persistent latch (solved puzzles remount pinned). */
  restoreSolved(): void {
    this.solved = true;
  }
}
