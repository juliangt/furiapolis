import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { Color, Uniform } from 'three';

/**
 * Depth + normal edge detection (SPEC 04 §3 line work, E04 phase 2).
 *
 * Runs as a custom `postprocessing` Effect inside the shared EffectComposer:
 * the library has no depth/normal silhouette effect out of the box — its
 * `OutlineEffect` is selection-based (per-object masks), while SPEC 04 wants
 * a full-screen architectural line pass, so a small custom effect is the
 * right fit.
 *
 * Resources provided by the merged EffectPass shader (no need to declare):
 * - `depthBuffer` + `readDepth(uv)` — depth sampling (via `EffectAttribute.DEPTH`).
 * - `texelSize` — 1/drawing-buffer-size, kept current by EffectPass.setSize,
 *   so edge thickness scales with resolution for free.
 * The view-space normals come from the composer's `NormalPass`, fed as a
 * custom uniform each frame by the `SchematicOutline` component.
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
  uniform float outlineOpacity;
  uniform float visionMix;

  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
    // Cross-shaped kernel at "thicknessTexels" radius (even radius => ~2 px line).
    vec2 t = texelSize * thicknessTexels;

    float dL = readDepth(uv - vec2(t.x, 0.0));
    float dR = readDepth(uv + vec2(t.x, 0.0));
    float dD = readDepth(uv - vec2(0.0, t.y));
    float dU = readDepth(uv + vec2(0.0, t.y));
    float depthDiff = max(
      max(abs(dL - depth), abs(dR - depth)),
      max(abs(dD - depth), abs(dU - depth))
    );
    // Relative threshold: keeps silhouettes stable across depth range.
    float depthEdge = step(depth * depthThreshold, depthDiff);

    vec3 n = texture2D(normalTexture, uv).xyz;
    vec3 nL = texture2D(normalTexture, uv - vec2(t.x, 0.0)).xyz;
    vec3 nR = texture2D(normalTexture, uv + vec2(t.x, 0.0)).xyz;
    vec3 nD = texture2D(normalTexture, uv - vec2(0.0, t.y)).xyz;
    vec3 nU = texture2D(normalTexture, uv + vec2(0.0, t.y)).xyz;
    float normalDiff = max(
      max(distance(nL, n), distance(nR, n)),
      max(distance(nD, n), distance(nU, n))
    );
    float normalEdge = step(normalThreshold, normalDiff);

    // visionMix (RF-020) fades the whole line work in/out with the same
    // ramp that drives the schematic fill crossfade.
    float edge = clamp(max(depthEdge, normalEdge), 0.0, 1.0) * outlineOpacity * visionMix;
    outputColor = vec4(mix(inputColor.rgb, outlineColor, edge), inputColor.a);
  }
`;

export interface SchematicOutlineParams {
  color: string;
  widthPx: number;
  referenceHeightPx: number;
  depthThreshold: number;
  normalThreshold: number;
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
