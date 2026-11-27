import { CuboidCollider, CylinderCollider, Physics, RigidBody } from '@react-three/rapier';
import { BlenderAsset } from '@/assets-pipeline';
import { PHYSICS_CONFIG, QUALITY_CONFIG, WORLD_PALETTE, getLevelConfig } from '@/core/config';
import { useCampaignStore, useDebugStore, useGameStore, useSettingsStore } from '@/core/store';
import { BaseActor, InteractiveNode } from '@/entities';
import { PhysicsStatsSampler } from './PhysicsStatsSampler';
import { CameraRig } from './CameraRig';
import { GameClockDriver } from './GameClockDriver';
import { HarmonyDeathSystem } from './HarmonyDeathSystem';
import { EnvironmentRig } from './EnvironmentRig';
import { PostFX } from './PostFX';
import { WorldBounds } from './WorldBounds';
import { SandboxScene } from './sandbox/SandboxScene';
import { BalanceDemoScene } from './sandbox/BalanceDemoScene';
import { FrequencyScene } from './sandbox/FrequencyScene';
import { KitShowcase } from './sandbox/KitShowcase';
import { StealthProtoScene } from './sandbox/StealthProtoScene';
import { MovingPlatformRoom } from './sandbox/MovingPlatformRoom';
import { WaterChamberRoom } from './sandbox/WaterChamberRoom';
import { TurretTestRoom } from './sandbox/TurretTestRoom';
import { ShadowRoom } from './sandbox/ShadowRoom';
import { TeatroRoom } from './sandbox/TeatroRoom';
import { GravityRoom } from './sandbox/GravityRoom';
import { Puz07Room } from './sandbox/Puz07Room';
import { SwarmRoom } from './sandbox/SwarmRoom';
import { LabRoom } from './sandbox/LabRoom';
import { BaroloRoom } from './sandbox/BaroloRoom';
import { CampaignScene } from './CampaignScene';
import { SchematicVision } from './vision/SchematicVision';
import { VisionBackground } from './vision/VisionBackground';
import { RenderPerfProbe } from './RenderPerfProbe';
import { forceInputDevice } from '@/core/input';

/**
 * Dev-only scene switch: `?scene=sandbox` loads the game-feel graybox
 * sandbox (E02 part 6), `?scene=frequency` the FrequencyNode sandbox
 * (E03 part 3), `?scene=kit` the modular-kit showcase (E06 part 6) and
 * `?scene=demo` the original scaffold demo (physics fixtures + beacons).
 * Statically evaluated so production builds never even read the query
 * string — the sandboxes and the scaffold demo are unreachable outside
 * dev. Campaign default (E07e part 3): without `?scene=` every build
 * composes the saved campaign level (or N1 on a new game) via
 * `CampaignScene` — `?scene=level1` is gone because the campaign default
 * already boots N1.
 */
const SANDBOX_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'sandbox';
const FREQUENCY_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'frequency';
const KIT_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'kit';
const DEMO_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'demo';
/**
 * La Balanza A/B demo room (E08 part 5, issue #9): `?scene=balance` renders
 * the SAME room under the decision seeded by `?decision=cristal|hierro`
 * (dev-only bridge — the scene seeds `balanceStore` on mount). Statically
 * dev-gated like the other sandboxes: production never reads the query.
 */
const BALANCE_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'balance';
/**
 * Stealth detection-model prototype room (SPEC 07 §0.1 D-17, E09 part 0,
 * issue #10): `?scene=stealth` — three-condition prototype (cone + line of
 * sight + illumination) with dev bridges (`__stealthProto`, `__tpTest`,
 * `__setFocus`). Statically dev-gated like the other sandboxes.
 */
const STEALTH_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'stealth';
/**
 * MovingPlatform verification room (E11 N3 / issue #12 part 1):
 * `?scene=platforms` — linear barquilla + rotor + ring containers, all
 * slowed by a MEDIA injection into `rx.n3.plataforma` (RF-134/RF-016 over
 * the KinematicCarrier carry contract). Statically dev-gated.
 */
const PLATFORMS_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'platforms';

/**
 * WaterChamber verification room (E12 N4, issue #13 part 1):
 * `?scene=water` — sealed chamber with a pump-driven animated water level
 * (rx.n4.bomba: phase +1 fills, phase −1 drains) and floating platforms
 * riding the SPEC 13 §5 carry contract. Statically dev-gated.
 */
const WATER_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'water';

/**
 * Turret TEST ROOM (E13 part 1, issue #14): `?scene=turret` — ENM-03
 * Searchlight Turret proving ground (sweep → lock → absorb → frozen, beam
 * occlusion). Statically dev-gated like the other sandboxes.
 */
const TURRET_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'turret';

/**
 * Shadow VERIFICATION ROOM (E13 part 2, issue #14): `?scene=shadow` — the
 * ShadowCaster reflector whose REAL shadow breaks Watcher detection (D-17:
 * reflector as a light focus + LOS), plus the proximity shadow budget.
 * Statically dev-gated like the other sandboxes.
 */
const SHADOW_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'shadow';

/**
 * Teatro Colón VALIDATION ROOM (E14 part 3, issue #15): `?scene=teatro` —
 * resonance chain + conduits (order hint), 3 desynced mobile boxes and the
 * rotating stage (angular carry), all around the PUZ-06-A chain fixture.
 * Statically dev-gated like the other sandboxes.
 */
const TEATRO_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'teatro';

/**
 * GravityZone VALIDATION ROOM (E15 part 1, issue #16): `?scene=gravity` —
 * low-g column (0.3×), heavy strip (2×, priority overlap) and a coil-gated
 * zone (frequency:emitter-changed wiring), for the altered-gravity system.
 * Statically dev-gated like the other sandboxes.
 */
const GRAVITY_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'gravity';

/**
 * PUZ-07 VALIDATION ROOM (E15 part 2, issue #16): `?scene=puz07` — the
 * 0.3× vertical jump course (PUZ-07-A) + the under-walkway inverted-fallback
 * stretch (PUZ-07-B), with checkpoint pads, latch triggers and a kill
 * volume, for the part-2 puzzles. Statically dev-gated like the others.
 */
const PUZ07_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'puz07';

/**
 * Spark Swarm VALIDATION ROOM (E15 part 3, issue #16): `?scene=swarm` — the
 * ENM-04 emergent threat (wander → seek → discharge FSM): ignores a player
 * with empty high slots, hunts a filled alta slot (hunt cue), 30/contact
 * electric damage, and the armed lightning rod dissipating it (RF-064).
 * Statically dev-gated like the others.
 */
const SWARM_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'swarm';

/**
 * VARGA LAB VALIDATION ROOM (E15 part 4, issue #16): `?scene=lab` — the
 * PUZ-07-C coil-stretch corridor (swarm pressure + rod safe corridors +
 * PUZ-07-C latch) and PUZ-07-D, Varga's 3-step emitter disconnection with
 * the per-step Watcher setback and the scripted non-combat confrontation
 * (E09b story pipeline + CHR-03 NPC). Statically dev-gated like the others.
 */
const LAB_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'lab';

/**
 * BAROLO-ROTWANG VERTIGO ROOM (E15 part 5, issue #16): `?scene=barolo` — the
 * tower's verticality art as reusable level-07 blocks: stacked helical
 * stairs + chained crystal walkways + fog below + cota signage, with ONE
 * kill volume and module-split checkpoints (fall cost ≤ 60 s, measured).
 * Statically dev-gated like the others.
 */
const BAROLO_SCENE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('scene') === 'barolo';

/**
 * Draw-call attribution probe (issue #47 phase 1): `?perf=1` mounts the
 * dev-only `RenderPerfProbe` (`window.__renderBreakdown()`). Statically
 * dev-gated like the scene flags.
 */
const PERF_PROBE_ACTIVE =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('perf') === '1';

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
  const levelId = useCampaignStore((state) => state.levelId);
  const preset = QUALITY_CONFIG[quality];

  // Campaign scene = default branch (see flags below). Campaign levels own
  // their lighting/fog via the manifest (`LevelAmbience`), so the global
  // scaffold rig is skipped there — otherwise the two rigs would stack.
  const CAMPAIGN_SCENE_ACTIVE =
    !KIT_SCENE_ACTIVE &&
    !FREQUENCY_SCENE_ACTIVE &&
    !SANDBOX_ACTIVE &&
    !DEMO_ACTIVE &&
    !BALANCE_SCENE_ACTIVE &&
    !STEALTH_SCENE_ACTIVE &&
    !PLATFORMS_SCENE_ACTIVE &&
    !WATER_SCENE_ACTIVE &&
    !TURRET_SCENE_ACTIVE &&
    !SHADOW_SCENE_ACTIVE &&
    !TEATRO_SCENE_ACTIVE &&
    !GRAVITY_SCENE_ACTIVE &&
    !PUZ07_SCENE_ACTIVE;

  // Stratum postFX preset (E08 part 2): campaign levels reference it from
  // the manifest; dev sandboxes keep the neutral scaffold look.
  const postPresetId = CAMPAIGN_SCENE_ACTIVE
    ? getLevelConfig(levelId).ambience.postPreset
    : 'neutral';

  return (
    <>
      {/*
        Game clock driver (RF-137): mounted BEFORE everything else so its
        useFrame subscription (mount order = execution order) precedes all
        gameplay consumers — see the file docstring.
      */}
      <GameClockDriver />

      {!CAMPAIGN_SCENE_ACTIVE && <EnvironmentRig />}

      {/*
        Schematic vision system (SPEC 04, E04 phase 1): mounted once for every
        scene. Renders nothing; while `visionActive` it flattens eligible
        meshes into the shared B/W schematic material (see file docstring).
      */}
      <SchematicVision />
      {/*
        Technical grid background (SPEC 04 §3, issue #128): camera-following
        backdrop visible only while Vision is active.
      */}
      <VisionBackground />
      {PERF_PROBE_ACTIVE && <RenderPerfProbe />}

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
        {KIT_SCENE_ACTIVE ? (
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
        ) : BALANCE_SCENE_ACTIVE ? (
          /* La Balanza A/B demo room (E08 part 5): same content under the
             ?decision= seed — carrier speed, steam cycle, fog density and
             lamp emissive all read the matrix-scaled params. */
          <BalanceDemoScene />
        ) : STEALTH_SCENE_ACTIVE ? (
          /* Stealth detection prototype (E09 part 0): graybox watcher sweeps
             a 60°×20 m cone; detection = cone AND line of sight AND lit by
             the zone reflector (SPEC 07 §0.1 D-17 validation room). */
          <StealthProtoScene />
        ) : PLATFORMS_SCENE_ACTIVE ? (
          /* MovingPlatform verification room (E11 N3 / issue #12 part 1):
             linear barquilla + rotor + ring, frequency-governed slowdown. */
          <MovingPlatformRoom />
        ) : WATER_SCENE_ACTIVE ? (
          /* WaterChamber verification room (E12 N4 / issue #13 part 1):
             sealed chamber, pump-driven water level, floating platforms. */
          <WaterChamberRoom />
        ) : TURRET_SCENE_ACTIVE ? (
          /* Turret verification room (E13 part 1 / issue #14): ENM-03
             sweep → lock → absorb → frozen, occluded beam volume. */
          <TurretTestRoom />
        ) : SHADOW_SCENE_ACTIVE ? (
          /* Shadow verification room (E13 part 2 / issue #14): ShadowCaster
             reflector — its real shadow breaks watcher detection; proximity
             shadow budget. */
          <ShadowRoom />
        ) : TEATRO_SCENE_ACTIVE ? (
          /* Teatro Colón validation room (E14 part 3 / issue #15): chain +
             conduits + desynced boxes + rotating stage (angular carry). */
          <TeatroRoom />
        ) : GRAVITY_SCENE_ACTIVE ? (
          /* GravityZone validation room (E15 part 1 / issue #16): low-g
             column + heavy strip (priority overlap) + coil-gated zone. */
          <GravityRoom />
        ) : PUZ07_SCENE_ACTIVE ? (
          /* PUZ-07 validation room (E15 part 2 / issue #16): 0.3× jump
             course + under-walkway inverted-fallback stretch. */
          <Puz07Room />
        ) : SWARM_SCENE_ACTIVE ? (
          /* Spark Swarm validation room (E15 part 3 / issue #16): ENM-04
             hunt semantics + lightning-rod dissipation (RF-064). */
          <SwarmRoom />
        ) : LAB_SCENE_ACTIVE ? (
          /* Varga lab validation room (E15 part 4 / issue #16): PUZ-07-C
             swarm-management corridor + PUZ-07-D 3-step disconnection with
             per-step Watcher setbacks + the Varga confrontation. */
          <LabRoom />
        ) : BAROLO_SCENE_ACTIVE ? (
          /* Barolo-Rotwang vertigo room (E15 part 5 / issue #16): stacked
             helical stairs + crystal walkways + fog below + cota signage;
             falls → kill volume → nearest checkpoint (≤ 60 s). */
          <BaroloRoom />
        ) : DEMO_ACTIVE ? (
          /* Scaffold demo (dev-only since E07e part 3): WorldBounds' solid
             floor + minimal physics fixtures demonstrating the physics →
             render loop. */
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
        ) : (
          /* Campaign flow (E07e part 3): the saved level — or N1 on a new
             game — composed from the manifest registry; advances on
             `level:completed` and shows the end-of-demo panel at the end
             (see CampaignScene + campaignStore). */
          <CampaignScene />
        )}
      </Physics>

      {DEMO_ACTIVE && (
        <>
          {/* Escenografía desde el pipeline de Blender (manifiesto de assets). */}
          {/* Dev fixtures with explicit fixed proxies (issue #84): solid
              shapes in the player band must not be walk-through, even in the
              demo. Boxes from the real .glb bboxes (monolith 4.4×13.6×4.4
              cylinder; crate 0.94 cube at y 0.475). */}
          <RigidBody type="fixed" colliders={false} position={[0, 0, 0]}>
            <CylinderCollider args={[6.8, 2.2]} position={[0, 6.8, 0]} />
          </RigidBody>
          <BlenderAsset asset="test.monolith" position={[0, 0, 0]} />
          <RigidBody type="fixed" colliders={false} position={[-6.5, 0.475, 4]}>
            <CuboidCollider args={[0.47, 0.47, 0.47]} />
          </RigidBody>
          <BlenderAsset asset="test.crate" position={[-6.5, 0.475, 4]} />

          {/* Nodos interactivos genéricos: solo emiten eventos al bus. */}
          <InteractiveNode id="node.beacon.1" label="Baliza oeste" position={[-10, 1.5, -7]} />
          <InteractiveNode id="node.beacon.2" label="Baliza este" position={[11, 1.5, 8]} />
        </>
      )}

      {preset.postProcessing.enabled && <PostFX preset={preset} postPresetId={postPresetId} />}
    </>
  );
}
