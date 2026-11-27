import { AdditiveBlending, Color, DoubleSide, ShaderMaterial, UniformsLib } from 'three';
import type { IUniform } from 'three';

/**
 * Shared soft-volumetric ShaderMaterial factory (issue #194).
 *
 * Both the instanced `light-shaft` decorations (levelFramework) and the
 * ShadowCaster's normal-vision beam cone render as open-ended cylinders whose
 * alpha = baseOpacity × fresnel(view angle) × end-fade(uv.y), additive
 * blended and fog-aware. One material builder keeps the two surfaces
 * byte-consistent; the numeric factors come from the pure
 * `volumetricBeamMath` module (unit-tested).
 *
 * Instancing: the `USE_INSTANCING` chunks are hand-rolled in the vertex
 * shader so the SAME material serves InstancedMesh (shafts) and plain meshes
 * (beam cone) — three defines the macro automatically per draw.
 */

/** Vertex shader: world-instance transform + view-space normal/dir varyings. */
const VERTEX_SHADER = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec3 vNormalView;
varying vec3 vViewDir;
varying vec2 vShaftUv;
void main() {
  vShaftUv = uv;
  vec3 objectNormal = normal;
  vec4 localPos = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    objectNormal = mat3(instanceMatrix) * objectNormal;
    localPos = instanceMatrix * localPos;
  #endif
  vec4 mvPosition = modelViewMatrix * localPos;
  vNormalView = normalize(normalMatrix * objectNormal);
  vViewDir = normalize(-mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

/**
 * Fragment shader: fresnel rim + vertical end fade, matching (GLSL form)
 * `fresnelFactor` / `endFade` in `volumetricBeamMath.ts`.
 */
const FRAGMENT_SHADER = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 uColor;
uniform float uOpacity;
uniform float uFresnelPower;
uniform float uFresnelBase;
uniform float uFresnelGain;
uniform float uEndFadeFraction;
varying vec3 vNormalView;
varying vec3 vViewDir;
varying vec2 vShaftUv;
void main() {
  float ndv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
  float fres = pow(1.0 - clamp(ndv, 0.0, 1.0), uFresnelPower);
  float head = smoothstep(0.0, uEndFadeFraction, vShaftUv.y);
  float tail = smoothstep(0.0, uEndFadeFraction, 1.0 - vShaftUv.y);
  float alpha = uOpacity * (uFresnelBase + uFresnelGain * fres) * head * tail;
  gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 1.0));
  #include <fog_fragment>
}
`;

/** Parameters for one soft volumetric material. */
export interface SoftVolumetricParams {
  color: string;
  /** Base fragment opacity (multiplied by the fresnel/end factors, ≤1). */
  opacity: number;
  fresnelPower: number;
  /** Face-on opacity floor (relative factor over `opacity`). */
  fresnelBase: number;
  /** Rim opacity gain (relative factor over `opacity`). */
  fresnelGain: number;
  /** Fraction of the height faded at each end (uv space, ≤0.5). */
  endFadeFraction: number;
}

/** Build the fog-aware additive soft-volumetric material. */
export function makeSoftVolumetricMaterial(params: SoftVolumetricParams): ShaderMaterial {
  const uniforms: Record<string, IUniform> = {
    ...UniformsLib.fog,
    uColor: { value: new Color(params.color) },
    uOpacity: { value: params.opacity },
    uFresnelPower: { value: params.fresnelPower },
    uFresnelBase: { value: params.fresnelBase },
    uFresnelGain: { value: params.fresnelGain },
    uEndFadeFraction: { value: params.endFadeFraction },
  };
  return new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    fog: true,
  });
}
