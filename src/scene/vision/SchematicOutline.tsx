import { useContext, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposerContext } from '@react-three/postprocessing';
import { Vector2 } from 'three';
import { VISION_CONFIG } from '@/core/config';
import { SchematicOutlineEffect } from './SchematicOutlineEffect';
import { visionMixState } from './visionMix';

/**
 * Mounts the outline effect inside the EffectComposer. Must be rendered ONLY
 * while `visionActive` (the composer then also enables its NormalPass); it is
 * fully unmounted otherwise, so the pass costs nothing when vision is off.
 */
export function SchematicOutline() {
  const { normalPass } = useContext(EffectComposerContext);
  const gl = useThree((state) => state.gl);

  const effect = useMemo(
    () =>
      new SchematicOutlineEffect({
        color: VISION_CONFIG.palette.lines,
        ...VISION_CONFIG.outline,
      }),
    [],
  );

  const bufferSize = useMemo(() => new Vector2(), []);
  useEffect(() => () => effect.dispose(), [effect]);

  useFrame(() => {
    gl.getDrawingBufferSize(bufferSize);
    effect.updateResolution(bufferSize.height);
    effect.setNormalTexture(normalPass?.texture ?? null);
    // Tie line-work intensity to the shared `uVisionMix` ramp (RF-020);
    // written imperatively per frame — no React re-render.
    effect.setVisionMix(visionMixState.mix);
  });

  return <primitive object={effect} dispose={null} />;
}
