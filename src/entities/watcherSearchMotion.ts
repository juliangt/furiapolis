/**
 * PURE search-motion math for the Watcher (issue #186) — the testable core
 * of `tickSearch` in `WatcherAutomaton.tsx`, extracted so the search-state
 * yaw behavior is unit-testable without a Rapier body (same pattern as
 * `bossRingMotion.ts`).
 *
 * Fix being modeled: the old `tickSearch` overwrote `yaw` with a hard
 * triangle wave EVERY frame — including while still walking toward
 * `lastSeen` — which snapped the rotation on entering `search` and jittered
 * while moving. The new contract:
 *
 * 1. While `dist > arrivalRadius`: face the walk target ONLY (smooth
 *    turn-rate-limited yaw via `approachYaw`) — the sweep is DEFERRED.
 * 2. Once arrived (`dist <= arrivalRadius`): approach the sweep target
 *    `searchSweepYaw(stateTimeS, baseYaw, amplitude)` with the SAME
 *    turn-rate clamp, so yaw is continuous across the boundary and inside
 *    the sweep (no snap, no per-frame jitter — at most `maxTurn` per frame).
 */

import { WATCHER_FSM_CONFIG } from '@/core/config';

/** Shortest signed yaw difference wrapped into (-PI, PI]. */
export function yawDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Turn `currentYaw` toward `targetYaw` by at most `maxTurn` radians
 * (shortest way around). Returns the NEW yaw — pure, no mutation.
 */
export function approachYaw(currentYaw: number, targetYaw: number, maxTurn: number): number {
  if (maxTurn <= 0) return currentYaw;
  const diff = yawDiff(targetYaw, currentYaw);
  if (Math.abs(diff) <= maxTurn) return currentYaw + diff;
  return currentYaw + Math.sign(diff) * maxTurn;
}

/**
 * Look-around sweep target for the CURRENT search time: a triangle wave of
 * period 2 s over `baseYaw` with the configured half amplitude (rad).
 */
export function searchSweepYaw(stateTimeS: number, baseYaw: number, amplitudeRad: number): number {
  const t = ((stateTimeS % 2) + 2) % 2; // wrap negative times too
  const tri = t < 1 ? t * 2 - 1 : 1 - (t - 1) * 2;
  return baseYaw + tri * amplitudeRad;
}

/**
 * One pure `tickSearch` step: returns the yaw the entity should apply this
 * frame. The sweep target is only pursued once the watcher has ARRIVED at
 * the last-seen spot (`dist <= arrivalRadius`); while walking, the yaw
 * chases the direction TO the spot — smooth in both regimes and across the
 * boundary (never more than `turnRate * delta` per frame).
 */
export function stepSearchYaw(
  currentYaw: number,
  distToLastSeen: number,
  yawToLastSeen: number,
  stateTimeS: number,
  deltaS: number,
): number {
  if (distToLastSeen > WATCHER_FSM_CONFIG.searchArrivalRadiusM) {
    return approachYaw(currentYaw, yawToLastSeen, WATCHER_FSM_CONFIG.turnRateRadS * deltaS);
  }
  const sweep = searchSweepYaw(stateTimeS, yawToLastSeen, WATCHER_FSM_CONFIG.searchYawAmplitudeRad);
  return approachYaw(currentYaw, sweep, WATCHER_FSM_CONFIG.turnRateRadS * deltaS);
}
