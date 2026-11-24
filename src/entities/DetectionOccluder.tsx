import { useEffect, useRef } from 'react';
import type { RapierRigidBody } from '@react-three/rapier';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { registerDetectionOccluder } from '@/core/systems';
import type { DetectionOccluderDef } from '@/core/config';

/**
 * Detection occluder (E09 part 3, issue #10 — `DetectionOccluderDef` level
 * data made physical): renders the box, mounts its collider, and — when
 * `dynamic: true` (gates, maneuverable covers) — registers the rigid-body
 * handle in `core/systems/detectionOccluders.ts` so it blocks detection
 * rays. Static placements occlude by default (fixed body, no registration).
 *
 * Visuals are shadow-casting on purpose: the SAME geometry that blocks the
 * raycast must cast the real rendered shadow (verification contract, E09
 * part 3 — what occludes detection is what the player sees shade the room).
 */

export interface DetectionOccluderProps extends DetectionOccluderDef {
  /** Body type for dynamic occluders (gates are usually kinematic). Default `fixed`. */
  bodyType?: 'fixed' | 'kinematicPosition' | 'dynamic';
  /** Color for the debug/graybox material. */
  color?: string;
}

export function DetectionOccluder({
  id,
  position,
  size,
  dynamic = false,
  bodyType = 'fixed',
  color = '#3a4468',
}: DetectionOccluderProps) {
  const bodyRef = useRef<RapierRigidBody>(null);

  // Dynamic occluders must be DECLARED to block detection (the core
  // semantics); static fixed geometry occludes without registration.
  useEffect(() => {
    if (!dynamic) return;
    const handle = bodyRef.current?.handle;
    if (handle === undefined) return;
    return registerDetectionOccluder(handle);
  }, [dynamic, id]);

  const type = bodyType === 'fixed' ? 'fixed' : bodyType === 'dynamic' ? 'dynamic' : 'kinematicPosition';

  return (
    <RigidBody
      ref={bodyRef}
      type={type}
      colliders={false}
      position={position}
    >
      <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} />
      <mesh castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color={color} roughness={0.8} metalness={0.1} />
      </mesh>
    </RigidBody>
  );
}
