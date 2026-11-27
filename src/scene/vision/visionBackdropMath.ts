/**
 * Pure math for the Vision-mode screen-space layers (issue #128, SPEC 04
 * §3/§4): the technical grid backdrop, the fog dot-hatch overlay sizing and
 * the camera FOV blend. Kept free of three.js imports so every formula is
 * unit-testable (AGENTS rule 5 — same pattern as `coneVolumeMath.ts`).
 *
 * Consumers: `scene/vision/VisionBackground.tsx` (grid backdrop),
 * `scene/FogDissipator.tsx` (dot hatch) and `scene/CameraRig.tsx` (FOV).
 */

/** World-space size of a plane at `distance` filling the camera frustum. */
export interface PlaneSize {
  width: number;
  height: number;
}

/**
 * Size of a camera-facing plane placed `distance` units in front of a
 * perspective camera so it exactly covers the frustum cross-section at that
 * depth. `fovDegrees` is the FULL vertical FOV; `aspect` is width / height.
 */
export function planeSizeAtDistance(
  fovDegrees: number,
  aspect: number,
  distance: number,
): PlaneSize {
  const height = 2 * distance * Math.tan((fovDegrees * Math.PI) / 360);
  return { width: height * aspect, height };
}

/** Texture repeat so a plane of `width` x `height` shows `cellSize`-meter cells. */
export function gridTextureRepeat(width: number, height: number, cellSize: number): PlaneSize {
  if (cellSize <= 0) return { width: 0, height: 0 };
  return { width: width / cellSize, height: height / cellSize };
}

/**
 * Overlay opacity for the fog dot hatch (SPEC 04 §4): scales linearly with
 * the fog density until it saturates, capped by `maxOpacity`. Consumes the
 * EFFECTIVE density (manifest x pulse factor) so a pulse-dissipated window
 * thins/fades the hatch — the opened area reads clean for its 8 s.
 */
export function hatchOverlayOpacity(
  density: number,
  densityToOpacity: number,
  maxOpacity: number,
): number {
  return Math.min(1, density * densityToOpacity) * maxOpacity;
}

/**
 * Camera FOV blend for the Vision transition (SPEC 04 §4, P2): lerps the
 * current mode FOV toward the Vision FOV by `mix` (the shared `visionMixState`
 * ramp), so the 55° transition is smooth and reversible mid-ramp.
 */
export function blendFov(baseFov: number, visionFov: number, mix: number): number {
  return baseFov + (visionFov - baseFov) * mix;
}
