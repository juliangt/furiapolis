import type { ColliderPreset } from '@/assets-pipeline/registry';

/**
 * PURE collider preset factories for `KitPiecePlacement.collider` overrides
 * (issue #84). Kept free of three.js/react imports so level data files and
 * the `kitColliderCoverage.test.ts` regression guard can share them in unit
 * tests without executing the component graph.
 *
 * Background: `kit.gear-small/medium/large` and `kit.pipe-straight/elbow`
 * have NO registry preset because the same assets also play as ANIMATED
 * dressing (e.g. the ending cutscene rotates the gears) — a registry preset
 * would freeze a static collider onto a moving visual. The contract instead:
 * every STATIC placement inside the 0-2.2 m player band overrides `collider`
 * with a fitted proxy built here; the coverage test fails any low-mounted
 * placement that does not.
 */

/** Vertical span of an asset's .glb bbox relative to its placement origin. */
export interface VerticalSpan {
  minY: number;
  maxY: number;
}

/**
 * Local vertical extents (m) from the real .glb bounding boxes (keep in sync
 * with `scripts/verify-assets.mjs`, which validates registry presets against
 * the same files). Used by the coverage test to decide whether a placement
 * intersects the player band (0-2.2 m).
 */
export const KIT_VERTICAL_SPANS: Record<string, VerticalSpan> = {
  'kit.gear-small': { minY: -0.13, maxY: 0.13 },
  'kit.gear-medium': { minY: -0.23, maxY: 0.23 },
  'kit.gear-large': { minY: -0.37, maxY: 0.88 },
  'kit.pipe-straight': { minY: -0.28, maxY: 0.28 },
  'kit.pipe-elbow': { minY: -0.28, maxY: 1.03 },
};

/** Assets whose static low placements must carry a `collider` override. */
export const CONDITIONAL_COLLIDER_ASSETS = Object.keys(KIT_VERTICAL_SPANS);

/** Upper edge of the player-reach band (m): capsule top + jump margin. */
export const PLAYER_REACH_TOP_M = 2.2;

/** Disc (cylinder) preset for a static gear disc placement (issue #84). */
export function solidDiscCollider(
  radius: number,
  halfHeight: number,
  centerY = 0,
): ColliderPreset {
  return {
    kind: 'solid',
    verify: 'fit',
    shapes: [{ type: 'cylinder', radius, halfHeight, offset: [0, centerY, 0] }],
  };
}
