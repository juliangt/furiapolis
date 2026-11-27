import { Fragment, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, type DirectionalLight, Object3D as ThreeObject3D } from 'three';
import { CuboidCollider, CylinderCollider, RigidBody, useRapier } from '@react-three/rapier';
import { BlenderAsset } from '@/assets-pipeline';
import { getColliderPreset } from '@/assets-pipeline/registry';
import type { ColliderPreset, ColliderShape, ModelAssetId } from '@/assets-pipeline/registry';
import type { LevelDefinition, LevelAmbience as LevelAmbienceData, Vec3 } from '@/core/config';
import { QUALITY_CONFIG, DECORATION_PRESETS } from '@/core/config';
import type { InstancedMesh, Mesh, Object3D } from 'three';
import { AdditiveBlending, BoxGeometry, CylinderGeometry, Matrix4, MeshStandardMaterial, NormalBlending } from 'three';
import { VISION_CONFIG } from '@/core/config';
import { buildDecorInstanceGroups } from './decorationInstances';
import type { DecorInstanceGroup, DecorRun } from './decorationInstances';
import { useBlenderModel } from '@/assets-pipeline/loaders';
import { buildKitBatchGroups, collectKitSubmeshes } from './kitInstances';
import type { KitBatchGroup } from './kitInstances';
import { gameEvents } from '@/core/events';
import {
  useCheckpointStore,
  useSaveStore,
  useSettingsStore,
  useToolStore,
  type ToolMode,
} from '@/core/store';
import { classifyBand } from '@/core/systems/frequency';
import { targetingRuntime } from '@/core/systems/targeting';
import { getGameDelta } from '@/core/time';
import { shadowFollowTransform } from '../shadowFollowMath';
import { makeSoftVolumetricMaterial } from '../softVolumetricMaterial';
import { SHAFT_BEAM } from '../volumetricBeamMath';
import { countPhysicsWorld, physicsBudgetSample } from '../physicsBudget';
import { playerRuntime, requestTeleport } from '@/entities/playerRuntime';
import { TargetingSystem } from '../TargetingSystem';
import { InteractionSystem } from '../InteractionSystem';
import { InteractionMarkers } from '../InteractionMarkers';
import { AbsorbSystem } from '../AbsorbSystem';
import { InjectSystem } from '../InjectSystem';
import { InvertSystem } from '../InvertSystem';
import { DiscardSystem } from '../DiscardSystem';
import { PulseSystem } from '../PulseSystem';
import { SpatialAudioSystem } from '../SpatialAudioSystem';
import { FogDissipator } from '../FogDissipator';
import { ProceduralIBL } from '../ProceduralIBL';
import { FrequencyVfx } from '../FrequencyVfx';

/**
 * ===========================================================================
 * LEVEL FRAMEWORK — the reusable pattern every level module follows (E07
 * part 1 / SPEC 02 §2.5, SPEC 09 "Convención de construcción").
 * ===========================================================================
 *
 * A level = DATA (core + level data file) + THIN COMPOSITION (one JSX file).
 * No rule logic lives in the scene — rules stay in `core/`.
 *
 * HOW TO ADD A LEVEL (copy this for level-02+):
 *
 *   1. core: append a `LevelDefinition` to `LEVELS` in
 *      `src/core/config/levels.config.ts` (id, stratum ambience, spawn,
 *      station ids, puzzle ids).
 *   2. data: create `src/scene/levels/level-NN/level-NN.data.ts` — plain
 *      arrays of transforms (kit pieces, FrequencyNodes, DamageVolumes,
 *      CalibrationStations, KillVolumes, signs). NO logic, only transforms
 *      and ids. Spawn camera mode + baseline checkpoint come from
 *      `LEVEL_NN` config via the helpers here.
 *   3. entry: create `src/scene/levels/level-NN/LevelNN.tsx` — a thin JSX
 *      component that maps the data arrays onto the shared pieces:
 *
 *        <LevelSpawn level={LEVEL_NN} position={spawn} />   (helpers below)
 *        <LevelAmbience ambience={LEVEL_NN.ambience} />     (fog + accents)
 *        <LevelKit pieces={LEVEL_01_KIT} />                 (BlenderAsset list)
 *        {NODES.map(n => <FrequencyNode {...n} />)}         (data → entities)
 *        {VOLUMES.map(v => <DamageVolume {...v} />)} + <DamageVolumeCoordinator />
 *        {STATIONS.map(s => <CalibrationStation {...s} />)}
 *        <LevelSign text={LEVEL_NN.cota} position={...} />  (diegetic plate)
 *        <Player position={spawnVec} />
 *
 *   4. wire: add a dev-gated `?scene=levelNN` branch in `Experience.tsx`
 *      (same pattern as level1). The campaign flow (advance on
 *      `level:completed`, code-splitting per level) lands with E07 part 6.
 *
 * Everything shared (ambience, kit rendering, spawn setup, sign) lives HERE
 * so a level entry file stays a ~40-line composition.
 */

// ---------------------------------------------------------------------------
// LevelAmbience — per-stratum fog (FogExp2) + light rig FROM THE MANIFEST
// (E08 part 1: ambient/hemisphere/key/rim/fill/spots moved out of the global
// scaffold rig into `levels.config.ts`). When `ambience.lighting` is present
// the level OWNS the lighting: `Experience` skips the global `EnvironmentRig`
// for campaign scenes. Lighting rule: the `key` light is the ONLY one that
// casts shadows (max 1 dynamic-shadow light per view); spots are cheap
// volumetric pools (spotlight + fog), accents are shadow-free point lights.
// A `FogDissipator` rides along so the manifest fog also gets the RF-024
// pulse dissipation + schematic trama behavior.
// ---------------------------------------------------------------------------

export function LevelAmbience({ ambience }: { ambience: LevelAmbienceData }) {
  const quality = useSettingsStore((state) => state.quality);
  const preset = QUALITY_CONFIG[quality];
  const lighting = ambience.lighting;

  return (
    <>
      <color attach="background" args={[ambience.fog.color]} />
      {/* Abisal (and per-stratum) fog: exponential, dense (SPEC 09 N1). */}
      <fogExp2 attach="fog" args={[ambience.fog.color, ambience.fog.density]} />
      {/* RF-024: the Pulse dissipates this fog (8 s window) + vision trama. */}
      <FogDissipator />

      {lighting && (
        <>
          <ambientLight color={lighting.ambient.color} intensity={lighting.ambient.intensity} />
          <hemisphereLight
            color={lighting.hemisphere.sky}
            groundColor={lighting.hemisphere.ground}
            intensity={lighting.hemisphere.intensity}
          />
          {/* The stratum's single dynamic-shadow light (budget rule). */}
          <KeyShadowLight
            position={lighting.key.position}
            color={lighting.key.color}
            intensity={lighting.key.intensity}
            extentM={lighting.key.shadow?.cameraExtent ?? 60}
            bias={lighting.key.shadow?.bias ?? -0.0004}
            normalBias={lighting.key.shadow?.normalBias ?? 0.02}
            shadowMapSize={preset.shadowMapSize}
            castShadow={preset.shadows}
          />
          <directionalLight position={lighting.rim.position} color={lighting.rim.color} intensity={lighting.rim.intensity} />
          <directionalLight position={lighting.fill.position} color={lighting.fill.color} intensity={lighting.fill.intensity} />
          {/* Issue #191: procedural PMREM environment for metallic PBR —
              palette derived from the stratum key/rim/horizon colors. */}
          {ambience.ibl && (
            <ProceduralIBL lighting={lighting} intensity={ambience.ibl.intensity} />
          )}
          {lighting.spots.map((spot, index) => (
            <SpotLightFromData key={index} {...spot} />
          ))}
        </>
      )}

      {ambience.accents.map((accent, index) => (
        <pointLight
          key={index}
          color={accent.color}
          intensity={accent.intensity}
          position={accent.position}
          distance={accent.distance}
          decay={accent.decay}
        />
      ))}
    </>
  );
}

/** Cap on the key shadow ortho half-extent (issue #192): values above this
 * spread the shadow map so thin that shadows turn coarse/shimmering; the
 * follow rig keeps the frustum on the player, so a tight extent suffices. */
const KEY_SHADOW_MAX_EXTENT_M = 32;

/**
 * The stratum's key `directionalLight` with a player-following shadow
 * frustum (issue #192). The light used to sit static at its configured
 * position with the default `.target` at the world origin — N2 (playable
 * space at x≈203..231) received zero key shadows and wide levels starved
 * texel density. Both the light and its target now follow
 * `playerRuntime.position` through the pure `shadowFollowTransform` (texel
 * snapping included), preserving the configured light direction vector.
 */
function KeyShadowLight({
  position,
  color,
  intensity,
  extentM,
  bias,
  normalBias,
  shadowMapSize,
  castShadow,
}: {
  position: Vec3;
  color: string;
  intensity: number;
  extentM: number;
  bias: number;
  normalBias: number;
  shadowMapSize: number;
  castShadow: boolean;
}) {
  const lightRef = useRef<DirectionalLight>(null);
  // The target must live in the scene graph for three to honor its matrix.
  const targetObj = useMemo(() => new ThreeObject3D(), []);
  const configured = useMemo(
    () => ({
      distance: Math.hypot(position[0], position[1], position[2]),
      dir: { x: -position[0], y: -position[1], z: -position[2] },
    }),
    [position],
  );

  useFrame(() => {
    // Simulation clock (issue #187 convention): frozen while paused.
    if (getGameDelta() === 0) return;
    const light = lightRef.current;
    if (!light) return;
    const p = playerRuntime.position;
    const t = shadowFollowTransform(
      { x: p.x, y: p.y, z: p.z },
      configured.dir,
      configured.distance,
      extentM,
      shadowMapSize,
      KEY_SHADOW_MAX_EXTENT_M,
    );
    light.position.set(t.lightX, t.lightY, t.lightZ);
    targetObj.position.set(t.targetX, t.targetY, t.targetZ);
    targetObj.updateMatrixWorld();
  });

  return (
    <>
      <directionalLight
        ref={lightRef}
        castShadow={castShadow}
        position={position}
        target={targetObj}
        color={color}
        intensity={intensity}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-near={1}
        // far must reach from the followed light position to the ground:
        // configured distance + the full frustum depth (issue #192).
        shadow-camera-far={configured.distance + extentM * 2}
        shadow-camera-left={-extentM}
        shadow-camera-right={extentM}
        shadow-camera-top={extentM}
        shadow-camera-bottom={-extentM}
        shadow-bias={bias}
        shadow-normalBias={normalBias}
      />
      <primitive object={targetObj} />
    </>
  );
}

/**
 * Shadow-free spotlight aimed via the manifest `target` (three requires the
 * target as an Object3D in the scene — a group ref does the job). Pure look:
 * no shadows, pools of light read through the fog = "volumétrico barato".
 */
function SpotLightFromData({
  color,
  intensity,
  position,
  target,
  angle,
  penumbra,
  distance,
  decay,
}: {
  color: string;
  intensity: number;
  position: Vec3;
  target: Vec3;
  angle: number;
  penumbra: number;
  distance: number;
  decay: number;
}) {
  const lightRef = useRef<Object3D>(null);
  const targetRef = useRef<Object3D>(null);

  // Wire the aim point imperatively: spotlight.target must reference an
  // Object3D that exists in the scene graph (three's convention).
  useLayoutEffect(() => {
    const light = lightRef.current as { target?: Object3D } | null;
    if (light && targetRef.current) light.target = targetRef.current;
  }, []);

  return (
    <>
      <object3D ref={targetRef} position={target} />
      <spotLight
        ref={lightRef}
        color={color}
        intensity={intensity}
        position={position}
        angle={angle}
        penumbra={penumbra}
        distance={distance}
        decay={decay}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// LevelDecoration — instanced decoration from data runs (RF-123, E08 part 2).
// Each preset used by the level = ONE InstancedMesh (~5 draw calls per level
// total, budget < 50). Geometries/materials come from `DECORATION_PRESETS`
// (core/config); placement from per-level data (deterministic runs expanded
// by `decorationInstances.ts`). Static: matrices are written once on mount —
// zero per-frame work. Shadow-free by design (emissives + fog carry the look).
// ---------------------------------------------------------------------------

export interface LevelDecorationProps {
  runs: DecorRun[];
  /**
   * Multiplier over every preset's `emissiveIntensity` (E08 part 5: La
   * Balanza steam-leaks scale — "las fugas de vapor arden con más presión").
   * Neutral = 1 (byte-identical to the unscaled art pass).
   */
  emissiveIntensityScale?: number;
}

/** Per-instance matrix scratch for the mount-time write. */
const _decoMat = new Matrix4();

export function LevelDecoration({ runs, emissiveIntensityScale = 1 }: LevelDecorationProps) {
  const groups = useMemo(() => buildDecorInstanceGroups(runs), [runs]);

  return (
    <>
      {groups.map((group) => (
        <DecorInstancedMesh
          key={group.preset}
          group={group}
          emissiveIntensityScale={emissiveIntensityScale}
        />
      ))}
    </>
  );
}

function DecorInstancedMesh({
  group,
  emissiveIntensityScale = 1,
}: {
  group: DecorInstanceGroup;
  emissiveIntensityScale?: number;
}) {
  const meshRef = useRef<InstancedMesh>(null);
  const preset = DECORATION_PRESETS[group.preset];

  // Geometry + material (shared per preset) and the mount-time matrix write.
  const { geometry, material } = useMemo(() => {
    const [a, b, c] = preset.primitive.size;
    const geo =
      preset.primitive.shape === 'box'
        ? new BoxGeometry(a, b, c)
        : new CylinderGeometry(a, b, c, preset.primitive.segments ?? 8, 1, preset.primitive.openEnded === true);
    // Issue #194: soft volumetric presets (light shafts) render with the
    // shared Fresnel + end-fade additive shader instead of a flat surface.
    const mat = preset.material.softVolumetric
      ? makeSoftVolumetricMaterial({
          color: preset.material.color,
          opacity: preset.material.opacity ?? 0.2,
          ...SHAFT_BEAM,
        })
      : new MeshStandardMaterial({
          color: preset.material.color,
          roughness: preset.material.roughness,
          metalness: preset.material.metalness,
          emissive: preset.material.emissive ?? '#000000',
          emissiveIntensity: (preset.material.emissiveIntensity ?? 0) * emissiveIntensityScale,
          transparent: preset.material.additive === true,
          blending: preset.material.additive ? AdditiveBlending : NormalBlending,
          depthWrite: !preset.material.additive,
          opacity: preset.material.additive ? 0.16 : 1,
        });
    return { geometry: geo, material: mat };
  }, [preset, emissiveIntensityScale]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    for (let i = 0; i < group.matrices.length; i++) {
      _decoMat.fromArray(group.matrices[i] as number[]);
      mesh.setMatrixAt(i, _decoMat);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [group]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, group.matrices.length]}
      frustumCulled={false}
      userData={{
        decoInstance: group.preset,
        ...(preset.material.additive
          ? { [VISION_CONFIG.excludeCategoryTag]: (preset.visionExcludeCategory ?? 'particles') }
          : {}),
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// LevelKit — renders kit/prop assets purely from a data array (same pattern
// as KitShowcase). Assets MUST be registered in `assets-pipeline/registry.ts`
// (rule 3) — the ids are typed.
//
// Visuals (issue #47 phase 2): placements group per (assetId, sub-mesh
// geometry, material) into ONE InstancedMesh each (`kitInstances.ts`),
// reusing the cached decoded asset — N1 drops ~11.4k draws to ~dozens.
// Static: matrices are written once at mount (same pattern as LevelDecoration).
// Visión Esquemática is already validated on InstancedMesh (the swap is plain
// `mesh.material = shared`); the perf probe attributes batches via the
// `userData.assetId` tag on each InstancedMesh.
//
// Collision (RF-131, SPEC 13 §2.1): each piece's registry `collider` preset
// is mounted as ONE fixed RigidBody with proxy shapes (the .glb itself never
// contributes colliders). A placement can override or disable the preset via
// `collider` (`null` = no collision for this placement only). The collider
// path is byte-identical to the pre-batching one — batching is visual-only.
// ---------------------------------------------------------------------------

export interface KitPiecePlacement {
  asset: ModelAssetId;
  position: Vec3;
  /** Y rotation (rad). */
  rotationY?: number;
  /**
   * Override the registry collider preset for THIS placement: a full preset
   * replaces it; `null` disables collision (e.g. a dressing piece sunk into
   * the floor). Default: the registry preset.
   */
  collider?: ColliderPreset | null;
}

// NOTE: preset factories for placement overrides live in the PURE module
// `kitColliders.ts` (no three.js/react imports) so level data files and the
// `kitColliderCoverage.test.ts` regression guard can share them without
// dragging the component graph into unit tests.

/** Proxy shapes of one preset, mounted inside the piece's fixed RigidBody. */
function KitProxyShapes({ shapes }: { shapes: readonly ColliderShape[] }) {
  return (
    <>
      {shapes.map((shape, index) =>
        shape.type === 'box' ? (
          // Box proxies: args are half-extents; rotY segments arcs.
          <CuboidCollider
            key={index}
            args={[...shape.halfExtents]}
            position={shape.offset ? [...shape.offset] : [0, 0, 0]}
            rotation-y={shape.rotY ?? 0}
            friction={0.9}
          />
        ) : (
          // Cylinder proxies: args are [halfHeight, radius].
          <CylinderCollider
            key={index}
            args={[shape.halfHeight, shape.radius]}
            position={shape.offset ?? [0, 0, 0]}
            friction={0.9}
          />
        ),
      )}
    </>
  );
}

export function LevelKit({ pieces }: { pieces: readonly KitPiecePlacement[] }) {
  // Group placements per asset id so visuals batch into ONE InstancedMesh per
  // (assetId, sub-mesh geometry, material) — issue #47 phase 2. Colliders stay
  // exactly as before (per-placement fixed RigidBody + registry proxies,
  // completely untouched by the visual batching).
  const byAsset = useMemo(() => {
    const groups = new Map<ModelAssetId, KitPiecePlacement[]>();
    for (const piece of pieces) {
      const list = groups.get(piece.asset) ?? [];
      list.push(piece);
      groups.set(piece.asset, list);
    }
    return [...groups.entries()];
  }, [pieces]);

  return (
    <>
      {/* Colliders: unchanged per-placement path (placement override > registry preset). */}
      {pieces.map((piece, index) => {
        const override = piece.collider;
        const preset = override !== undefined ? override : getColliderPreset(piece.asset);
        const shapes = preset && preset.kind === 'solid' ? preset.shapes : [];
        if (shapes.length === 0) return <Fragment key={`${piece.asset}-${index}`} />;
        return (
          <RigidBody
            key={`${piece.asset}-${index}`}
            type="fixed"
            colliders={false}
            position={piece.position}
            rotation-y={piece.rotationY ?? 0}
          >
            <KitProxyShapes shapes={shapes} />
          </RigidBody>
        );
      })}
      {/* Visuals: instanced batches, one component per asset id. */}
      {byAsset.map(([assetId, placements]) => (
        <KitAssetBatch key={assetId} assetId={assetId} placements={placements} />
      ))}
    </>
  );
}

/**
 * One asset's batched visuals (issue #47 phase 2): suspends on the cached
 * decoded asset (`useBlenderModel` — same cache as `BlenderAsset`, no double
 * decode), scans its renderable sub-meshes, and mounts one `InstancedMesh`
 * per (sub-mesh geometry, material) with the placement world matrices
 * composed at mount. Assets containing `SkinnedMesh` (animated) fall back to
 * individual `BlenderAsset`s with a DEV-only warning — none exist today.
 */
function KitAssetBatch({
  assetId,
  placements,
}: {
  assetId: ModelAssetId;
  placements: readonly KitPiecePlacement[];
}) {
  const model = useBlenderModel(assetId);

  const submeshes = useMemo(() => collectKitSubmeshes(model.scene), [model]);

  // Skinned assets cannot join instanced batches → individual clones path.
  // (Hooks stay unconditional: an empty sub-mesh list simply yields no groups.)
  const groups = useMemo(
    () => buildKitBatchGroups(placements, submeshes, assetId),
    [placements, submeshes, assetId],
  );

  if (submeshes.length === 0) {
    if (import.meta.env.DEV) {
      console.warn(
        `[level] kit asset "${assetId}" contains skinned meshes — rendering ${placements.length} placement(s) individually (no instancing)`,
      );
    }
    return (
      <>
        {placements.map((piece, index) => (
          <BlenderAsset
            key={index}
            asset={piece.asset}
            position={piece.position}
            rotation-y={piece.rotationY ?? 0}
          />
        ))}
      </>
    );
  }

  return (
    <>
      {groups.map((group) => (
        <KitInstancedMesh
          key={group.submeshIndex}
          group={group}
          source={submeshes[group.submeshIndex].mesh}
        />
      ))}
    </>
  );
}

/** Mount-time matrix write for one batch (static — zero per-frame work). */
const _kitMat = new Matrix4();

function KitInstancedMesh({
  group,
  source,
}: {
  group: KitBatchGroup;
  source: Mesh;
}) {
  const meshRef = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    for (let i = 0; i < group.matrices.length; i++) {
      _kitMat.fromArray(group.matrices[i] as number[]);
      mesh.setMatrixAt(i, _kitMat);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [group]);

  // Dispose ONLY the instanced buffers on unmount — geometry/material are
  // owned by the GLTF cache (`useBlenderModel`/`useGLTF`) and must survive
  // level switches. `dispose={null}` disables R3F's auto-dispose traversal.
  useEffect(() => () => {
    meshRef.current?.dispose();
  }, []);

  // Frustum-culled (default) via the computed instance bounding sphere:
  // off-screen batches (and their shadow casts) drop out of the frame.
  return (
    <instancedMesh
      ref={meshRef}
      args={[source.geometry, source.material, group.matrices.length]}
      castShadow
      receiveShadow
      dispose={null}
      userData={{ ...source.userData, assetId: group.assetId }}
    />
  );
}

// ---------------------------------------------------------------------------
// LevelFloors — data-driven fixed physics slabs. Kit `plate-floor` pieces are
// VISUAL only (BlenderAsset has no colliders, same as KitShowcase): the player
// walks on these fixed CuboidColliders, each optionally rendered as a graybox
// slab mesh. Keep slabs generous (one per room/run), tops level across the
// whole level so no step rises appear on the critical path (SPEC 06).
// ---------------------------------------------------------------------------

export interface LevelFloorSlab {
  /** Center of the fixed cuboid collider. */
  position: Vec3;
  /** Full box extents (m). */
  size: Vec3;
  /** Render the matching graybox slab mesh (default true). */
  visible?: boolean;
}

export function LevelFloors({ slabs }: { slabs: readonly LevelFloorSlab[] }) {
  return (
    <>
      {slabs.map((slab, index) => (
        <RigidBody key={index} type="fixed" colliders={false} position={slab.position}>
          <CuboidCollider args={[slab.size[0] / 2, slab.size[1] / 2, slab.size[2] / 2]} friction={0.9} />
          {slab.visible !== false && (
            <mesh castShadow receiveShadow>
              <boxGeometry args={slab.size} />
              <meshStandardMaterial color="#241a12" roughness={0.75} metalness={0.15} />
            </mesh>
          )}
        </RigidBody>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// LevelDevBridge — dev-only navigation aid (E07 part 2 verification):
// `__tpLandmark(name)` teleports the player to a named waypoint and
// `__landmarks()` dumps the ordered start → exit walk. Landmarks live in the
// level data file; the ordered list doubles as the documented traversal.
// ---------------------------------------------------------------------------

export interface LevelLandmark {
  name: string;
  /** XZ ground position (Y resolves via physics). */
  position: [number, number];
  hint?: string;
}

export function LevelDevBridge({ landmarks }: { landmarks: readonly LevelLandmark[] }) {
  // Physics inspection (E07c verification + SPEC 13 §13 budget measuring):
  // collider/body counts and a Rapier raycast probe for collider checks.
  const { world, rapier } = useRapier();
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = window as unknown as Record<string, unknown>;
    bridge.__physicsStats = () => ({
      ...countPhysicsWorld(world),
      physicsMs: physicsBudgetSample.physicsMs,
      raycastsPerFrame: physicsBudgetSample.raycastsPerFrame,
    });
    // Raw world handle for ad-hoc DEV inspection (e.g. budget debugging).
    bridge.__world = world;
    bridge.__ray = (
      ox: number,
      oy: number,
      oz: number,
      dx: number,
      dy: number,
      dz: number,
      maxToi = 30,
    ) => {
      const ray = new rapier.Ray({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz });
      const hit = world.castRay(ray, maxToi, true, undefined, undefined, undefined, undefined, (collider) => {
        const parent = collider.parent();
        return parent === null || parent.handle !== playerRuntime.rigidBodyHandle;
      });
      if (!hit) return null;
      return {
        toi: hit.timeOfImpact,
        point: ray.pointAt(hit.timeOfImpact),
      };
    };
    return () => {
      delete bridge.__physicsStats;
      delete bridge.__world;
      delete bridge.__ray;
    };
  }, [world, rapier]);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = window as unknown as Record<string, unknown>;
    bridge.__landmarks = () => landmarks;
    bridge.__playerPos = () => ({ ...playerRuntime.position });
    bridge.__tp = (x: number, z: number) => {
      requestTeleport(x, z);
      console.info(`[level] teleport → (${x}, ${z})`);
    };
    bridge.__tpLandmark = (name: string) => {
      const landmark = landmarks.find((entry) => entry.name === name);
      if (!landmark) {
        console.info(
          `[level] unknown landmark "${name}" — available: ${landmarks.map((entry) => entry.name).join(', ')}`,
        );
        return;
      }
      requestTeleport(landmark.position[0], landmark.position[1]);
      console.info(
        `[level] teleport → ${landmark.name} (${landmark.position[0]}, ${landmark.position[1]}) ${landmark.hint ?? ''}`,
      );
    };
    console.info(
      '[level] dev bridge: __tpLandmark(name), __landmarks(), __physicsStats(), __ray(ox,oy,oz,dx,dy,dz,maxToi?) — landmarks:',
      landmarks.map((entry) => entry.name).join(' → '),
    );
    return () => {
      delete bridge.__tp;
      delete bridge.__tpLandmark;
      delete bridge.__landmarks;
      delete bridge.__playerPos;
    };
  }, [landmarks]);
  return null;
}

// ---------------------------------------------------------------------------
// LevelSpawn — one-shot mount-scoped setup: gameplay camera mode + the
// session-baseline respawn checkpoint at spawn (SPEC 03 §7 case 5 / E05
// part 7, in-memory only). No per-frame work, no React state.
// ---------------------------------------------------------------------------

export function LevelSpawn({ level, position }: { level: LevelDefinition; position: Vec3 }) {
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);
  useEffect(() => {
    useCheckpointStore.getState().capture({
      levelId: level.id,
      stationId: null,
      position: { x: position[0], y: 0, z: position[2] },
      yaw: level.spawn.yaw,
    });
  }, [level, position]);
  return null;
}

// ---------------------------------------------------------------------------
// LevelSign — diegetic depth plate ("cota −60 m"): graybox geometry + a
// canvas-texture text plate. Placeholder text is flagged for the i18n
// migration (AGENTS.md rule 4) — it is a physical sign, NOT HUD.
// ---------------------------------------------------------------------------
function createPlateTexture(text: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#181410';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#e8a94f';
    ctx.lineWidth = 12;
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
    ctx.fillStyle = '#e8a94f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Shrink-to-fit: the E07 hint plates carry long sentences that overflowed
    // the fixed 64px font (fillText clips at the canvas edges → unreadable).
    // Find the largest font that keeps the whole line inside the frame.
    const maxWidth = canvas.width - 96;
    let fontPx = 128;
    do {
      ctx.font = `bold ${fontPx}px monospace`;
      fontPx -= 4;
    } while (fontPx > 24 && ctx.measureText(text).width > maxWidth);
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 8);
  }
  return canvas;
}

export interface LevelSignPlacement {
  /** i18n catalog key (RF-109) — resolved to text via `t` at render. */
  text: string;
  position: Vec3;
  rotationY?: number;
}

export function LevelSign({
  text,
  position,
  rotationY = 0,
}: {
  text: string;
  position: Vec3;
  rotationY?: number;
}) {
  const texture = useMemo(() => new CanvasTexture(createPlateTexture(text)), [text]);
  // The canvas texture is owned by this sign instance (NOT the shared GLTF
  // cache): dispose it on unmount or every level switch leaks one 1024x256
  // GPU texture per sign.
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <group position={position} rotation-y={rotationY}>
      {/* Plate frame (graybox) */}
      <mesh castShadow>
        <boxGeometry args={[2.4, 0.7, 0.12]} />
        <meshStandardMaterial color="#2a2620" roughness={0.7} metalness={0.3} />
      </mesh>
      {/* Text plate (canvas texture; placeholder — i18n migration pending) */}
      <mesh position={[0, 0, 0.07]}>
        <planeGeometry args={[2.2, 0.55]} />
        <meshStandardMaterial map={texture} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// LevelFrequencySystems — the Diapasón frame pipeline a playable level must
// mount (E07 part 3): targeting → absorb → inject → invert → pulse, in the
// same mount order as the frequency sandbox. Renders nothing itself.
// ---------------------------------------------------------------------------

export function LevelFrequencySystems() {
  return (
    <>
      <TargetingSystem />
      <SpatialAudioSystem />
      <InteractionSystem />
      <InteractionMarkers />
      <AbsorbSystem />
      <InjectSystem />
      <InvertSystem />
      <DiscardSystem />
      <PulseSystem />
      {/* Issue #195: diegetic 3D VFX for the Tuning Fork verbs. */}
      <FrequencyVfx />
    </>
  );
}

// ---------------------------------------------------------------------------
// LevelToolBridge — dev-only tool bridges for playable levels (E07 part 3
// verification), mirroring the frequency sandbox's console API: `__fillSlot`,
// `__setMode`, `__toolState`, `__toolEvents`, `__die`, `__fall`. Dev-gated.
// ---------------------------------------------------------------------------

export function LevelToolBridge() {
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = window as unknown as Record<string, unknown>;
    const tool = () => useToolStore.getState();
    const toolEventLog: Array<{ event: string; payload: unknown; t: number }> = [];
    const watchedEvents = [
      'frequency:absorb-start',
      'frequency:absorbed',
      'frequency:injected',
      'frequency:rejected',
      'pulse:released',
      'pulse:rejected',
      'tool:invert-toggled',
      'tool:mode-changed',
      'tool:slot-changed',
      'player:fell',
      'player:died',
      'harmony:desynced',
    ] as const;
    const offEvents = watchedEvents.map((event) =>
      gameEvents.on(event, (payload) => {
        toolEventLog.push({ event, payload, t: Math.round(performance.now()) });
        if (toolEventLog.length > 200) toolEventLog.shift();
      }),
    );
    bridge.__toolEvents = () => toolEventLog;
    bridge.__fillSlot = (hz: number) => {
      const band = classifyBand(hz);
      // `hz === 0` fills the special 0 Hz sample (RF-017 / SPEC 03 §1.2,
      // band `null`) so N3 rail-section puzzles are testable headlessly;
      // other out-of-band values stay rejected.
      if (!band && hz !== 0) {
        console.info(`[level] ${hz} Hz is out of band; slot untouched`);
        return;
      }
      tool().commitCaptureToActiveSlot({
        emitterId: 'dev',
        sample: { hz, phase: 1, band, sourceId: 'dev' },
      });
      console.info(`[level] active slot filled with ${hz} Hz (${band ?? 'special'})`);
    };
    bridge.__setMode = (mode: ToolMode) => {
      tool().setMode(mode);
      console.info(`[level] tool mode → ${mode}`);
    };
    bridge.__toolState = () => {
      const { slots, activeSlotIndex, capture } = tool();
      console.info(
        '[level] slots:',
        slots.map((s, i) => {
          const mark = i === activeSlotIndex ? '*' : '';
          return s.kind === 'filled' ? `${mark}${s.sample.hz}Hz(${s.sample.band})` : `${mark}${s.kind}`;
        }).join(' | '),
        '— capture:',
        capture.active ? `${capture.sourceId} @ ${(capture.progress * 100).toFixed(0)}%` : 'idle',
        '— target:',
        targetingRuntime.targetId ?? 'none',
        targetingRuntime.state,
      );
    };
    bridge.__fall = () => {
      console.info('[level] player fell (death path)');
      gameEvents.emit('player:fell', { sourceId: 'dev' });
    };
    bridge.__die = () => {
      console.info('[level] desync death (player:died → checkpoint respawn)');
      gameEvents.emit('player:died', { sourceId: 'dev' });
    };
    // Dev-only puzzle latch (headless verification of gated scene logic —
    // same contract as MasterValve's level-02 bridge): latches a puzzle for
    // this session so its consumers react through their real save-registry
    // subscriptions (RF-087 paths).
    bridge.__solvedPuzzles = () => [...useSaveStore.getState().puzzlesSolved];
    bridge.__devSolvePuzzle = (id: string) => {
      useSaveStore.getState().markPuzzleSolved(id);
      console.info(`[level] puzzle latched (dev): ${id}`);
    };
    console.info(
      '[level] tool bridge: __fillSlot(hz), __setMode(mode), __toolState(), __toolEvents(), __die(), __fall(), __devSolvePuzzle(id)',
    );
    return () => {
      for (const off of offEvents) off();
      delete bridge.__toolEvents;
      delete bridge.__fillSlot;
      delete bridge.__setMode;
      delete bridge.__toolState;
      delete bridge.__fall;
      delete bridge.__die;
      delete bridge.__solvedPuzzles;
      delete bridge.__devSolvePuzzle;
    };
  }, []);
  return null;
}
