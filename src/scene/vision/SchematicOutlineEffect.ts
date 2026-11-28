import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { Color, Uniform } from 'three';

/**
 * Depth + normal edge detection (SPEC 04 §3 line work, E04 phase 2; AA
 * upgrade in issue #199).
 *
 * Runs as a custom `postprocessing` Effect inside the shared EffectComposer:
 * the library has no depth/normal silhouette effect out of the box — its
 * `OutlineEffect` is selection-based (per-object masks), while SPEC 04 wants
 * a full-screen architectural line pass, so a small custom effect is the
 * right fit.
 *
 * Resources provided by the merged EffectPass shader (no need to declare):
 * - `depthBuffer` + `readDepth(uv)` — depth sampling (via `EffectAttribute.DEPTH`).
 * - `getViewZ(depth)` + `cameraNear`/`cameraFar` — linearization to signed
 *   view-space distance (three's `perspectiveDepthToViewZ`, kept current by
 *   EffectPass from the active camera).
 * - `texelSize` — 1/drawing-buffer-size, kept current by EffectPass.setSize,
 *   so edge thickness scales with resolution for free.
 * The view-space normals come from the composer's `NormalPass`, fed as a
 * custom uniform each frame by the `SchematicOutline` component.
 *
 * Issue #199 anti-aliasing:
 * - Depth samples are LINEARIZED (non-linear → signed view distance via
 *   `getViewZ`) before differencing, so the relative threshold compares
 *   physical discontinuities instead of skewed NDC values.
 * - The 4-tap cross kernel becomes a Roberts cross (4 diagonal taps) on both
 *   depth and normals, and the binary `step()` tests become symmetric
 *   `smoothstep` ramps (`aaWidth` fraction of each threshold), removing the
 *   1-px flicker.
 * - Edge opacity attenuates past `farFadeStartM` and reaches 0 at
 *   `farFadeEndM` so distant silhouettes fade instead of aliasing.
 *
 * The GLSL formulas mirror `schematicOutlineMath.ts` EXACTLY (unit-tested).
 *
 * Derived from pure `VISION_CONFIG.outline` numbers: the kernel radius in
 * texels (`widthPx` scaled by buffer height vs `referenceHeightPx`) is
 * computed here because it depends on the renderer's drawing buffer.
 */
const FRAGMENT_SHADER = /* glsl */ `
  uniform mediump sampler2D normalTexture;
  uniform vec3 outlineColor;
  uniform float thicknessTexels;
  uniform float depthThreshold;
  uniform float normalThreshold;
  uniform float aaWidth;
  uniform float farFadeStartM;
  uniform float farFadeEndM;
  uniform float outlineOpacity;
  uniform float visionMix;

  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
    // Roberts-cross kernel at "thicknessTexels" radius (diagonal taps),
    // linearized to signed view-space distance (negative, three convention).
    vec2 t = texelSize * thicknessTexels;
    float z0 = getViewZ(depth);
    float z1 = getViewZ(readDepth(uv + vec2(t.x, t.y)));
    float z2 = getViewZ(readDepth(uv + vec2(t.x, -t.y)));
    float z3 = getViewZ(readDepth(uv - vec2(t.x, t.y)));
    float z4 = getViewZ(readDepth(uv - vec2(t.x, -t.y)));

    // Relative metric over the fragment's own distance; smoothstep ramp
    // instead of the old binary step (issue #199 AA). Mirrors
    // robertsCrossDepthEdge in schematicOutlineMath.ts.
    float viewDistance = max(-z0, 1e-6);
    float depthDiff = max(abs(z1 - z4), abs(z2 - z3)) / viewDistance;
    float depthEdge = smoothstep(
      depthThreshold * (1.0 - aaWidth),
      depthThreshold * (1.0 + aaWidth),
      depthDiff
    );

    vec3 n0 = texture2D(normalTexture, uv).xyz;
    vec3 n1 = texture2D(normalTexture, uv + vec2(t.x, t.y)).xyz;
    vec3 n2 = texture2D(normalTexture, uv + vec2(t.x, -t.y)).xyz;
    vec3 n3 = texture2D(normalTexture, uv - vec2(t.x, t.y)).xyz;
    vec3 n4 = texture2D(normalTexture, uv - vec2(t.x, -t.y)).xyz;
    float normalDiff = max(distance(n1, n4), distance(n2, n3));
    float normalEdge = smoothstep(
      normalThreshold * (1.0 - aaWidth),
      normalThreshold * (1.0 + aaWidth),
      normalDiff
    );

    // Far-distance fade: distant silhouettes die out instead of flickering.
    float farFade = 1.0 - smoothstep(farFadeStartM, farFadeEndM, viewDistance);

    // visionMix (RF-020) fades the whole line work in/out with the same
    // ramp that drives the schematic fill crossfade.
    float edge = clamp(max(depthEdge, normalEdge), 0.0, 1.0) * farFade * outlineOpacity * visionMix;
    outputColor = vec4(mix(inputColor.rgb, outlineColor, edge), inputColor.a);
  }
`;

export interface SchematicOutlineParams {
  color: string;
  widthPx: number;
  referenceHeightPx: number;
  depthThreshold: number;
  normalThreshold: number;
  aaWidth: number;
  farFadeStartM: number;
  farFadeEndM: number;
  opacity: number;
}

export class SchematicOutlineEffect extends Effect {
  private readonly widthPx: number;
  private readonly referenceHeightPx: number;

  constructor(params: SchematicOutlineParams) {
    super('SchematicOutlineEffect', FRAGMENT_SHADER, {
      attributes: EffectAttribute.DEPTH,
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ['normalTexture', new Uniform(null)],
        ['thicknessTexels', new Uniform(1)],
        ['depthThreshold', new Uniform(params.depthThreshold)],
        ['normalThreshold', new Uniform(params.normalThreshold)],
        ['aaWidth', new Uniform(params.aaWidth)],
        ['farFadeStartM', new Uniform(params.farFadeStartM)],
        ['farFadeEndM', new Uniform(params.farFadeEndM)],
        ['outlineColor', new Uniform(new Color(params.color))],
        ['outlineOpacity', new Uniform(params.opacity)],
        ['visionMix', new Uniform(0)],
      ]),
    });
    this.widthPx = params.widthPx;
    this.referenceHeightPx = params.referenceHeightPx;
  }

  /** Feeds the NormalPass texture (null-safe: missing pass disables normal edges). */
  setNormalTexture(texture: unknown): void {
    const uniform = this.uniforms.get('normalTexture');
    if (uniform && uniform.value !== texture) uniform.value = texture;
  }

  /**
   * Shared `uVisionMix` ramp (E04 phase 3): scales the line-work intensity
   * with the same 0→1 transition that drives the schematic fill crossfade.
   */
  setVisionMix(mix: number): void {
    const uniform = this.uniforms.get('visionMix');
    if (uniform && uniform.value !== mix) uniform.value = mix;
  }

  /**
   * Resolution scaling (SPEC 04: ~2 px at 1080p, scaling with resolution).
   * `bufferHeight` is the renderer's drawing-buffer height (device pixels).
   */
  updateResolution(bufferHeight: number): void {
    const texels = Math.max(1, Math.round((this.widthPx * bufferHeight) / this.referenceHeightPx));
    const uniform = this.uniforms.get('thicknessTexels');
    if (uniform && uniform.value !== texels) uniform.value = texels;
  }
}
