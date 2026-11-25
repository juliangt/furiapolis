import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import type { MeshStandardMaterial } from 'three';
import { gameEvents } from '@/core/events';
import { FrequencyNode } from '@/entities';
import { useSaveStore } from '@/core/store';
import { DualGateConductor } from '@/scene/DualGateConductor';
import { LEVEL_06_GATE } from './level-06.data';

/**
 * PUZ-06-C — the dual-band double gate (E14 part 4 promoted into the level
 * module; the `?scene=teatro` sandbox keeps its own fixture). Two receivers
 * (media + alta) share ONE acceptance window — `DualGateConductor` (pure
 * logic in `core/systems/dualWindowGate`, Balanza-scaled via
 * `levelIndex: 6`) + the dual-band door blocking the west-wall doorway.
 * The skill check for slot switching: inject one band, switch slot, inject
 * the other BEFORE the window closes; near-miss feedback names the
 * late/missing band (diegetic sting + door flash).
 *
 * Success latches `PUZ-06-C` (RF-087) and ARMS Válvula #6 in the alcove
 * behind the door (`armOnPuzzle`). The promoted door is the sandbox's
 * `DualAcousticGate` parametrized with the level's doorway transform.
 */

/** Band trim colors on the door (media teal / alta gold — palette accents). */
const DOOR_TRIMS: Record<'media' | 'alta', string> = LEVEL_06_GATE.trims;

/**
 * Dual-band acoustic gate door (promoted from the part-4 sandbox): a
 * kinematic slab blocking the west doorway that RISES/slides on
 * `gate:dual-success` and FLASHES on `gate:dual-failed`. Two band trims
 * glow while their credit is alive in the shared window — the diegetic
 * "which band is in / which is missing" read. Latched open from the save on
 * mount (RF-087); no per-frame React state (rule 1).
 */
function DualAcousticGate({ gateId }: { gateId: string }) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const slabMaterialRef = useRef<MeshStandardMaterial>(null);
  const trimRefs = useRef<Record<'media' | 'alta', MeshStandardMaterial | null>>({ media: null, alta: null });
  const openRef = useRef(false);
  const flashRemainingRef = useRef(0);
  const litRef = useRef<Record<'media' | 'alta', boolean>>({ media: false, alta: false });

  useEffect(() => {
    // RF-087 restore: a solved gate starts with the door already open.
    if (useSaveStore.getState().puzzlesSolved.includes(gateId)) openRef.current = true;
    const offs = [
      gameEvents.on('gate:dual-progress', ({ gateId: id, band }) => {
        if (id === gateId && (band === 'media' || band === 'alta')) litRef.current[band] = true;
      }),
      gameEvents.on('gate:dual-failed', ({ gateId: id }) => {
        if (id !== gateId || openRef.current) return;
        flashRemainingRef.current = 0.9;
        litRef.current.media = false;
        litRef.current.alta = false;
      }),
      gameEvents.on('gate:dual-success', ({ gateId: id }) => {
        if (id === gateId) {
          openRef.current = true;
          litRef.current.media = false;
          litRef.current.alta = false;
        }
      }),
    ];
    return () => {
      for (const off of offs) off();
    };
  }, [gateId]);

  const baseX = LEVEL_06_GATE.door.position[0];
  const doorY = LEVEL_06_GATE.door.position[1];
  const doorZ = LEVEL_06_GATE.door.position[2];
  useFrame((_, delta) => {
    const body = bodyRef.current;
    if (body) {
      const targetX = openRef.current ? baseX + LEVEL_06_GATE.door.openOffsetX : baseX;
      const x = body.translation().x + (targetX - body.translation().x) * Math.min(1, delta * 3);
      body.setNextKinematicTranslation({ x, y: doorY, z: doorZ });
    }
    const slab = slabMaterialRef.current;
    if (slab) {
      if (flashRemainingRef.current > 0) {
        flashRemainingRef.current = Math.max(0, flashRemainingRef.current - delta);
        slab.emissive.set('#C84B5A');
        slab.emissiveIntensity = 2.2 * (flashRemainingRef.current / 0.9);
      } else {
        slab.emissive.set('#45C8D8');
        slab.emissiveIntensity = openRef.current ? 0.8 : 0.35;
      }
    }
    for (const band of ['media', 'alta'] as const) {
      const trim = trimRefs.current[band];
      if (trim) {
        trim.emissiveIntensity += ((litRef.current[band] ? 2.2 : 0.15) - trim.emissiveIntensity) * Math.min(1, delta * 6);
      }
    }
  });

  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" colliders={false} position={[baseX, doorY, doorZ]}>
      <CuboidCollider args={[0.15, 1.4, 1.6]} />
      <mesh castShadow rotation-y={Math.PI / 2}>
        <boxGeometry args={[3.2, 2.8, 0.3]} />
        <meshStandardMaterial
          ref={slabMaterialRef}
          color="#3d4a70"
          emissive="#45C8D8"
          emissiveIntensity={0.35}
          roughness={0.5}
          metalness={0.3}
        />
      </mesh>
      {/* Band trims: vertical stripes per required band (credit glow). */}
      {(['media', 'alta'] as const).map((band, index) => (
        <mesh key={band} position={[0.17, 0, index === 0 ? -0.9 : 0.9]} rotation-y={Math.PI / 2}>
          <boxGeometry args={[0.32, 2.4, 0.08]} />
          <meshStandardMaterial
            ref={(material) => {
              trimRefs.current[band] = material;
            }}
            color={DOOR_TRIMS[band]}
            emissive={DOOR_TRIMS[band]}
            emissiveIntensity={0.15}
          />
        </mesh>
      ))}
    </RigidBody>
  );
}

export function DualGate06() {
  const [media, alta] = LEVEL_06_GATE.receivers;
  return (
    <>
      {LEVEL_06_GATE.receivers.map((receiver) => (
        <FrequencyNode
          key={receiver.id}
          id={receiver.id}
          kind="receiver"
          bands={[receiver.band]}
          position={receiver.position}
        />
      ))}
      <DualGateConductor
        gateId={LEVEL_06_GATE.puzzleId}
        receivers={[
          { id: media!.id, band: media!.band },
          { id: alta!.id, band: alta!.band },
        ]}
        levelIndex={6}
      />
      <DualAcousticGate gateId={LEVEL_06_GATE.puzzleId} />
    </>
  );
}
