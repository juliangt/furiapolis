import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, ChromaticAberration, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { ChromaticAberrationEffect, VignetteEffect } from 'postprocessing';
import { Vector2 } from 'three';
import type { QualityPreset } from '@/core/config';
import { HARMONY_CONFIG, getPostPreset } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useHarmonyStore, useSettingsStore, useVisionStore } from '@/core/store';
import { MolochF3Override } from '@/scene/boss/MolochF3Override';
import { PulseRevealOutline } from '@/scene/PulseReveal';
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
 */
export function PostFX({ preset, postPresetId }: { preset: QualityPreset; postPresetId: string }) {
  const { bloom, multisampling } = preset.postProcessing;
  // Stratum look (E08 part 2): the quality preset caps the budget (enabled/
  // multisampling), the manifest-referenced stratum preset tunes the look.
  const look = getPostPreset(postPresetId);
  const visionActive = useVisionStore((state) => state.visionActive);
  const vignetteRef = useRef<VignetteEffect>(null);
  const aberrationRef = useRef<ChromaticAberrationEffect>(null);
  // Stable offset Vector2: the driver mutates it in place per frame.
  const aberrationOffset = useMemo(() => new Vector2(0, 0), []);

  return (
    <>
      <EffectComposer
        // autoClear off: required by the selection-based Outline used by the
        // pulse reveal (issue #121); the composer manages its own clearing.
        autoClear={false}
        multisampling={multisampling}
        enableNormalPass={visionActive}
      >
        <Bloom
          intensity={bloom.intensity * look.bloom.intensityScale}
          luminanceThreshold={look.bloom.luminanceThreshold}
          luminanceSmoothing={look.bloom.luminanceSmoothing}
          mipmapBlur
        />
        <Vignette ref={vignetteRef} offset={look.vignette.offset} darkness={look.vignette.darkness} />
        <ChromaticAberration ref={aberrationRef} offset={aberrationOffset} />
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
      </EffectComposer>
      <HarmonyFeedbackDriver
        vignetteRef={vignetteRef}
        aberrationRef={aberrationRef}
        baseVignette={look.vignette}
      />
    </>
  );
}

interface HarmonyFeedbackDriverProps {
  vignetteRef: React.RefObject<VignetteEffect | null>;
  aberrationRef: React.RefObject<ChromaticAberrationEffect | null>;
  /** Stratum base vignette (the harmony feedback animates toward full). */
  baseVignette: { offset: number; darkness: number };
}

/**
 * Per-frame uniform writer (renders nothing). Reads the harmony feedback
 * snapshot, the vision flag and `reduceAberration` via `getState()` — all
 * frame-mutable reads, zero subscriptions, zero re-renders. Also owns the
 * 1.2 s "harmonic disarm" visual spike (`harmony:desynced`): a decaying
 * vignette + aberration spike; the final Desynchronization screen is E19.
 */
function HarmonyFeedbackDriver({ vignetteRef, aberrationRef, baseVignette }: HarmonyFeedbackDriverProps) {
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
  });

  return null;
}
