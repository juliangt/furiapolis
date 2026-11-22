import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { QualityPreset } from '@/core/config';

/**
 * Pipeline de post-procesado listo para el look expresionista:
 * bloom suave (neones/dorados), viñeta (chiaroscuro) y tonemapping ACES.
 * El preset de calidad decide si el pipeline está activo y su coste.
 */
export function PostFX({ preset }: { preset: QualityPreset }) {
  const { bloom, multisampling } = preset.postProcessing;

  return (
    <EffectComposer multisampling={multisampling}>
      <Bloom
        intensity={bloom.intensity}
        luminanceThreshold={bloom.luminanceThreshold}
        luminanceSmoothing={0.2}
        mipmapBlur
      />
      <Vignette offset={0.22} darkness={0.85} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
