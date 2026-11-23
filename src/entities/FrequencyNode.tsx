import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, Vector3, type Group, type MeshStandardMaterial, type Texture } from 'three';
import { bandColor, type Band, type Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useGameStore, useSettingsStore } from '@/core/store';
import { bandPatternTexture } from './bandPatternTexture';
import type { ReceptorEffect } from '@/core/systems/frequency';
import { frequencyNodeRegistry, type FrequencyNodeRuntime } from './frequencyNodeRuntime';

/** FrequencyNode declarative props (SPEC 03, issue #4 part 3). */
/**
 * Declarative emitter/receiver node (SPEC 03, issue #4 part 3).
 *
 * Registers in the module registry (`frequencyNodeRuntime.ts`), in the
 * gameStore (kind 'frequency'), and emits `entity:spawned` /
 * `entity:removed` — same lifecycle contract as `InteractiveNode`.
 *
 * Placeholder visual: emissive disc + ring colored by the primary band.
 * The group is named `FUR_<id>_anchor` so future Blender props slot in
 * via `useNamedNode` following the named-node convention.
 */
export interface FrequencyNodeProps {
  id: string;
  /** 'emitter' | 'receiver' (pure system's `role`). */
  kind: 'emitter' | 'receiver';
  /** Receiver: accepted bands. Emitter: primary band first. */
  bands: Band[];
  /** Emitter: frequency in Hz. */
  hz?: number;
  /** Receiver: per-band effect table. */
  effects?: Partial<Record<Band, ReceptorEffect>>;
  /** Interaction range override in m. */
  range?: number;
  position?: Vec3;
  /** Visual tint override (defaults to primary band color). */
  color?: string;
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
  hz = 0,
  effects = {},
  range,
  position = [0, 1, 0],
  color,
}: FrequencyNodeProps) {
  const registerEntity = useGameStore((state) => state.registerEntity);
  const unregisterEntity = useGameStore((state) => state.unregisterEntity);
  // Coarse visual flag only: flipped by event-driven toggles (never per frame).
  const [activeVisual, setActiveVisual] = useState(kind === 'emitter');
  // Colorblind band patterns (SPEC 04 §6): store-driven, flips at most once
  // per user toggle — never per frame.
  const colorblindMode = useSettingsStore((state) => state.colorblindMode);

  const primaryColor = color ?? bandColor(bands[0] ?? 'baja');
  // Pattern alpha map only while colorblind mode is on; materials bump
  // `needsUpdate` because adding/removing a map changes shader defines.
  const patternTexture = useMemo<Texture | null>(
    () => (colorblindMode ? bandPatternTexture(bands[0] ?? 'baja') : null),
    [colorblindMode, bands],
  );
  const discMaterialRef = useRef<MeshStandardMaterial>(null);
  const ringMaterialRef = useRef<MeshStandardMaterial>(null);
  // Legibility tilt (E07 part 8): the disc/ring face +z inside a child group
  // that lookAts the camera every frame (ref mutation only — rule 1). A
  // floor-parallel disc at waist height is nearly edge-on from standing eye
  // height, so emitters did not read as "absorbable" at approach distance.
  const tiltRef = useRef<Group>(null);
  const worldPosRef = useRef<Vector3>(new Vector3());
  useFrame((state) => {
    const tilt = tiltRef.current;
    if (!tilt) return;
    tilt.lookAt(state.camera.position);
    // Proximity fade: a camera-facing plate right at the player's feet fills
    // the whole view. Shrink it smoothly once the camera is within ~2.5 m.
    tilt.getWorldPosition(worldPosRef.current);
    const d = worldPosRef.current.distanceTo(state.camera.position);
    const s = Math.min(1, Math.max(0, (d - 1.2) / 1.3));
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
  }, [id, kind, hz, range, registerEntity, unregisterEntity]);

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
      {/* Placeholder visual: emissive disc + thin ring inside the camera-facing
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
