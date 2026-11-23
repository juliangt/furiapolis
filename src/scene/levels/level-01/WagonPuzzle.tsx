import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import type { Group } from 'three';
import { bandColor } from '@/core/config';
import { useSaveStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import {
  getFrequencyNode,
  setReceiverBusy,
  setReceiverCurrentEffect,
} from '@/entities/frequencyNodeRuntime';
import { LEVEL_01_WAGON } from './level-01.data';

/**
 * PUZ-01-A mechanism — wagon + traction motor (SPEC 09 N1 beat ①, E07
 * part 3). Composed by `Level01.tsx`; all constants live in
 * `LEVEL_01_WAGON` (level-01.data.ts).
 *
 * MECHANISM DESIGN
 * - The graybox car rests ON the track strip sealing the Túnel 1 arch:
   a fixed body + collider sized so no squeeze gap remains against the
   tunnel walls (z ±2.25) — the path east is physically blocked.
 * - Injecting MEDIA into `rx.n1.motor` delivers `targetState:
 *   'wagon.depart'` via the standard receiver effect table (InjectSystem →
 *   `setReceiverCurrentEffect`); this component READS the runtime each
 *   frame (same pattern as the sandbox `ReceiverMechanism`) and starts a
 *   slow lateral siding departure along −z, OFF the walking line. The
 *   collider is removed the moment departure starts, so the moving car can
 *   never push or crush the player (visual-only transit, push-free by
 *   construction). An inverted-phase injection (direction −1) is ignored
 *   for departure: the wagon only answers `targetState` (re-injecting the
 *   same effect later is a no-op thanks to the departed latch).
 * - On departure completion the receiver's effect/busy are cleared so the
 *   node returns to idle, and `PUZ-01-A` is registered in the save store's
 *   puzzle registry (`markPuzzleSolved`) — the latch survives death/
 *   respawn (RF-087 family) and sessions; on mount a solved registry
 *   restores the wagon already departed.
 *
 * No per-frame React state: one-shot `departed` flag flips once per solve;
 * all motion mutates the group transform in `useFrame`.
 */
export function WagonPuzzle() {
  const {
    receiverId,
    puzzleId,
    position,
    size,
    departSpeed,
    departZ,
    rails,
  } = LEVEL_01_WAGON;
  const groupRef = useRef<Group>(null);
  // One-shot latch (re-render only on solve/restore — never per frame).
  const [departed, setDeparted] = useState(
    () => useSaveStore.getState().puzzlesSolved.includes(puzzleId),
  );
  const departedRef = useRef(departed);

  // Restore from the persistent registry is covered by the `departed`
  // initializer; deaths never unmount the scene, so the ref latch holds
  // across respawns without extra wiring.
  useEffect(() => {
    departedRef.current = departed;
  }, [departed]);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    // Simulation delta (RF-137): the transit glide freezes while paused.
    const delta = getGameDelta();

    if (departedRef.current) {
      // Already out: keep gliding to the siding stop if still mid-transit.
      if (group.position.z > departZ) {
        group.position.z = Math.max(departZ, group.position.z - departSpeed * delta);
      }
      return;
    }

    const effect = getFrequencyNode(receiverId)?.currentEffect ?? null;
    if (!effect?.targetState) return;

    // Departure trigger: drop the collider first (one-shot state flip), then
    // translate. Push-free: the car is visual-only for the whole transit.
    departedRef.current = true;
    setDeparted(true);
    useSaveStore.getState().markPuzzleSolved(puzzleId);
    // Receiver returns to idle after the trigger is consumed.
    setReceiverCurrentEffect(receiverId, null);
    setReceiverBusy(receiverId, false);
    console.info(`[level-01] ${puzzleId}: wagon powered — departing to siding`);
  });

  // Band-colored accent strip so the motor reads as a MEDIA mechanism.
  const accent = bandColor('media');

  return (
    <>
      {/* Track rail dressing for the siding (visual only), from data. */}
      {rails.map((rail, index) => (
        <group key={index}>
          <mesh position={[(rail.from + rail.to) / 2, 0.05, rail.z - 0.75]}>
            <boxGeometry args={[rail.to - rail.from, 0.1, 0.12]} />
            <meshStandardMaterial color="#3a3428" roughness={0.7} metalness={0.5} />
          </mesh>
          <mesh position={[(rail.from + rail.to) / 2, 0.05, rail.z + 0.75]}>
            <boxGeometry args={[rail.to - rail.from, 0.1, 0.12]} />
            <meshStandardMaterial color="#3a3428" roughness={0.7} metalness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Car body: fixed body while parked (blocks the arch); collider removed
          on departure so the visual-only transit can never push the player. */}
      <RigidBody type="fixed" colliders={departed ? false : undefined} position={position}>
        {departed ? null : <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} />}
        <group ref={groupRef}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={size} />
            <meshStandardMaterial color="#4a5568" roughness={0.6} metalness={0.4} />
          </mesh>
          {/* Traction-motor accent strip facing the platform (west face). */}
          <mesh position={[-size[0] / 2 - 0.02, 0, 0]} rotation-y={-Math.PI / 2}>
            <planeGeometry args={[size[2] * 0.7, 0.3]} />
            <meshStandardMaterial
              color={accent}
              emissive={accent}
              emissiveIntensity={departed ? 0.4 : 1.1}
            />
          </mesh>
          {/* Track wheels (graybox pairs). */}
          {[-size[0] / 2 + 0.4, size[0] / 2 - 0.4].map((x) => (
            <mesh key={x} position={[x, -size[1] / 2 + 0.05, 0]} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.18, 0.18, size[2] - 0.6, 12]} />
              <meshStandardMaterial color="#2a2620" roughness={0.8} metalness={0.2} />
            </mesh>
          ))}
        </group>
      </RigidBody>
    </>
  );
}
