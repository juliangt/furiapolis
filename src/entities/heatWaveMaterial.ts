import { AdditiveBlending, Color, DoubleSide, ShaderMaterial, UniformsLib } from 'three';
import type { IUniform } from 'three';
import { HEAT_WAVE_SURFACE } from './heatWaveVfxMath';

/**
 * MOLOCH Phase-1 heat-wave ShaderMaterial (issue #197).
 *
 * Additive radial-gradient surface for the pooled expanding rings: a
 * white-hot leading rim (outer, in the direction of travel) over an
 * amber-red trailing dissipation, with a shimmer flicker and a life-fade
 * uniform the entity drives as the wave nears its max radius. Applied on
 * the SAME torus geometry as before — band width and hit-test contract
 * unchanged (see `HeatWave.tsx`).
 */

const VERTEX_SHADER = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying float vRadial;
varying float vAngle;
void main() {
  // Torus object space: radial coordinate 0 (inner/trailing) → 2 (outer
  // leading rim), plus the angular seed for per-ring flicker variation.
  vRadial = length(position.xy);
  vAngle = atan(position.y, position.x);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT_SHADER = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 uHotColor;
uniform vec3 uCoolColor;
uniform float uOpacity;
uniform float uHotRimStart;
uniform float uTrailingWidth;
uniform float uFlickerSpeed;
uniform float uTime;
uniform float uLifeFade;
uniform float uSeed;
varying float vRadial;
varying float vAngle;
void main() {
  // White-hot leading rim (heatLeadingFactor mirror).
  float t = clamp((vRadial - uHotRimStart) / max(1e-6, 2.0 - uHotRimStart), 0.0, 1.0);
  float leading = t * t * (3.0 - 2.0 * t);
  // Trailing dissipation toward the inner rim (heatTrailingFactor mirror).
  float tr = clamp(1.0 - (1.0 - vRadial) / max(1e-6, uTrailingWidth), 0.0, 1.0);
  float trailing = tr * tr * (3.0 - 2.0 * tr);
  // Shimmer flicker (heatFlicker mirror).
  float fast = sin(uTime * uFlickerSpeed + vAngle + uSeed);
  float slow = sin(uTime * uFlickerSpeed * 0.37 + (vAngle + uSeed) * 2.3);
  float flicker = clamp(0.5 + 0.35 * fast + 0.15 * slow, 0.0, 1.0);
  // Color mix (heatColorMix mirror) and alpha (heatWaveAlpha mirror).
  float mixW = clamp(leading * 0.85 + flicker * 0.15, 0.0, 1.0);
  vec3 color = mix(uCoolColor, uHotColor, mixW);
  float alpha = clamp(uOpacity * trailing * flicker * uLifeFade, 0.0, 1.0);
  gl_FragColor = vec4(color, alpha);
  #include <fog_fragment>
}
`;

/** Build one heat-wave surface material (one per pooled slot). */
export function makeHeatWaveMaterial(
  hotColor: string,
  coolColor: string,
  seed = 0,
): ShaderMaterial {
  const uniforms: Record<string, IUniform> = {
    ...UniformsLib.fog,
    uHotColor: { value: new Color(hotColor) },
    uCoolColor: { value: new Color(coolColor) },
    uOpacity: { value: HEAT_WAVE_SURFACE.opacity },
    uHotRimStart: { value: HEAT_WAVE_SURFACE.hotRimStart },
    uTrailingWidth: { value: HEAT_WAVE_SURFACE.trailingWidth },
    uFlickerSpeed: { value: HEAT_WAVE_SURFACE.flickerSpeedRadS },
    uTime: { value: 0 },
    uLifeFade: { value: 1 },
    uSeed: { value: seed },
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
