import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { DoubleSide, MeshStandardMaterial, type Material, type Mesh, type Object3D } from 'three';
import { BlenderAsset } from '@/assets-pipeline/BlenderAsset';
import { FREQUENCY_BANDS, RESONATOR_CONFIG, type Band, type Vec3 } from '@/core/config';
import { audioEngine, resonatorEchoSpec } from '@/core/audio';
import { gameEvents } from '@/core/events';
import { getGameDelta } from '@/core/time';
import { FrequencyNode, type FrequencyNodeProps } from './FrequencyNode';
import {
  resonatorRegistry,
  startResonatorEcho,
  tickResonatorEcho,
  type ResonatorRuntime,
} from './resonatorRuntime';

/**
 * Resonator (E14 / issue #15 part 1, SPEC 09 §N6) — special receiver with a
 * 20 s visible + audible ECHO, the temporal chain puzzle's diegetic timer.
 *
 * COMPOSES a `FrequencyNode` receiver (AGENTS.md rule 2): targeting, absorb
 * and inject work on it untouched — the injection pipeline validates against
 * `frequencyNodeRegistry`, which the inner node registers. On an accepted
 * injection the Resonator:
 * - starts the echo (`resonatorRuntime.ts` — pure math in `resonatorEcho.ts`)
 *   and emits `resonator:echo-started` (Part 2's chain controller subscribes);
 * - sustains its band tone for the whole window (documented band-tone
 *   fallback — E18's audio motor will replace the sustain);
 * - renders a decaying luminous ring: scale grows / emissive fades with the
 *   remaining fraction, driven by ref mutation in `useFrame` (rule 1 — no
 *   per-frame React state). Expiry emits `resonator:echo-expired`.
 *
 * The group is `excludeVision` (same as FrequencyNode): frequency elements
 * keep their band palette under the schematic swap (SPEC 04 §3), so the echo
 * reads in Visión Esquemática too.
 *
 * HOUSING (part 3): the `prop.n6.resonator` harp-oven prop stands on the
 * floor below the node (game.node-coil convention — walk-through visual, the
 * node runtime owns targeting/injection). The prop's `EchoRing` named node is
 * the diegetic echo carrier: the entity clones its material per instance
 * (SkeletonUtils clones SHARE materials) and drives emissive + scale with the
 * echo's remaining fraction, alongside the floor halo.
 */
export interface ResonatorProps {
  id: string;
  /** Accepted bands (primary drives the echo ring color and tone). */
  bands: Band[];
  position?: Vec3;
  /** Interaction range override in m (passed through to the inner node). */
  range?: number;
  /**
   * Per-band effect table passed through to the inner `FrequencyNode`. A
   * resonator usually carries no placeholder mechanism effects — the echo
   * IS the reaction.
   */
  effects?: FrequencyNodeProps['effects'];
  /** Y rotation (rad) of the housing prop (front toward the approach). */
  housingRotationY?: number;
}

/** Representative base Hz per band (mid-point of the SPEC 03 §1.1 ranges). */
function bandBaseHz(band: Band): number {
  const def = FREQUENCY_BANDS.find((entry) => entry.id === band);
  return def ? (def.minHz + def.maxHz) / 2 : 45;
}

export function Resonator({ id, bands, position = [0, 1.2, 0], range, effects, housingRotationY = 0 }: ResonatorProps) {
  const ringRef = useRef<Mesh>(null);
  const ringMaterialRef = useRef<MeshStandardMaterial>(null);
  // Prop EchoRing instance (mesh + its per-instance material clone). The
  // glb clone shares materials across instances, so the emissive-driven ring
  // gets its own clone the moment the prop's named nodes arrive.
  const propRingRef = useRef<Object3D | null>(null);
  const propRingMaterialRef = useRef<MeshStandardMaterial | null>(null);

  const handlePropNodes = (nodes: Record<string, Object3D | undefined>) => {
    const ring = (nodes.EchoRingTorus ?? nodes.EchoRing) as Mesh | undefined;
    propRingRef.current = ring ?? null;
    propRingMaterialRef.current = null;
    if (ring && 'material' in ring) {
      const material = ring.material as Material | Material[];
      const first = Array.isArray(material) ? material[0] : material;
      if (first && first instanceof MeshStandardMaterial) {
        const clone = first.clone();
        ring.material = clone;
        propRingMaterialRef.current = clone;
      }
    }
  };

  // Accepted injection → echo + sustained band-tone fallback. Event-driven:
  // subscribed once on mount, no per-frame React work.
  useEffect(() => {
    return gameEvents.on('frequency:injected', (payload) => {
      if (payload.nodeId !== id || !payload.accepted) return;
      const primaryBand = bands[0];
      if (!primaryBand) return;
      startResonatorEcho(id, RESONATOR_CONFIG.echoDurationS);
      // Sustained tone fallback (E18 motor replaces): the band tone held for
      // the whole window with a slow attack/release so re-injections layer
      // without clipping. No stop handle exists in the engine yet — a
      // cancelled echo lets its tail ring out (acceptable for the fallback).
      audioEngine.playTone(
        resonatorEchoSpec(
          primaryBand,
          bandBaseHz(primaryBand),
          RESONATOR_CONFIG.echoDurationS,
          RESONATOR_CONFIG.echoToneGain,
          RESONATOR_CONFIG.echoToneAttackS,
          RESONATOR_CONFIG.echoToneReleaseS,
        ),
        'mechanics',
      );
    });
  }, [id, bands]);

  // Echo registration lifecycle (static, mount/unmount only).
  useEffect(() => {
    const runtime: ResonatorRuntime = { id, bands, position, echo: { phase: 'idle', remainingS: 0, durationS: 0 } };
    resonatorRegistry.set(id, runtime);
    return () => {
      resonatorRegistry.delete(id);
    };
    // Declarative definition: re-register if it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Per-frame: advance the echo with the game delta (pauses freeze the
  // timer) and drive both the floor halo AND the prop's EchoRing purely by
  // ref mutation.
  useFrame(() => {
    const ring = ringRef.current;
    const material = ringMaterialRef.current;
    const result = tickResonatorEcho(id, getGameDelta());
    if (!ring || !material) return;
    if (!result.active || result.remaining01 === null) {
      if (ring.visible) ring.visible = false;
      if (propRingMaterialRef.current && propRingMaterialRef.current.emissiveIntensity !== 0) {
        propRingMaterialRef.current.emissiveIntensity = 0;
      }
      return;
    }
    ring.visible = true;
    const t = result.remaining01;
    const scale = 1 + (1 - t) * (RESONATOR_CONFIG.ringMaxScale - 1);
    if (ring.scale.x !== scale) ring.scale.setScalar(scale);
    const intensity =
      RESONATOR_CONFIG.ringEndIntensity +
      t * (RESONATOR_CONFIG.ringStartIntensity - RESONATOR_CONFIG.ringEndIntensity);
    material.emissiveIntensity = intensity;
    const propRing = propRingMaterialRef.current;
    if (propRing) {
      propRing.emissiveIntensity = intensity;
      if (propRingRef.current && propRingRef.current.scale.x !== t) {
        propRingRef.current.scale.setScalar(Math.max(0.75, t));
      }
    }
  });

  const primaryBand = bands[0];
  const ringColor = primaryBand ? undefined : '#FFFFFF';

  return (
    <group
      // Frequency elements keep band colors under the schematic swap
      // (SPEC 04 §3) — same exclusion as FrequencyNode, so the echo ring
      // reads in Visión Esquemática.
      userData={{ excludeVision: true }}
    >
      {/* Inner receiver node: injection pipeline, band indicator, reticle. */}
      <FrequencyNode
        id={id}
        kind="receiver"
        bands={bands}
        range={range}
        position={position}
        effects={effects}
      />
      {/* Housing prop (part 3): harp-oven resonator standing on the floor
          below the node, with a FIXED box proxy over its body (issue #84 —
          it is a solid-looking machine inside the player band; the proxy top
          stays 0.2 m under the 1.6 m node anchor so targeting LOS is never
          blocked by the housing's own collider). `EchoRing` is driven by the
          frame loop above. */}
      <group position={[position[0], 0, position[2]]} rotation-y={housingRotationY}>
        <BlenderAsset
          asset="prop.n6.resonator"
          onNodesReady={handlePropNodes}
          mergeStaticExcept={['EchoRingTorus', 'EchoRing']}
        />
        {/* Body proxy from the real .glb bbox (1.6 wide × 1.8 deep × 1.4
            tall over the oven body; the base skirt dips 0.76 below origin). */}
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[0.8, 0.7, 1.5]} position={[0, 0.7, -1.55]} />
        </RigidBody>
      </group>
      {/* Decaying echo ring: floor halo under the node (gameplay layer of
          the future `prop.n6.resonator` prop). Hidden while idle. */}
      <mesh
        ref={ringRef}
        position={[position[0], 0.03, position[2]]}
        rotation-x={-Math.PI / 2}
        visible={false}
      >
        <ringGeometry args={[0.55, 0.72, 48]} />
        <meshStandardMaterial
          ref={ringMaterialRef}
          color={ringColor}
          emissive={primaryBand ?? '#FFFFFF'}
          emissiveIntensity={RESONATOR_CONFIG.ringStartIntensity}
          transparent
          opacity={0.85}
          side={DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
