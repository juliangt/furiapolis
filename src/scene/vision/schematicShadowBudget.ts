/**
 * Draw-call budget for Schematic Vision (issue #199): shadow-map freeze
 * while the vision mix is fully saturated.
 *
 * The vision spike over the `≤ 1100` budget is dominated by the shadow
 * pass: every `castShadow` mesh re-renders into the directional-light maps
 * every frame (~500–600 draws on Level 1). Under Schematic Vision the fills
 * are quantized to two neutral gray tones and the line work is drawn by the
 * outline pass, so per-frame shadow re-rendering is wasted cost: freezing
 * the shadow maps while `visionMixState.mix === 1` removes the whole pass,
 * and one final update on entry keeps the static architecture's shading
 * correct. Detection is geometric (raycast + cone math) and never reads the
 * real lights, so this changes no gameplay outcome.
 *
 * Pure state machine, unit-tested without three.js. Consumer:
 * `scene/vision/SchematicVision.tsx` — its `useFrame` feeds the current mix
 * and applies the returned action to `renderer.shadowMap` (imperative, no
 * React state — AGENTS rule 1).
 */

/** What the consumer should do to `renderer.shadowMap` this frame. */
export type ShadowBudgetAction =
  /** Freeze: one final update, then stop re-rendering shadow maps. */
  | 'freeze'
  /** Resume: vision is fading out, per-frame shadow updates must return. */
  | 'resume'
  /** No change needed. */
  | null;

/**
 * Computes the action from the current vision mix and whether the shadow
 * maps are currently frozen. `freeze` fires exactly once when the mix
 * saturates at 1; `resume` fires exactly once when the mix drops back below
 * 1 (mid-ramp reversal included, so the fade-out keeps live shadows).
 */
export function shadowBudgetAction(mix: number, frozen: boolean): ShadowBudgetAction {
  if (!frozen && mix >= 1) return 'freeze';
  if (frozen && mix < 1) return 'resume';
  return null;
}
