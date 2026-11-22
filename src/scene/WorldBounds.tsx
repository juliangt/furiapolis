import { Grid } from '@react-three/drei';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { PHYSICS_CONFIG, WORLD_PALETTE } from '@/core/config';
import { useDebugStore } from '@/core/store';

const { size, wallHeight, floorThickness, wallThickness } = PHYSICS_CONFIG.bounds;
const [width, depth] = size;

/**
 * Suelo visual + colisionadores fijos perimetrales (plano y cuatro muros
 * invisibles). Los muros son solo física de contención para los cuerpos de
 * prueba: sin malla, sin render.
 */
export function WorldBounds() {
  const gridVisible = useDebugStore((state) => state.gridVisible);
  const { friction, restitution } = PHYSICS_CONFIG.fixtures;

  return (
    <>
      {/* Plano base visual (recibe sombras). */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial
          color={WORLD_PALETTE.floor.color}
          roughness={WORLD_PALETTE.floor.roughness}
          metalness={WORLD_PALETTE.floor.metalness}
        />
      </mesh>

      {/* Grid Art Déco (celdas acero, secciones doradas); conmutable por debug. */}
      {gridVisible && (
        <Grid
          position={[0, 0, 0]}
          args={[width, depth]}
          cellSize={2}
          cellThickness={0.6}
          cellColor={WORLD_PALETTE.grid.cell}
          sectionSize={10}
          sectionThickness={1.1}
          sectionColor={WORLD_PALETTE.grid.section}
          fadeDistance={150}
          fadeStrength={1.5}
          infiniteGrid={false}
        />
      )}

      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[width / 2, floorThickness / 2, depth / 2]}
          position={[0, -floorThickness / 2, 0]}
          friction={friction}
          restitution={restitution}
        />
        <CuboidCollider
          args={[width / 2, wallHeight / 2, wallThickness / 2]}
          position={[0, wallHeight / 2, -depth / 2]}
          friction={friction}
        />
        <CuboidCollider
          args={[width / 2, wallHeight / 2, wallThickness / 2]}
          position={[0, wallHeight / 2, depth / 2]}
          friction={friction}
        />
        <CuboidCollider
          args={[wallThickness / 2, wallHeight / 2, depth / 2]}
          position={[-width / 2, wallHeight / 2, 0]}
          friction={friction}
        />
        <CuboidCollider
          args={[wallThickness / 2, wallHeight / 2, depth / 2]}
          position={[width / 2, wallHeight / 2, 0]}
          friction={friction}
        />
      </RigidBody>
    </>
  );
}
