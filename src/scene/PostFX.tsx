import { useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposerContext } from '@react-three/postprocessing';
import {
  Bloom,
  BrightnessContrast,
  ChromaticAberration,
  EffectComposer,
  HueSaturation,
  N8AO,
  Noise,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import type {
  BrightnessContrastEffect,
  ChromaticAberrationEffect,
  HueSaturationEffect,
  NoiseEffect,
  VignetteEffect,
} from 'postprocessing';
import { Vector2 } from 'three';
import type { QualityPreset } from '@/core/config';
import { HARMONY_CONFIG, getPostPreset } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useHarmonyStore, useSettingsStore, useVisionStore } from '@/core/store';
import { grainOpacity, hueBasis, isAoActive } from '@/core/systems/postfxSettings';
import { MolochF3Override } from '@/scene/boss/MolochF3Override';
import { PulseRevealOutline } from '@/scene/PulseReveal';
import { visionMixState } from '@/scene/vision/visionMix';
import { SchematicOutline } from '@/scene/vision/SchematicOutline';

/** Strong tier index in `HARMONY_FEEDBACK_TIERS` (vignette pulses there). */
const STRONG_TIER_INDEX = HARMONY_CONFIG.feedbackTiers.length - 1;

/** Vignette targets at full harmony feedback intensity (tier 3 bottom). */
const FULL_VIGNETTE = { offset: 0.06, darkness: 1 } as const;
/** Peak aberration px during the "desarme armónico" placeholder spike. */
const DEATH_SPIKE_PX = 2.5;

/**
 * Pipeline de post-procesado listo para el look expresionista:
 * bloom suave (neones/dorados), viñeta (chiaroscuro) y tonemapping ACES.
 * El preset de calidad decide si el pipeline está activo y su coste.
 *
 * Schematic vision (SPEC 04): while `visionActive`, the outline pass is added
 * and the composer's NormalPass is enabled. When off, the effect is fully
 * unmounted and the NormalPass is never created — zero GPU cost (RF-020
 * family). Toggling recreates the composer (its `enableNormalPass` dependency
 * changes), which is a one-shot cost per vision toggle.
 *
 * Harmony feedback (SPEC 05 §1.2, E05 part 3): vignette + chromatic
 * aberration are driven IMPERATIVELY — both effects mount ONCE and the
 * `HarmonyFeedbackDriver` below mutates their uniforms per frame from the
 * `harmonyStore` feedback snapshot. No React state is touched per frame
 * (AGENTS.md rule 1). Curve targets: aberration 0/0.3/0.8/1.5 px by tier;
 * the strong tier's vignette pulses with a time-based sine at the snapshot's
 * heartbeat BPM. `reduceAberration` (settingsStore) scales aberration ×0.5.
 *
 * Vision coexistence: while schematic vision is active the harmony vignette
 * and aberration are attenuated to 0 (the flat B/W schematic look is the
 * whole point of vision mode and a pulsing vignette would fight it); the
 * death spike overrides vision so the disarm effect always reads.
 *
 * Issue #196: adds the 1927-celluloid film grain (subtle Noise, mounted once
 * and gated per frame via `grainOpacity` under `reduceFlicker`/vision) and
 * the per-stratum BrightnessContrast/HueSaturation grading (attenuated by
 * the animated vision mix ramp). Both are written imperatively — no composer
 * rebuild, no per-frame React state.
 */
export function PostFX({ preset, postPresetId }: { preset: QualityPreset; postPresetId: string }) {
  const { bloom, multisampling, ao } = preset.postProcessing;
  // Stratum look (E08 part 2): the quality preset caps the budget (enabled/
  // multisampling), the manifest-referenced stratum preset tunes the look.
  const look = getPostPreset(postPresetId);
  const visionActive = useVisionStore((state) => state.visionActive);
  const vignetteRef = useRef<VignetteEffect>(null);
  const aberrationRef = useRef<ChromaticAberrationEffect>(null);
  const grainRef = useRef<NoiseEffect>(null);
  const brightnessContrastRef = useRef<BrightnessContrastEffect>(null);
  const hueSaturationRef = useRef<HueSaturationEffect>(null);
  // Stable offset Vector2: the driver mutates it in place per frame.
  const aberrationOffset = useMemo(() => new Vector2(0, 0), []);

  return (
    <>
      <EffectComposer
        // autoClear off: required by the selection-based Outline used by the
        // pulse reveal (issue #121); the composer manages its own clearing.
        autoClear={false}
        multisampling={multisampling}
        // Issue #196: CONSTANT per mount (never a function of visionActive).
        // Toggling this prop recreates the whole composer (r3f-postprocessing
        // rebuilds it in an effect keyed on `enableNormalPass`), which hitched
        // every Schematic Vision switch. The NormalPass is created disabled
        // and NormalPassDriver below flips its `enabled` flag per frame, so
        // it costs nothing while vision is off without any rebuild.
        enableNormalPass={preset.postProcessing.enabled}
      >
        {/* Half-res AO (issue #196): grounds architectural crevices (arches,
            columns, riveted beams). Only on the `high` budget; N8AO renders
            its own depth/normal buffers, so it needs no NormalPass. Mounted
            FIRST so the occlusion darkens before bloom selects emissives. */}
        {ao && isAoActive(preset.postProcessing) && (
          <N8AO
            halfRes={ao.halfRes}
            aoRadius={ao.radius}
            intensity={ao.intensity}
            distanceFalloff={ao.distanceFalloff}
            denoiseRadius={ao.denoiseRadius}
            quality={ao.quality}
          />
        )}
        <Bloom
          intensity={bloom.intensity * look.bloom.intensityScale}
          luminanceThreshold={look.bloom.luminanceThreshold}
          luminanceSmoothing={look.bloom.luminanceSmoothing}
          mipmapBlur
        />
        {/* Per-stratum color grading (issue #196): static BrightnessContrast
            + HueSaturation from the stratum preset; the driver attenuates
            both toward identity while Schematic Vision crossfades in. */}
        <BrightnessContrast
          ref={brightnessContrastRef}
          brightness={look.grading.brightness}
          contrast={look.grading.contrast}
        />
        {/* upstream quirk (issue #196): HueSaturation's default SRC blend
            corrupts the merged effect pass (blown-out output). NORMAL at
            opacity 1 is mathematically identical (mix(dst, src, 1) = src). */}
        <HueSaturation
          ref={hueSaturationRef}
          hue={look.grading.hue}
          saturation={look.grading.saturation}
          blendFunction={BlendFunction.NORMAL}
          opacity={1}
        />
        <Vignette ref={vignetteRef} offset={look.vignette.offset} darkness={look.vignette.darkness} />
        <ChromaticAberration ref={aberrationRef} offset={aberrationOffset} />
        {/* 1927-celluloid film grain (issue #196): mounted ONCE; the driver
            writes its blend opacity per frame so the `reduceFlicker` /
            vision gates never rebuild the composer (AGENTS rule 1). */}
        <Noise ref={grainRef} premultiply opacity={look.grain.opacity} blendFunction={BlendFunction.OVERLAY} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        {/* Pulse reveal (SPEC 03 §3.4 effect ④, issue #121): selection-based
            outline of the interactables the last pulse hit; self-idles at
            strength 0 when no reveal window is active. */}
        <PulseRevealOutline />
        {/* F3 expressionist override (SPEC 08 §4, E16 part 6): self-gating —
            mounts the custom B/W+flash effect only during boss phase 3 and
            fades it out on phase exit / defeat. Zero cost otherwise. */}
        <MolochF3Override />
        {visionActive && <SchematicOutline />}
        {/* Issue #196: keeps the NormalPass enabled only while Schematic
            Vision needs it — read imperatively via getState(), so toggling
            vision re-enables the pass without recreating the composer. */}
        <NormalPassDriver />
      </EffectComposer>
      <HarmonyFeedbackDriver
        vignetteRef={vignetteRef}
        aberrationRef={aberrationRef}
        baseVignette={look.vignette}
        grainRef={grainRef}
        gradingRefs={{ brightnessContrast: brightnessContrastRef, hueSaturation: hueSaturationRef }}
        grainBaseOpacity={look.grain.opacity}
        gradingBase={look.grading}
      />
    </>
  );
}

/**
 * Per-frame NormalPass gate (issue #196). The composer's NormalPass is now
 * created once with a CONSTANT `enableNormalPass` (see the EffectComposer
 * props above); this driver flips its `enabled` flag every frame from the
 * vision store snapshot — zero subscriptions, zero rebuilds. When vision is
 * off the pass is skipped inside `composer.render()`, so idle cost is zero.
 */
function NormalPassDriver() {
  const { normalPass } = useContext(EffectComposerContext);
  // Lint-safe alias: the context object itself must never be mutated during
  // render, so the per-frame write goes through a ref holding the same pass.
  const passRef = useRef(normalPass ?? null);
  useEffect(() => {
    passRef.current = normalPass ?? null;
  }, [normalPass]);
  useFrame(() => {
    const normalPassCurrent = passRef.current;
    if (normalPassCurrent) {
      normalPassCurrent.enabled = useVisionStore.getState().visionActive;
    }
  });
  return null;
}

interface HarmonyFeedbackDriverProps {
  vignetteRef: React.RefObject<VignetteEffect | null>;
  aberrationRef: React.RefObject<ChromaticAberrationEffect | null>;
  /** Stratum base vignette (the harmony feedback animates toward full). */
  baseVignette: { offset: number; darkness: number };
  grainRef: React.RefObject<NoiseEffect | null>;
  /** Stratum base grain opacity (issue #196). */
  grainBaseOpacity: number;
  gradingRefs: {
    brightnessContrast: React.RefObject<BrightnessContrastEffect | null>;
    hueSaturation: React.RefObject<HueSaturationEffect | null>;
  };
  /** Stratum base grading values (issue #196), attenuated by vision mix. */
  gradingBase: { brightness: number; contrast: number; hue: number; saturation: number };
}

/**
 * Per-frame uniform writer (renders nothing). Reads the harmony feedback
 * snapshot, the vision flag and `reduceAberration` via `getState()` — all
 * frame-mutable reads, zero subscriptions, zero re-renders. Also owns the
 * 1.2 s "harmonic disarm" visual spike (`harmony:desynced`): a decaying
 * vignette + aberration spike; the final Desynchronization screen is E19.
 *
 * Issue #196 additions: writes the film-grain blend opacity every frame
 * (`grainOpacity` gates it to 0 under `reduceFlicker` or vision — mounted
 * once, never rebuilt) and attenuates the per-stratum grading (brightness/
 * contrast/hue/saturation) with the animated `visionMixState.mix` ramp so
 * the flat B/W schematic look stays untinted during the crossfade.
 */
function HarmonyFeedbackDriver({
  vignetteRef,
  aberrationRef,
  baseVignette,
  grainRef,
  grainBaseOpacity,
  gradingRefs,
  gradingBase,
}: HarmonyFeedbackDriverProps) {
  const size = useThree((state) => state.size);
  const deathSpikeRemainingS = useRef(0);

  useEffect(
    () =>
      gameEvents.on('harmony:desynced', () => {
        deathSpikeRemainingS.current = HARMONY_CONFIG.deathEffectS;
      }),
    [],
  );

  useFrame((state, delta) => {
    const vignette = vignetteRef.current;
    const aberration = aberrationRef.current;
    if (!vignette || !aberration) return;

    const { feedback } = useHarmonyStore.getState();
    // Vision mode wins over the harmony look (see docstring), except the
    // death spike, which must always read.
    const visionAttenuation = useVisionStore.getState().visionActive ? 0 : 1;
    const aberrationScale = useSettingsStore.getState().reduceAberration ? 0.5 : 1;

    // Death spike: linear decay over `deathEffectS`.
    let spike = 0;
    if (deathSpikeRemainingS.current > 0) {
      deathSpikeRemainingS.current = Math.max(0, deathSpikeRemainingS.current - delta);
      spike = deathSpikeRemainingS.current / HARMONY_CONFIG.deathEffectS;
    }

    // Curve intensity (0..1), with the heartbeat-synced pulse on the strong
    // tier: a time-based sine at the snapshot's BPM modulates the vignette.
    let intensity = visionAttenuation * feedback.vignetteIntensity;
    if (feedback.tier === STRONG_TIER_INDEX && intensity > 0) {
      const beatHz = feedback.heartbeatBpm / 60;
      const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * Math.PI * 2 * beatHz);
      intensity = Math.min(1, intensity * (0.8 + 0.4 * pulse));
    }
    intensity = Math.max(intensity, spike);

    const vignetteUniforms = vignette.uniforms;
    const offset = vignetteUniforms.get('offset');
    const darkness = vignetteUniforms.get('darkness');
    if (offset) offset.value = baseVignette.offset + (FULL_VIGNETTE.offset - baseVignette.offset) * intensity;
    if (darkness) darkness.value = baseVignette.darkness + (FULL_VIGNETTE.darkness - baseVignette.darkness) * intensity;

    const aberrationPx = (visionAttenuation * feedback.aberrationPx + spike * DEATH_SPIKE_PX) * aberrationScale;
    // Uniform expects UV-space offset: px over the render height.
    aberration.offset.set(aberrationPx / size.height, aberrationPx / size.height);

    // Film grain (issue #196): pure-function gate — 0 under reduceFlicker or
    // vision, the stratum base opacity otherwise. Death spike overrides so
    // the disarm effect always reads.
    const grain = grainRef.current;
    if (grain) {
      const opacity = grainOpacity(grainBaseOpacity, {
        reduceFlicker: useSettingsStore.getState().reduceFlicker,
        visionActive: useVisionStore.getState().visionActive,
      });
      grain.blendMode.opacity.value = Math.max(opacity, spike * grainBaseOpacity);
    }

    // Per-stratum grading (issue #196): attenuate toward identity (0) with
    // the shared animated vision ramp, so the schematic crossfade stays flat.
    const lookKeep = 1 - visionMixState.mix;
    const bc = gradingRefs.brightnessContrast.current;
    if (bc) {
      const brightness = bc.uniforms.get('brightness');
      const contrast = bc.uniforms.get('contrast');
      if (brightness) brightness.value = gradingBase.brightness * lookKeep;
      if (contrast) contrast.value = gradingBase.contrast * lookKeep;
    }
    const hs = gradingRefs.hueSaturation.current;
    if (hs) {
      // `hue` is a VEC3 uniform (a channel-rotation basis): it must be set as
      // a Vector3 computed from the stratum hue (see `hueBasis`), never as a
      // raw number — that crashed `uniform3fv` every frame (issue #196).
      const hueUniform = hs.uniforms.get('hue');
      if (hueUniform) {
        const basis = hueBasis(gradingBase.hue * lookKeep);
        hueUniform.value.set(basis.x, basis.y, basis.z);
      }
      const saturation = hs.uniforms.get('saturation');
      if (saturation) saturation.value = gradingBase.saturation * lookKeep;
    }
  });

  return null;
}
