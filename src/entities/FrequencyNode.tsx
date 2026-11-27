import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { BlenderAsset } from '@/assets-pipeline';
import type { NamedNodeMap } from '@/assets-pipeline/loaders/types';
import {
  DoubleSide,
  Vector3,
  type Group,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
} from 'three';
import { bandColor, SPECIAL_SAMPLE_COLOR, type Band, type Vec3 } from '@/core/config';
import { getGameDelta } from '@/core/time';
import { gameEvents } from '@/core/events';
import { useGameStore, useSettingsStore } from '@/core/store';
import { bandPatternTexture } from './bandPatternTexture';
import type { ReceptorEffect } from '@/core/systems/frequency';
import { targetingRuntime } from '@/core/systems/targeting';
import { nodeProximityScale } from '../scene/frequencyVfxMath';
import { frequencyNodeRegistry, type FrequencyNodeRuntime } from './frequencyNodeRuntime';

/** Issue #195: proximity-fade floor — the indicator never shrinks below
    this scale (35% readable) no matter how close the camera gets. */
const NODE_PROXIMITY_FLOOR = 0.35;

/** FrequencyNode declarative props (SPEC 03, issue #4 part 3). */
/**
 * Declarative emitter/receiver node (SPEC 03, issue #4 part 3).
 *
 * Registers in the module registry (`frequencyNodeRuntime.ts`), in the
 * gameStore (kind 'frequency'), and emits `entity:spawned` /
 * `entity:removed` — same lifecycle contract as `InteractiveNode`.
 *
 * Visuals: floating emissive disc + ring colored by the primary band (the
 * band indicator), plus an optional registered housing prop (`housing`:
 * GAME-03 turbine / GAME-04 coil, E08 part 3) standing on the floor below.
 * The group is named `FUR_<id>_anchor` per the named-node convention.
 */
export interface FrequencyNodeProps {
  id: string;
  /** 'emitter' | 'receiver' (pure system's `role`). */
  kind: 'emitter' | 'receiver';
  /** Receiver: accepted bands. Emitter: primary band first. */
  bands: Band[];
  /**
   * Receiver: accepts ONLY the special 0 Hz sample (RF-017 / SPEC 03 §1.2).
   * Nodes with no band (nullifier emitter `hz: 0`, or this flag) render in
   * the special-sample WHITE.
   */
  acceptsZeroHz?: boolean;
  /**
   * Receiver: accepts SPECIAL out-of-band samples (band `null`, SPEC 03
   * §1.2 — the boss Heart's chaotic frequency, RF-072). Band-less nodes
   * already render in the special-sample WHITE.
   */
  acceptsSpecial?: boolean;
  /** Emitter: frequency in Hz. */
  hz?: number;
  /** Receiver: per-band effect table. */
  effects?: Partial<Record<Band, ReceptorEffect>>;
  /** Interaction range override in m. */
  range?: number;
  position?: Vec3;
  /** Visual tint override (defaults to primary band color). */
  color?: string;
  /**
   * Housing prop mounted under the node (E08 part 3, GAME-03/04): 'turbine'
   * (emitter wheel) or 'coil' (receiver induction coil). The housing sits on
   * the FLOOR below the node (y 0) and is walk-through decoration — the
   * puzzle paths and the floating band indicator above stay untouched.
   */
  housing?: 'turbine' | 'coil';
  /** Y rotation (rad) of the housing (front toward the approach). */
  housingRotationY?: number;
}

/**
 * Declarative emitter/receiver node. Registers in the gameStore (kind
 * 'frequency'), emits `entity:spawned` / `entity:removed`, and keeps the
 * module registry in sync — same lifecycle contract as `InteractiveNode`.
 */
export function FrequencyNode({
  id,
  kind,
  bands,
  acceptsZeroHz = false,
  acceptsSpecial = false,
  hz = 0,
  effects = {},
  range,
  position = [0, 1, 0],
  color,
  housing,
  housingRotationY = 0,
}: FrequencyNodeProps) {
  const registerEntity = useGameStore((state) => state.registerEntity);
  const unregisterEntity = useGameStore((state) => state.unregisterEntity);
  // Coarse visual flag only: flipped by event-driven toggles (never per frame).
  const [activeVisual, setActiveVisual] = useState(kind === 'emitter');
  // Colorblind band patterns (SPEC 04 §6): store-driven, flips at most once
  // per user toggle — never per frame.
  const colorblindMode = useSettingsStore((state) => state.colorblindMode);

  // Band-less nodes are SPECIAL samples (SPEC 03 §1.2): the nullifier
  // emitter (hz 0) and 0 Hz-only receivers render in WHITE, not a band color.
  const primaryBand = bands[0];
  const primaryColor = color ?? (primaryBand ? bandColor(primaryBand) : SPECIAL_SAMPLE_COLOR);
  // Pattern alpha map only while colorblind mode is on; materials bump
  // `needsUpdate` because adding/removing a map changes shader defines.
  const patternTexture = useMemo<Texture | null>(
    () => (colorblindMode && primaryBand ? bandPatternTexture(primaryBand) : null),
    [colorblindMode, primaryBand],
  );
  const discMaterialRef = useRef<MeshStandardMaterial>(null);
  const ringMaterialRef = useRef<MeshStandardMaterial>(null);
  // Turbine housing wheel (named node WheelSpin): spun on the GAME delta —
  // fast while the emitter is active, slow ambient drift when idle.
  const wheelSpinRef = useRef<Object3D | null>(null);
  const handleHousingNodes = useCallback((nodes: NamedNodeMap) => {
    wheelSpinRef.current = nodes['WheelSpin'] ?? null;
  }, []);
  // Legibility tilt (E07 part 8): the disc/ring face +z inside a child group
  // that lookAts the camera every frame (ref mutation only — rule 1). A
  // floor-parallel disc at waist height is nearly edge-on from standing eye
  // height, so emitters did not read as "absorbable" at approach distance.
  const tiltRef = useRef<Group>(null);
  const worldPosRef = useRef<Vector3>(new Vector3());
  useFrame((state) => {
    if (kind === 'emitter' && wheelSpinRef.current) {
      wheelSpinRef.current.rotation.z += getGameDelta() * (activeVisual ? 2.4 : 0.15);
    }
    const tilt = tiltRef.current;
    if (!tilt) return;
    tilt.lookAt(state.camera.position);
    // Proximity fade: a camera-facing plate right at the player's feet fills
    // the whole view. Shrink it smoothly once the camera is within ~2.5 m,
    // but never below a readable FLOOR — issue #195: the old clamp hit
    // scale 0 within 1.2 m, so the indicator vanished exactly when the
    // player stood on the node. Math in `frequencyVfxMath`.
    tilt.getWorldPosition(worldPosRef.current);
    const d = worldPosRef.current.distanceTo(state.camera.position);
    const s = nodeProximityScale(d, 1.2, 2.5, NODE_PROXIMITY_FLOOR);
    if (tilt.scale.x !== s) tilt.scale.setScalar(s);
  });
  useEffect(() => {
    if (discMaterialRef.current) discMaterialRef.current.needsUpdate = true;
    if (ringMaterialRef.current) ringMaterialRef.current.needsUpdate = true;
  }, [patternTexture]);

  // Receiver affordance (E07 part 3, PUZ-01-A readability without text):
  // an unpowered receiver PULSES its ring (ref mutation in the frame, no
  // React state) so the injection point reads at a distance; after the first
  // accepted injection the ring latches SOLID (bright, no pulse). Rejects
  // (band mismatch) never touch this flag — the rejection teaches mismatch.
  const poweredRef = useRef(false);
  useEffect(() => {
    if (kind !== 'receiver') return;
    return gameEvents.on('frequency:injected', (payload) => {
      if (payload.nodeId === id && payload.accepted) poweredRef.current = true;
    });
  }, [kind, id]);
  useFrame((state) => {
    if (kind !== 'receiver') return;
    const ring = ringMaterialRef.current;
    if (!ring) return;
    if (poweredRef.current) {
      // Solid powered state (settles the visual; stable, no per-frame math).
      if (ring.emissiveIntensity !== 1.1) ring.emissiveIntensity = 1.1;
      return;
    }
    // Issue #195: differentiate BUSY (inject animation in flight — the §7
    // case 2 reject state) from ready/hovered so the ring state teaches the
    // receiver's availability instead of latching ambiguous.
    if (frequencyNodeRegistry.get(id)?.busy) {
      if (ring.emissiveIntensity !== 0.25) ring.emissiveIntensity = 0.25;
      return;
    }
    if (targetingRuntime.targetId === id) {
      // Hovered (aimed + in range): fast bright pulse.
      ring.emissiveIntensity = 1.0 + 0.5 * Math.sin(state.clock.elapsedTime * 9);
      return;
    }
    // Slow breathing pulse, phase-free per node (world clock, no allocation).
    ring.emissiveIntensity = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 3));
  });

  // Visual mirrors the runtime's `active` flag: external toggles (debug UI,
  // puzzle systems) emit `frequency:emitter-changed`; the component listens
  // and updates only on real changes — never per frame.
  useEffect(() => {
    if (kind !== 'emitter') return;
    return gameEvents.on('frequency:emitter-changed', (payload) => {
      if (payload.id === id) setActiveVisual(payload.active);
    });
  }, [kind, id]);

  useEffect(() => {
    const runtime: FrequencyNodeRuntime = {
      id,
      kind,
      bands,
      acceptsZeroHz,
      acceptsSpecial,
      hz,
      effects,
      range,
      position,
      active: kind === 'emitter',
      busy: false,
      currentEffect: null,
    };
    frequencyNodeRegistry.set(id, runtime);
    registerEntity(id, 'frequency');
    gameEvents.emit('entity:spawned', { id, kind: 'frequency' });
    return () => {
      frequencyNodeRegistry.delete(id);
      unregisterEntity(id);
      gameEvents.emit('entity:removed', { id });
    };
    // Definition is declarative: re-register if any of it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, kind, hz, range, acceptsZeroHz, acceptsSpecial, registerEntity, unregisterEntity]);

  // Stable anchor name so future Blender props slot in via `useNamedNode`.
  const anchorName = `FUR_${id}_anchor`;

  return (
    <group
      name={anchorName}
      position={position}
      // Band indicators keep their palette colors + colorblind patterns in
      // schematic-vision mode (SPEC 04 §3: frequency elements are not
      // flattened; single chromatic source applies in BOTH modes).
      userData={{ excludeVision: true }}
    >
      {/* Housing (E08 part 3): registered GAME-03/04 prop standing on the
          floor under the node, with a FIXED box proxy over its body (issue
          #84: the housings are solid-looking machines inside the player band;
          BalanceValve convention). Proxy tops stay ~0.2-0.3 m below the node
          anchor (y 1.2 in levels, 0.9 for the boss side coils) so the
          targeting line-of-sight raycast is never blocked by the housing's
          own collider. excludeVision keeps the band colors readable under the
          schematic swap. */}
      {housing ? (
        <group rotation-y={housingRotationY}>
          <BlenderAsset
            asset={housing === 'turbine' ? 'game.node-turbine' : 'game.node-coil'}
            // The anchor group already carries the node position; drop the
            // housing by the node height so its base lands on the floor (y 0).
            position={[0, -position[1], 0]}
            onNodesReady={handleHousingNodes}
            userData={{ excludeVision: true }}
            // Static merge (issue #47 phase 3): only the turbine's `WheelSpin`
            // animates; the coil has no animated nodes — every other sub-mesh
            // folds into per-material merged draws.
            mergeStaticExcept={housing === 'turbine' ? ['WheelSpin'] : []}
          />
          {/* Body proxy from the real .glb bbox (turbine 1.4×1.16×1.8 rear
              drum; coil 0.52×0.9×1.29), inside the shared housing yaw. */}
          <RigidBody type="fixed" colliders={false}>
            {housing === 'turbine' ? (
              <CuboidCollider args={[0.7, 0.5, 0.9]} position={[0.1, 0.5, -0.9]} />
            ) : (
              <CuboidCollider args={[0.26, 0.35, 0.65]} position={[0, 0.35, -0.62]} />
            )}
          </RigidBody>
        </group>
      ) : null}
      {/* Band indicator: emissive disc + thin ring inside the camera-facing
          tilt group (see tiltRef above). Emitters dim when inactive; receivers
          show a ring only. Cheap materials. DoubleSide so the plate stays
          visible while the lookAt settles across a frame. */}
      <group ref={tiltRef}>
        <mesh>
          <circleGeometry args={[0.35, 24]} />
          <meshStandardMaterial
            ref={discMaterialRef}
            color={primaryColor}
            emissive={primaryColor}
            emissiveIntensity={kind === 'emitter' ? (activeVisual ? 1.2 : 0.15) : 0.6}
            roughness={0.4}
            metalness={0.2}
            alphaMap={patternTexture ?? undefined}
            transparent={colorblindMode}
            side={DoubleSide}
          />
        </mesh>
        <mesh position={[0, 0, 0.02]}>
          <ringGeometry args={[0.45, 0.52, 32]} />
          <meshStandardMaterial
            ref={ringMaterialRef}
            color={primaryColor}
            emissive={primaryColor}
            emissiveIntensity={kind === 'emitter' ? (activeVisual ? 0.9 : 0.1) : 0.45}
            roughness={0.5}
            metalness={0.1}
            alphaMap={patternTexture ?? undefined}
            transparent={colorblindMode}
            side={DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
}
