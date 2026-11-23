import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { QualityPreset } from '@/core/config';
import { useVisionStore } from '@/core/store';
import { SchematicOutline } from '@/scene/vision/SchematicOutline';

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
 */
export function PostFX({ preset }: { preset: QualityPreset }) {
  const { bloom, multisampling } = preset.postProcessing;
  const visionActive = useVisionStore((state) => state.visionActive);

  return (
    <EffectComposer multisampling={multisampling} enableNormalPass={visionActive}>
      <Bloom
        intensity={bloom.intensity}
        luminanceThreshold={bloom.luminanceThreshold}
        luminanceSmoothing={0.2}
        mipmapBlur
      />
      <Vignette offset={0.22} darkness={0.85} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {visionActive && <SchematicOutline />}
    </EffectComposer>
  );
}
