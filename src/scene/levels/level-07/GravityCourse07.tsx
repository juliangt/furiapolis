import { DoubleSide } from 'three';
import { LEVEL_07_WALKWAY } from './level-07.data';

/**
 * PUZ-07-B INVERTED WALKWAY visuals (E15 part 6, issue #16). The glass
 * walkway is rendered INVERTED overhead — slab + hanging ribs + underside
 * light strip read as a ceiling walkway from below. Since #132 the
 * `gz.n7.puz07b` zone resolves to TRUE inversion: the player rises from the
 * pads, lands on the slab's UNDERSIDE (fixed collider in LEVEL_07_FLOORS)
 * and walks the ceiling to the landing ledge; the KCC up-vector flip and
 * the pose/camera roll come from the controller (issue #132).
 */
export function GravityCourse07() {
  const w = LEVEL_07_WALKWAY;
  const cx = (w.x0 + w.x1) / 2;
  const length = w.x1 - w.x0;

  return (
    <group>
      {/* Overhead walkway slab. */}
      <mesh position={[cx, w.bottomY + w.thickness / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, w.thickness, 4.8]} />
        <meshStandardMaterial color="#274a56" roughness={0.35} metalness={0.4} />
      </mesh>
      {/* Hanging ribs (the "upward" floor structure of the inversion). */}
      {Array.from({ length: 6 }, (_, i) => {
        const x = w.x0 + 2 + (length - 4) * (i / 5);
        return (
          <mesh key={`rib-${i}`} position={[x, w.bottomY - 0.4, 0]}>
            <boxGeometry args={[0.3, 0.8, 3.2]} />
            <meshStandardMaterial color="#274a56" roughness={0.5} metalness={0.3} />
          </mesh>
        );
      })}
      {/* Underside light strip. */}
      <mesh position={[cx, w.bottomY - 0.01, 0]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[length, 4.4]} />
        <meshStandardMaterial color="#7fd8e8" emissive="#3fb8af" emissiveIntensity={0.6} side={DoubleSide} />
      </mesh>
    </group>
  );
}
