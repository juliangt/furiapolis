import {
  advanceCycleTimer,
  cycleTimerProgress,
  idleCycleTimer,
  startCycleTimer,
  type CycleTimerState,
} from '@/core/systems/timer';

/**
 * Scene-side runtime for PUZ-02-C (SPEC 09 §N2, E10 part 4).
 *
 * Thin stateful wrapper over the PURE countdown model
 * (`core/systems/timer.ts`): the `MasterValve` component calls `tick(dt)`
 * with the game-clock delta every frame (RF-137 — the cycle freezes while
 * paused), `startCycle` when the player engages the pad trigger, and
 * `deliverInjection` when the inject system lands a sample on the valve's
 * receiver. Flow: PUZ-02-B solved arms the valve → pad engagement starts the
 * 90 s cycle → injection before expiry latches `PUZ-02-C`; expiry is a
 * legible failure the caller renders (alarm + checkpoint reset — the runtime
 * only records the state, no soft-lock either way).
 *
 * The cycle NEVER persists: only the solved latch does (via the save store's
 * `puzzlesSolved`, handled by the component). A remount or death reset always
 * comes back to idle — no half-run resumes across reload. Framework-free
 * (no three.js / React) so the frame step is unit-testable headlessly — same
 * pattern as the other `*Runtime` modules.
 */
export class MasterValveRuntime {
  /** Countdown state (idle until the player engages the pad). */
  private timer: CycleTimerState = idleCycleTimer();
  private solved = false;

  /**
   * Can the pad engage right now? The PUZ-02-B latch (`gateSolved`) is the
   * master-valve gate (part-3 decision) and a solved PUZ-02-C never re-arms.
   */
  canEngage(gateSolved: boolean): boolean {
    return gateSolved && !this.solved && !this.timer.running;
  }

  /** Player engaged the pad: start a fresh cycle of `durationS` seconds. */
  startCycle(durationS: number): void {
    if (this.solved || this.timer.running) return;
    this.timer = startCycleTimer(durationS);
  }

  /** Advance the countdown by the game-clock delta (no-op unless running). */
  tick(dt: number): void {
    this.timer = advanceCycleTimer(this.timer, dt);
  }

  /** True while the 90 s cycle is ticking. */
  isRunning(): boolean {
    return this.timer.running;
  }

  /** True once the countdown expired (latched until abort/restart). */
  isExpired(): boolean {
    return this.timer.expired;
  }

  /** Consumed progress 0→1 (drives the in-scene mechanical indicators). */
  progress(): number {
    return cycleTimerProgress(this.timer);
  }

  /** Seconds left in the running cycle (0 when idle/expired). */
  remainingS(): number {
    return this.timer.remainingS;
  }

  /**
   * Consume one delivered injection on the valve's receiver. Returns true
   * exactly when THIS call solved the puzzle (injection during a running
   * cycle); injections outside a cycle are rejected by the receiver's busy
   * gate and never reach here.
   */
  deliverInjection(): boolean {
    if (this.solved || !this.timer.running) return false;
    this.solved = true;
    this.timer = idleCycleTimer();
    return true;
  }

  /** True once the PUZ-02-C latch has fired. */
  isSolved(): boolean {
    return this.solved;
  }

  /**
   * Death/expiry reset: back to idle (cycle state never persists). A solved
   * valve ignores resets — the latch lives in the save store.
   */
  reset(): void {
    if (this.solved) return;
    this.timer = idleCycleTimer();
  }

  /** Restore the persistent latch (a solved valve remounts disarmed). */
  restoreSolved(): void {
    this.solved = true;
    this.timer = idleCycleTimer();
  }
}
