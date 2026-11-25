import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { LEVEL_06_WALLS } from './level-06.data';

/**
 * Auditorium shell (E14 part 5): the perimeter wall colliders from
 * `LEVEL_06_WALLS` (including the west doorway gap for PUZ-06-C and the
 * valve alcove shell) + their graybox wall meshes. Fixed bodies — static,
 * no per-frame work. HITO-07 interior kit is pending (documented): the
 * graybox slabs ARE the auditorium read for now.
 */
export function Auditorium() {
  return (
    <RigidBody type="fixed" colliders={false}>
      {LEVEL_06_WALLS.map((wall, index) => (
        <group key={index}>
          <CuboidCollider
            args={[wall.size[0] / 2, wall.size[1] / 2, wall.size[2] / 2]}
            position={wall.position}
          />
          <mesh castShadow receiveShadow position={wall.position}>
            <boxGeometry args={wall.size} />
            <meshStandardMaterial color="#2a2338" roughness={0.7} metalness={0.2} />
          </mesh>
        </group>
      ))}
    </RigidBody>
  );
}
