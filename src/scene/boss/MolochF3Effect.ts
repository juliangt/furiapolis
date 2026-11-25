import { BlendFunction, Effect } from 'postprocessing';
import { Color, Uniform } from 'three';

/**
 * F3 expressionist post-process override (SPEC 08 §4 — E16 part 6, issue
 * #17): B/W HIGH-CONTRAST + red/gold heartbeat flashes.
 *
 * Runs as a custom `postprocessing` Effect inside the SHARED EffectComposer
 * (same pattern as `SchematicOutlineEffect`, issue #5 override machinery):
 * the library has no "desaturate + crush + tint" effect out of the box, and
 * mounting it only while the gate is active keeps the pass at zero GPU cost
 * outside the boss finale (the composer rebuild on mount/unmount is a
 * one-shot cost per phase transition, mirroring the vision NormalPass
 * toggle in `PostFX`).
 *
 * The per-frame uniforms (`mixAmount`, `flashAmount`, `flashColor`) are
 * written IMPERATIVELY by `MolochF3Override`'s driver — no React state in
 * the frame loop (AGENTS.md rule 1).
 */
const FRAGMENT_SHADER = /* glsl */ `
  uniform float mixAmount;
  uniform float flashAmount;
  uniform vec3 flashColor;
  uniform float contrast;
  uniform float blackFloor;

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    // Expressionist B/W: Rec.709 luminance through a high-contrast curve
    // (pivot 0.5), then crushed blacks (subtract-and-expand floor) for the
    // chiaroscuro read.
    float lum = dot(inputColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    float bw = clamp((lum - 0.5) * contrast + 0.5, 0.0, 1.0);
    bw = clamp((bw - blackFloor) / (1.0 - blackFloor), 0.0, 1.0);

    // mixAmount ramps color -> B/W on phase entry and back on exit/defeat;
    // the flash blends toward the alternating red/gold accent WITHIN the
    // overridden look only (so the destellos never leak past the phase).
    vec3 color = mix(inputColor.rgb, vec3(bw), mixAmount);
    color = mix(color, flashColor, flashAmount * mixAmount);
    outputColor = vec4(color, inputColor.a);
  }
`;

/** Tunables — mirrored from `BOSS_CONFIG.f3Override` (numbers only). */
export interface MolochF3EffectParams {
  contrast: number;
  blackFloor: number;
}

export class MolochF3Effect extends Effect {
  constructor(params: MolochF3EffectParams) {
    super('MolochF3Effect', FRAGMENT_SHADER, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ['mixAmount', new Uniform(0)],
        ['flashAmount', new Uniform(0)],
        ['flashColor', new Uniform(new Color(1, 0, 0))],
        ['contrast', new Uniform(params.contrast)],
        ['blackFloor', new Uniform(params.blackFloor)],
      ]),
    });
  }

  /** B/W ramp (0 = full color, 1 = full expressionist override). */
  setMix(mix: number): void {
    const uniform = this.uniforms.get('mixAmount');
    if (uniform && uniform.value !== mix) uniform.value = mix;
  }

  /** Heartbeat flash blend (0..`flashIntensity`). */
  setFlash(amount: number): void {
    const uniform = this.uniforms.get('flashAmount');
    if (uniform && uniform.value !== amount) uniform.value = amount;
  }

  /** Current flash accent (red / gold, alternating per beat). */
  setFlashColor(hex: string): void {
    const uniform = this.uniforms.get('flashColor');
    const color = uniform?.value as Color | undefined;
    if (color) color.set(hex);
  }
}
