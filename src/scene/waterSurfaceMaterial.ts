import { Color, DoubleSide, ShaderMaterial, UniformsLib } from 'three';
import type { IUniform } from 'three';
import { WATER_SURFACE, type WaterSurfaceParams } from './waterSurfaceMath';

/**
 * Procedural water surface ShaderMaterial (issue #197).
 *
 * Replaces WaterChamber's flat translucent `MeshStandardMaterial` plane:
 * - Vertex: dual-scrolling sine ripples displace the plane along its local
 *   normal (the mesh is rotated flat, so local +Z is world up). The same
 *   wave math in TS form lives in `waterSurfaceMath.rippleHeightM`.
 * - Fragment: deep/shallow tint mix over the wave, a Fresnel sky tint at
 *   grazing angles (`waterSurfaceMath.waterFresnelFactor`), and a shore
 *   foam band near the sheet edges (`foamFactor` + `foamChurn`).
 *
 * Fog-aware like `softVolumetricMaterial`; transparent, no depth-write
 * issues (opaque-ish alpha, keeps `depthWrite` ON so floats/submerged
 * dressing sort correctly against the surface).
 */

const VERTEX_SHADER = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
uniform float uTime;
uniform float uRippleAmp;
uniform float uRippleK;
uniform float uSpeedA;
uniform float uSpeedB;
varying vec2 vUv;
varying float vWave;
varying vec3 vNormalView;
varying vec3 vViewDir;
void main() {
  vUv = uv;
  vec3 pos = position;
  // Dual-scrolling ripples (TS mirror: waterSurfaceMath.rippleHeightM).
  float waveA = sin(uRippleK * (pos.x - uSpeedA * uTime));
  float waveB = sin(uRippleK * (0.857 * pos.x + 0.515 * pos.y - uSpeedB * uTime));
  vWave = waveA + waveB;
  pos.z += uRippleAmp * vWave;
  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  vNormalView = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
  vViewDir = normalize(-mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT_SHADER = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uFoamColor;
uniform float uFoamWidthU;
uniform float uFoamStrength;
uniform float uFresnelPower;
uniform float uFresnelBase;
uniform float uFresnelGain;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
varying float vWave;
varying vec3 vNormalView;
varying vec3 vViewDir;
void main() {
  // Deep/shallow tint over the ripple (depthMixWeight mirror).
  float mixW = clamp(vWave * 0.5 + 0.5, 0.0, 1.0);
  vec3 tint = mix(uDeepColor, uShallowColor, mixW);

  // Fresnel sky tint (waterSurfaceMath.waterFresnelFactor mirror).
  float ndv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
  float fres = uFresnelBase + uFresnelGain * pow(1.0 - ndv, uFresnelPower);
  tint = mix(tint, vec3(0.85, 0.93, 1.0), clamp(fres, 0.0, 1.0) * 0.5);

  // Shore foam: smoothstep band from each edge + gentle churn.
  float du = min(vUv.x, 1.0 - vUv.x);
  float dv = min(vUv.y, 1.0 - vUv.y);
  float edgeU = 1.0 - smoothstep(0.0, uFoamWidthU, du);
  float edgeV = 1.0 - smoothstep(0.0, uFoamWidthU, dv);
  float edge = max(edgeU, edgeV);
  float churn = 0.5 + 0.5 * sin(6.2831 * (vUv.x * 3.1 + vUv.y * 2.3) + uTime * 1.7);
  float foam = edge * uFoamStrength * (0.7 + 0.3 * churn);
  vec3 color = mix(tint, uFoamColor, clamp(foam, 0.0, 1.0));

  float alpha = uOpacity + foam * (1.0 - uOpacity) * 0.6;
  gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
  #include <fog_fragment>
}
`;

/** Default foam width expressed in UV (0..1) for a reference sheet size. */
const REFERENCE_SHEET_M = 10;

/** Build the procedural water surface material. */
export function makeWaterSurfaceMaterial(
  color: string,
  params: WaterSurfaceParams = WATER_SURFACE,
): ShaderMaterial {
  const uniforms: Record<string, IUniform> = {
    ...UniformsLib.fog,
    uTime: { value: 0 },
    uRippleAmp: { value: params.rippleAmpM },
    uRippleK: { value: (2 * Math.PI) / params.rippleLengthM },
    uSpeedA: { value: params.scrollSpeedAMps },
    uSpeedB: { value: params.scrollSpeedBMps },
    uDeepColor: { value: new Color(color) },
    uShallowColor: { value: new Color(color).lerp(new Color('#bfe8f2'), 0.45) },
    uFoamColor: { value: new Color('#eef7fa') },
    uFoamWidthU: {
      value: Math.min(0.45, params.foamWidthM / REFERENCE_SHEET_M),
    },
    uFoamStrength: { value: params.foamStrength },
    uFresnelPower: { value: params.fresnelPower },
    uFresnelBase: { value: params.fresnelBase },
    uFresnelGain: { value: params.fresnelGain },
    uOpacity: { value: 0.72 },
  };
  return new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    side: DoubleSide,
    fog: true,
  });
}
