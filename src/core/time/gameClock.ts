/**
 * core/time — game clock (RF-137, E07b phase 1 / issues #32, #33).
 *
 * ONE owner of the simulation time domain. Every gameplay system advances by
 * the delta produced here, never by the raw R3F render delta:
 *
 * - `advanceGame(rawDeltaS)` is called exactly once per frame by the
 *   `GameClockDriver` (mounted first in Experience, so its `useFrame`
 *   subscription precedes every gameplay consumer). It returns the game
 *   delta: the raw delta clamped to `GAME_CLOCK_CONFIG.maxDeltaS`, or 0
 *   while the game is paused or the document is hidden/unfocused.
 * - `getGameDelta()` returns the value computed this frame. Consumers read
 *   it inside their own `useFrame` callbacks — because the driver runs
 *   first (R3F executes same-priority callbacks in mount order), the value
 *   is always this frame's, never stale.
 * - `gameNowMs()` is the accumulated game-time clock in milliseconds. This
 *   is THE time domain for locks and cooldowns (`toolStore.lockedAt` lives
 *   here from now on): it does not advance while paused, so a shriek lock
 *   survives a pause instead of expiring during it.
 *
 * The environment queries (paused / hidden) live behind an injectable
 * `GameClockEnvironment` so unit tests can drive every branch
 * deterministically without DOM or React. No three.js / UI imports.
 */

import { GAME_CLOCK_CONFIG } from '../config';
import { useGameStore } from '../store';

/** Queries the clock needs about the world; injectable for tests. */
export interface GameClockEnvironment {
  /** True while `gameStore.phase` is 'paused'. */
  isPaused(): boolean;
  /** True while the tab is hidden (visibility API); no rAF runs anyway. */
  isDocumentHidden(): boolean;
}

/** Default environment: the game store + the browser visibility API. */
const defaultEnvironment: GameClockEnvironment = {
  isPaused: () => useGameStore.getState().phase === 'paused',
  isDocumentHidden: () =>
    typeof document !== 'undefined' && document.visibilityState === 'hidden',
};

let environment: GameClockEnvironment = defaultEnvironment;

/**
 * Replace the environment queries (tests only; the production default reads
 * the game store and `document.visibilityState`).
 */
export function setGameClockEnvironment(env: GameClockEnvironment): void {
  environment = env;
}

/** Restore the production environment (test teardown). */
export function resetGameClockEnvironment(): void {
  environment = defaultEnvironment;
}

// ---------------------------------------------------------------------------
// Module-level clock state (frame data, like the other core runtimes)
// ---------------------------------------------------------------------------

/** Accumulated game time in ms — the lock/cooldown time domain. */
let accumulatedMs = 0;
/** Game delta computed by this frame's `advanceGame` call. */
let lastDeltaS = 0;

/**
 * Advance the clock one frame. Call ONCE per frame, before any gameplay
 * consumer reads the clock (the driver's mount position guarantees this).
 * Returns the game delta in seconds.
 */
export function advanceGame(rawDeltaS: number): number {
  if (environment.isPaused() || environment.isDocumentHidden()) {
    // Time freezes: no accumulation, and consumers see delta 0 this frame.
    lastDeltaS = 0;
    return 0;
  }
  // Clamp both directions: negative raw deltas (clock hiccups) are garbage,
  // and a stall must never integrate as one huge step (SPEC 13 §11).
  const deltaS = Math.min(Math.max(rawDeltaS, 0), GAME_CLOCK_CONFIG.maxDeltaS);
  accumulatedMs += deltaS * 1000;
  lastDeltaS = deltaS;
  return deltaS;
}

/**
 * This frame's game delta (seconds). Valid inside any `useFrame` callback
 * that runs after the `GameClockDriver` (all gameplay consumers do).
 */
export function getGameDelta(): number {
  return lastDeltaS;
}

/**
 * Accumulated game time in milliseconds. THE timestamp domain for locks,
 * cooldowns and any "when did X happen" gameplay bookkeeping — it freezes
 * with the simulation, unlike `performance.now()` / `clock.elapsedTime`.
 */
export function gameNowMs(): number {
  return accumulatedMs;
}

/**
 * Zero the accumulated game time (scene switches, tests). Locks already
 * stored hold absolute timestamps, so a reset invalidates them — call this
 * only when gameplay state resets with it.
 */
export function resetGameClock(): void {
  accumulatedMs = 0;
  lastDeltaS = 0;
}
