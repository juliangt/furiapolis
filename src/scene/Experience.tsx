import { Physics } from '@react-three/rapier';
import { BlenderAsset } from '@/assets-pipeline';
import { PHYSICS_CONFIG, QUALITY_CONFIG, WORLD_PALETTE } from '@/core/config';
import { useDebugStore, useGameStore, useSettingsStore } from '@/core/store';
import { BaseActor, InteractiveNode } from '@/entities';
import { CameraRig } from './CameraRig';
import { EnvironmentRig } from './EnvironmentRig';
import { PostFX } from './PostFX';
import { WorldBounds } from './WorldBounds';

/**
 * Composición principal de la escena. Este archivo NO contiene lógica:
 * une rigs (entorno, cámara), el mundo físico y los assets del pipeline.
 * El preset de calidad condiciona post-procesado y sombras vía config.
 */
export function Experience() {
  const quality = useSettingsStore((state) => state.quality);
  const physicsDebugVisible = useDebugStore((state) => state.physicsDebugVisible);
  const phase = useGameStore((state) => state.phase);
  const preset = QUALITY_CONFIG[quality];

  return (
    <>
      <EnvironmentRig />
      <CameraRig />

      {/*
        Mundo físico siempre activo (base preparada). La pausa del HUD
        solo cambia `phase` en el store: nada de la escena se toca a mano.
      */}
      <Physics
        gravity={PHYSICS_CONFIG.gravity}
        debug={physicsDebugVisible}
        paused={phase === 'paused'}
      >
        <WorldBounds />
        {/* Cuerpos de prueba mínimos: demuestran el bucle física → render. */}
        <BaseActor
          id="fixture.cube.1"
          kind="prop"
          shape="cube"
          color={WORLD_PALETTE.accentGold}
          position={[-4.5, 8, 2]}
        />
        <BaseActor
          id="fixture.cube.2"
          kind="prop"
          shape="cube"
          color="#56648f"
          position={[4.5, 11, -1.5]}
        />
        <BaseActor
          id="fixture.sphere.1"
          kind="prop"
          shape="sphere"
          color={WORLD_PALETTE.accentSteel}
          position={[0.5, 14, 3.5]}
        />
      </Physics>

      {/* Escenografía desde el pipeline de Blender (manifiesto de assets). */}
      <BlenderAsset asset="test.monolith" position={[0, 0, 0]} />
      <BlenderAsset asset="test.crate" position={[-6.5, 0.475, 4]} />

      {/* Nodos interactivos genéricos: solo emiten eventos al bus. */}
      <InteractiveNode id="node.beacon.1" label="Baliza oeste" position={[-10, 1.5, -7]} />
      <InteractiveNode id="node.beacon.2" label="Baliza este" position={[11, 1.5, 8]} />

      {preset.postProcessing.enabled && <PostFX preset={preset} />}
    </>
  );
}
