/**
 * Shared `uVisionMix` transition state (SPEC 04, issue #5, E04 phase 3).
 *
 * A single module-level scalar in `[0, 1]` that crossfades the whole vision
 * look (schematic fill + outline intensity) over `VISION_CONFIG.transitionTimeS`.
 * It lives OUTSIDE React on purpose: it is read/written only inside frame code
 * (`useFrame` in `SchematicVision`, `SchematicOutline`), so the 0.3 s ramp
 * causes zero React re-renders. The Zustand store stays boolean
 * (`visionActive`) and is the *target*; this value is the animated current one.
 *
 * Mid-ramp reversibility: the ramp is a plain approach toward the target
 * (`mix +=/-= dt / transitionTimeS`), so toggling while the ramp is running
 * simply flips the direction from the current value — no snap, no queued
 * animation, fully reversible from any intermediate value.
 */
export const visionMixState = {
  /** Current normalized mix: 0 = normal render, 1 = full schematic vision. */
  mix: 0,
};
