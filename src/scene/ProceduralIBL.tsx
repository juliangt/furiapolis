/* eslint-disable react-hooks/immutability -- engine interop: assigning
   scene.environment / environmentIntensity is the documented IBL contract
   (issue #191); three.js owns the object graph, React state is not involved. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PMREMGenerator, type Scene as ThreeScene, type WebGLRenderTarget } from 'three';
import { getGameDelta } from '@/core/time';
import {
  createEnvironmentStudio,
  disposeEnvironmentStudio,
  environmentIntensityForFrame,
  iblPanelsFromLighting,
  type IBLSourceLighting,
} from './iblEnvironment';
import { visionMixState } from './vision/visionMix';

/**
 * Procedural per-stratum IBL (issue #191): renders the derived studio
 * scene through `PMREMGenerator` ONCE on mount and assigns the result to
 * `scene.environment`, then animates `scene.environmentIntensity` per frame
 * (base config value, zeroed during Schematic Vision). Everything is
 * disposed on unmount / palette change: PMREM, render target and studio.
 */
export function ProceduralIBL({
  lighting,
  intensity,
}: {
  lighting: IBLSourceLighting;
  intensity: number;
}) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene) as ThreeScene;
  const studioRef = useRef<ThreeScene | null>(null);
  const envTextureRef = useRef<WebGLRenderTarget | null>(null);

  const panels = useMemo(() => iblPanelsFromLighting(lighting), [lighting]);

  useEffect(() => {
    const studio = createEnvironmentStudio(panels);
    studioRef.current = studio;
    const pmrem = new PMREMGenerator(gl);
    const target = pmrem.fromScene(studio, 0.04);
    envTextureRef.current = target;
    scene.environment = target.texture;
    return () => {
      scene.environment = null;
      scene.environmentIntensity = 0;
      target.dispose();
      pmrem.dispose();
      disposeEnvironmentStudio(studio);
      studioRef.current = null;
      envTextureRef.current = null;
    };
  }, [gl, scene, panels]);

  useFrame(() => {
    // Issue #187 convention: frozen while paused (nothing to animate anyway).
    if (getGameDelta() === 0) return;
    scene.environmentIntensity = environmentIntensityForFrame(intensity, visionMixState.mix);
  });

  return null;
}
