import { Physics } from '@react-three/rapier';
import { BlenderAsset } from '@/assets-pipeline';
import { PHYSICS_CONFIG, QUALITY_CONFIG, WORLD_PALETTE } from '@/core/config';
import { useDebugStore, useGameStore, useSettingsStore } from '@/core/store';
import { BaseActor, InteractiveNode } from '@/entities';
import { PhysicsStatsSampler } from './PhysicsStatsSampler';
import { CameraRig } from './CameraRig';
import { GameClockDriver } from './GameClockDriver';
import { HarmonyDeathSystem } from './HarmonyDeathSystem';
import { EnvironmentRig } from './EnvironmentRig';
import { PostFX } from './PostFX';
import { WorldBounds } from './WorldBounds';
import { SandboxScene } from './sandbox/SandboxScene';
import { FrequencyScene } from './sandbox/FrequencyScene';
import { KitShowcase } from './sandbox/KitShowcase';
import { Level01 } from './levels/level-01/Level01';
import { SchematicVision } from './vision/SchematicVision';
import { forceInputDevice } from '@/core/input';

/**
 * Dev-only scene switch: `?scene=sandbox` loads the game-feel graybox
 * sandbox (E02 part 6), `?scene=frequency` the FrequencyNode sandbox
 * (E03 part 3), `?scene=kit` the modular-kit showcase (E06 part 6) and
 * `?scene=level1` the level-01 graybox (E07 part 1) instead of the scaffold
 * demo. Statically evaluated so production builds never even read the query
 * string — the sandboxes and the dev level entry are unreachable outside
 * dev. NOTE: the real campaign flow (default experience = current level,
 * advance on `level:completed`) lands with E07 part 6; until then the
 * scaffold demo remains the default.
 */
const SANDBOX_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'sandbox';
const FREQUENCY_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'frequency';
const KIT_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'kit';
const LEVEL1_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'level1';

/**
 * Dev-only glyph preview bridge (SPEC 11 §6, issue #40 E07e part 2):
 * `?device=gamepad` forces the last-device state so pad glyphs (LB, X…)
 * render without hardware; `?device=keyboard` forces key names. Production
 * builds never read the query string — real device detection is the only
 * path there.
 */
{
  const deviceParam =
    import.meta.env.DEV && new URLSearchParams(window.location.search).get('device');
  if (deviceParam === 'gamepad' || deviceParam === 'keyboard') forceInputDevice(deviceParam);
}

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
      {/*
        Game clock driver (RF-137): mounted BEFORE everything else so its
        useFrame subscription (mount order = execution order) precedes all
        gameplay consumers — see the file docstring.
      */}
      <GameClockDriver />

      <EnvironmentRig />

      {/*
        Schematic vision system (SPEC 04, E04 phase 1): mounted once for every
        scene. Renders nothing; while `visionActive` it flattens eligible
        meshes into the shared B/W schematic material (see file docstring).
      */}
      <SchematicVision />

      {/*
        Desynchronization death flow placeholder (E05 part 3): on
        `harmony:desynced` disables input for 1.2 s ("desarme armónico") and
        restores Stability afterwards (the E19 death screen replaces this).
      */}
      <HarmonyDeathSystem />

      {/*
        Mundo físico siempre activo (base preparada). La pausa del HUD
        solo cambia `phase` en el store: nada de la escena se toca a mano.
      */}
      <Physics
        gravity={PHYSICS_CONFIG.gravity}
        debug={physicsDebugVisible}
        paused={phase === 'paused'}
      >
        {/*
          CameraRig vive dentro de <Physics>: su modo `orbit-player` consume
          `useRapier()` (raycast del boom), que lanza fuera del contexto.
        */}
        <CameraRig />
        {/*
          Presupuesto de física (E07c parte 7, SPEC 13 §13): dev-only, mide
          colliders/cinemáticos/raycasts/tiempo de paso → DebugPanel.
        */}
        <PhysicsStatsSampler />
        {LEVEL1_ACTIVE ? (
          /* Level-01 graybox (E07 part 1): declarative composition from the
             level manifest + data file (see scene/levels/levelFramework.tsx). */
          <Level01 />
        ) : KIT_SCENE_ACTIVE ? (
          /* Kit showcase: static visual scene (E06 part 6) — one instance of
             each of the 20 kit pieces + assembly demos, no physics bodies. */
          <KitShowcase />
        ) : FREQUENCY_SCENE_ACTIVE ? (
          /* FrequencyNode sandbox: builds its own floor/bounds and instantiates
             emitters/receivers from a data array (issue #4 part 3). */
          <FrequencyScene />
        ) : SANDBOX_ACTIVE ? (
          /* Graybox sandbox: builds its own floor/bounds (kill pit needs a
             hole in the ground, so WorldBounds' solid floor is replaced). */
          <SandboxScene />
        ) : (
          <>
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
          </>
        )}
      </Physics>

      {!SANDBOX_ACTIVE && !FREQUENCY_SCENE_ACTIVE && !KIT_SCENE_ACTIVE && (
        <>
          {/* Escenografía desde el pipeline de Blender (manifiesto de assets). */}
          <BlenderAsset asset="test.monolith" position={[0, 0, 0]} />
          <BlenderAsset asset="test.crate" position={[-6.5, 0.475, 4]} />

          {/* Nodos interactivos genéricos: solo emiten eventos al bus. */}
          <InteractiveNode id="node.beacon.1" label="Baliza oeste" position={[-10, 1.5, -7]} />
          <InteractiveNode id="node.beacon.2" label="Baliza este" position={[11, 1.5, 8]} />
        </>
      )}

      {preset.postProcessing.enabled && <PostFX preset={preset} />}
    </>
  );
}
