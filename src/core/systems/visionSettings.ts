/**
 * Pure vision/accessibility settings rules (SPEC 04 §4 — RF-022 / RF-106,
 * issue #124). No store, three.js or React imports: the scene components
 * (`RevealLayers`, `ReflectorVolumes`, `ShadowCaster`) call these per frame
 * with values read from `settingsStore` via `getState()`, so all decision
 * logic stays unit-testable and the components stay thin wiring.
 */

import { REDUCE_FLICKER_LIGHT_SCALE, type RevealLayerSettingId } from '../config';

/**
 * Whether a reveal layer renders right now: Vision must be active AND the
 * layer's per-layer toggle (RF-022) enabled. Disabled layers stay hidden
 * even mid-Vision (applied live, no re-activation needed).
 */
export function revealLayerVisible(
  visionActive: boolean,
  revealLayers: Readonly<Record<RevealLayerSettingId, boolean>>,
  layer: string,
): boolean {
  const enabled = (revealLayers as Record<string, boolean | undefined>)[layer];
  // Unknown layer ids (future data) default to ENABLED — a typo in level
  // data must not silently hide a layer.
  return visionActive && enabled !== false;
}

/**
 * Reflector spotlight intensity under the "reduce flicker" accessibility
 * setting (RF-106): the sweeping reflector is the game's strobe-like light,
 * so with the setting on its intensity is scaled by
 * `REDUCE_FLICKER_LIGHT_SCALE`. Purely visual — detection never reads the
 * real light.
 */
export function reflectorLightIntensity(base: number, reduceFlicker: boolean): number {
  return reduceFlicker ? base * REDUCE_FLICKER_LIGHT_SCALE : base;
}
