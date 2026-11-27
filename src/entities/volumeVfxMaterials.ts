import { AdditiveBlending, Color, DoubleSide, ShaderMaterial, UniformsLib } from 'three';
import type { IUniform } from 'three';
import { DESYNC_SHELL, STEAM_COLUMN } from './volumeVfxMath';

/**
 * Procedural DamageVolume materials (issue #197).
 *
 * Replaces the translucent graybox boxes for `steam-jet` and `desync-zone`:
 * - Steam: a soft vertical billowing column (open-ended cylinder) whose
   alpha = opacity × side edge fade × end fade × billow churn (math mirror:
   `volumeVfxMath.steam*`), normal alpha blending (steam occludes light, it
   does not glow).
 * - Desync: a Fresnel interference shell over the existing box volume —
   counter-phased plane waves breathing under a rim-lifted alpha, additive
   so the zone reads as a distorted field (math mirror: `desync*`).
 *
 * Both are fog-aware; dispose is owned by the caller (DamageVolume unmount).
 */

const STEAM_VERTEX = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const STEAM_FRAGMENT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 uColor;
uniform float uOpacity;
uniform float uChurnFrequency;
uniform float uRiseCyclesPerS;
uniform float uTime;
uniform float uSideFade;
uniform float uTopFade;
uniform float uBottomFade;
varying vec2 vUv;
void main() {
  // Dual billow waves (volumeVfxMath.steamBillow mirror).
  float wave = sin(vUv.x * uChurnFrequency + vUv.y * uChurnFrequency * 0.6 - uTime * uRiseCyclesPerS * 6.2831)
             + sin(vUv.x * uChurnFrequency * 1.7 - vUv.y * uChurnFrequency * 0.9 + uTime * uRiseCyclesPerS * 4.7);
  float churn = clamp(wave * 0.5 + 0.5, 0.0, 1.0);
  // Side silhouette fade (steamSideFade mirror).
  float edge = abs(vUv.x - 0.5) / 0.5;
  float tt = clamp(1.0 - edge / max(1e-6, uSideFade), 0.0, 1.0);
  float side = tt * tt * (3.0 - 2.0 * tt);
  // End fades (steamEndFade mirror).
  float head = clamp(vUv.y / max(1e-6, uTopFade), 0.0, 1.0);
  float tail = clamp((1.0 - vUv.y) / max(1e-6, uBottomFade), 0.0, 1.0);
  head = head * head * (3.0 - 2.0 * head);
  tail = tail * tail * (3.0 - 2.0 * tail);
  float alpha = uOpacity * side * head * tail * (0.7 + 0.3 * churn);
  gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 1.0));
  #include <fog_fragment>
}
`;

const DESYNC_VERTEX = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewDir;
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vNormalView = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const DESYNC_FRAGMENT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 uColor;
uniform float uOpacity;
uniform float uFrequencyU;
uniform float uFrequencyV;
uniform float uPhaseSpeedU;
uniform float uPhaseSpeedV;
uniform float uFresnelPower;
uniform float uFresnelBase;
uniform float uFresnelGain;
uniform float uTime;
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewDir;
void main() {
  // Counter-phased interference (desyncInterference mirror).
  float waveU = sin(vUv.x * uFrequencyU * 6.2831 + uTime * uPhaseSpeedU);
  float waveV = sin(vUv.y * uFrequencyV * 6.2831 + uTime * uPhaseSpeedV);
  float interference = (waveU + waveV) * 0.5;
  // Rim lift (waterFresnelFactor-style).
  float ndv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
  float fres = uFresnelBase + uFresnelGain * pow(1.0 - ndv, uFresnelPower);
  // Alpha (desyncAlpha mirror).
  float breathe = 0.72 + 0.28 * interference;
  float alpha = uOpacity * breathe * (0.35 + 0.65 * fres);
  vec3 color = uColor * (0.85 + 0.3 * fres);
  gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
  #include <fog_fragment>
}
`;

/** Build the steam-jet column material (normal alpha blend, fog-aware). */
export function makeSteamColumnMaterial(color: string): ShaderMaterial {
  const uniforms: Record<string, IUniform> = {
    ...UniformsLib.fog,
    uColor: { value: new Color(color) },
    uOpacity: { value: STEAM_COLUMN.opacity },
    uChurnFrequency: { value: STEAM_COLUMN.churnFrequency },
    uRiseCyclesPerS: { value: STEAM_COLUMN.riseCyclesPerS },
    uTime: { value: 0 },
    uSideFade: { value: STEAM_COLUMN.sideFadeFraction },
    uTopFade: { value: STEAM_COLUMN.topFadeFraction },
    uBottomFade: { value: STEAM_COLUMN.bottomFadeFraction },
  };
  return new ShaderMaterial({
    uniforms,
    vertexShader: STEAM_VERTEX,
    fragmentShader: STEAM_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: true,
  });
}

/** Build the desync-zone Fresnel interference shell (additive, fog-aware). */
export function makeDesyncShellMaterial(color: string): ShaderMaterial {
  const uniforms: Record<string, IUniform> = {
    ...UniformsLib.fog,
    uColor: { value: new Color(color) },
    uOpacity: { value: DESYNC_SHELL.opacity },
    uFrequencyU: { value: DESYNC_SHELL.frequencyU },
    uFrequencyV: { value: DESYNC_SHELL.frequencyV },
    uPhaseSpeedU: { value: DESYNC_SHELL.phaseSpeedU },
    uPhaseSpeedV: { value: DESYNC_SHELL.phaseSpeedV },
    uFresnelPower: { value: DESYNC_SHELL.fresnelPower },
    uFresnelBase: { value: DESYNC_SHELL.fresnelBase },
    uFresnelGain: { value: DESYNC_SHELL.fresnelGain },
    uTime: { value: 0 },
  };
  return new ShaderMaterial({
    uniforms,
    vertexShader: DESYNC_VERTEX,
    fragmentShader: DESYNC_FRAGMENT,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    fog: true,
  });
}
