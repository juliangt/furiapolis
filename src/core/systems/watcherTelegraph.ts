/**
 * Pure Watcher TELEGRAPH math (issue #186) — the normal-vision suspicion
 * ramp that makes the 0.3 s detection hysteresis readable before the shriek.
 *
 * Zero three.js / React imports (core discipline): the entity
 * (`entities/WatcherAutomaton.tsx`) computes the suspicion ratio from the
 * hysteresis accumulator and the FSM phase each frame and applies the
 * returned visual values to its lamp-cone material and LampHead emissive.
 * Colors live in `WATCHER_TELEGRAPH_CONFIG` and are applied entity-side
 * (three.js `Color` lerp); this module owns only the NUMBERS.
 *
 * All functions are pure: explicit inputs, explicit outputs, no module state.
 */

import { WATCHER_TELEGRAPH_CONFIG } from '../config';
import type { WatcherFsmStateId } from './watcherFsm';

/** Normal-vision telegraph values for one frame (applied to materials). */
export interface WatcherTelegraphVisual {
  /** True in acquired phases (`alert` / `chase`): full alert look. */
  acquired: boolean;
  /**
   * Suspicion buildup 0..1 (`confirmedS / hysteresisS`, clamped): the
   * pre-confirm grace-window ramp — 0 cruising, 1 just before the shriek.
   */
  suspicion: number;
  /** Lamp-cone fill opacity for this frame. */
  coneOpacity: number;
  /** LampHead emissive intensity for this frame. */
  lampIntensity: number;
}

/**
 * Suspicion buildup ratio: `confirmedS / hysteresisS` clamped to 0..1.
 * A non-positive `hysteresisS` (degenerate config) maps any positive
 * accumulation to full suspicion — never NaN.
 */
export function suspicionRatio(confirmedS: number, hysteresisS: number): number {
  if (hysteresisS <= 0) return confirmedS > 0 ? 1 : 0;
  const ratio = confirmedS / hysteresisS;
  return ratio < 0 ? 0 : ratio > 1 ? 1 : ratio;
}

/** Linear interpolation (entity-side color/opacity ramps use the same math). */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Telegraph values for one frame: the acquired phases (`alert`/`chase`) pin
 * the FULL alert look; every other phase ramps idle → suspicious with the
 * suspicion buildup (search/stunned always see suspicion 0 — the hysteresis
 * accumulator only grows while the D-17 conditions hold).
 */
export function watcherTelegraphVisual(
  state: WatcherFsmStateId,
  suspicion: number,
): WatcherTelegraphVisual {
  const acquired = state === 'alert' || state === 'chase';
  const ramp = acquired ? 1 : suspicion < 0 ? 0 : suspicion > 1 ? 1 : suspicion;
  return {
    acquired,
    suspicion: ramp,
    coneOpacity: acquired
      ? WATCHER_TELEGRAPH_CONFIG.coneOpacityMax
      : lerp(
          WATCHER_TELEGRAPH_CONFIG.coneOpacityIdle,
          WATCHER_TELEGRAPH_CONFIG.coneOpacitySuspicious,
          ramp,
        ),
    lampIntensity: acquired
      ? WATCHER_TELEGRAPH_CONFIG.lampIntensityMax
      : lerp(WATCHER_TELEGRAPH_CONFIG.lampIntensityIdle, WATCHER_TELEGRAPH_CONFIG.lampIntensityMax, ramp),
  };
}
