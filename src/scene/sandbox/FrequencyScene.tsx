import { useEffect } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { SPAWN_CONFIG, WORLD_PALETTE, type Vec3 } from '@/core/config';
import { useSettingsStore } from '@/core/store';
import { FrequencyNode, Player, setEmitterActive, type FrequencyNodeProps } from '@/entities';
import type { ReceptorEffect } from '@/core/systems/frequency';

/**
 * Dev-only frequency sandbox (E03 part 3 / issue #4).
 *
 * Entered via `?scene=frequency` (see Experience.tsx), dev-gated like the
 * E02 game-feel sandbox. Instantiates emitters and receivers PURELY from the
 * declarative data array below — no per-node JSX. Validates the
 * FrequencyNode entity contract (registry, runtime, placeholder visuals,
 * named anchors) before Parts 4–6 (targeting, absorb, inject) exist.
 *
 * No targeting/absorb/inject logic here yet. Emitter active/inactive
 * (SPEC 03 §7 case 1) is toggled from the console via `__toggleEmitter`.
 */

const SPAWN: Vec3 = [SPAWN_CONFIG.position[0], SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 4];

const COLOR_GROUND = '#1c2135';
const COLOR_PEDESTAL = '#3d4a70';

/**
 * Declarative node layout (single source of truth for this test scene).
 * The multi-band receiver `rx.multi.1` exercises the per-band effect table;
 * its effects are placeholders so Part 6 has data to consume.
 */
const TEST_NODES: FrequencyNodeProps[] = [
  { id: 'em.baja.1', kind: 'emitter', bands: ['baja'], hz: 18.5, position: [-4, 1.2, -3] },
  { id: 'em.media.1', kind: 'emitter', bands: ['media'], hz: 45, position: [0, 1.2, -5] },
  { id: 'em.alta.1', kind: 'emitter', bands: ['alta'], hz: 92, position: [4, 1.2, -3] },
  {
    id: 'rx.baja.1',
    kind: 'receiver',
    bands: ['baja'],
    effects: { baja: { speedScale: 0.5 } satisfies ReceptorEffect },
    position: [-4, 1.2, 3],
  },
  { id: 'rx.media.1', kind: 'receiver', bands: ['media'], position: [0, 1.2, 5] },
  {
    id: 'rx.multi.1',
    kind: 'receiver',
    bands: ['baja', 'media', 'alta'],
    effects: { baja: { direction: -1 }, alta: { targetState: 'gate.open' } },
    position: [4, 1.2, 3],
  },
];

/** Pedestal so nodes read as physical objects (visual only, no gameplay). */
function Pedestal({ position }: { position: Vec3 }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <cylinderGeometry args={[0.6, 0.7, 1, 12]} />
      <meshStandardMaterial color={COLOR_PEDESTAL} roughness={0.6} metalness={0.15} />
    </mesh>
  );
}

/**
 * Dev console hook to toggle emitters (`__toggleEmitter(id, active)`),
 * standing in for the future inject/puzzle system. Mount-scoped, never
 * touched per frame.
 */
function useEmitterToggleControls(nodes: readonly FrequencyNodeProps[]) {
  useEffect(() => {
    const bridge = window as unknown as Record<string, unknown>;
    bridge.__toggleEmitter = (id: string, active: boolean) => {
      console.info(`[frequency-sandbox] emitter ${id} → ${active ? 'active' : 'inactive'}`);
      setEmitterActive(id, active);
    };
    console.info(
      '[frequency-sandbox] emitters:',
      nodes.filter((n) => n.kind === 'emitter').map((n) => n.id).join(', '),
      '— toggle via __toggleEmitter(id, active)',
    );
    return () => {
      delete bridge.__toggleEmitter;
    };
  }, [nodes]);
}

export function FrequencyScene() {
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);

  // The frequency sandbox is a gameplay scene: third-person player camera.
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  useEmitterToggleControls(TEST_NODES);

  return (
    <>
      {/* --- Floor + perimeter (self-contained like the E02 sandbox). ------ */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[16, 0.25, 12]} position={[0, -0.25, 0]} friction={0.9} />
        <CuboidCollider args={[16, 7, 0.5]} position={[0, 7, -12.5]} />
        <CuboidCollider args={[16, 7, 0.5]} position={[0, 7, 12.5]} />
        <CuboidCollider args={[0.5, 7, 12]} position={[-16.5, 7, 0]} />
        <CuboidCollider args={[0.5, 7, 12]} position={[16.5, 7, 0]} />
      </RigidBody>
      <mesh position={[0, -0.5, 0]} receiveShadow rotation-x={-Math.PI / 2}>
        <planeGeometry args={[32, 24]} />
        <meshStandardMaterial color={COLOR_GROUND} roughness={0.7} metalness={0.1} />
      </mesh>

      {/* --- Nodes purely from data: pedestal + FrequencyNode per entry. --- */}
      {TEST_NODES.map((node) => (
        <group key={node.id}>
          <Pedestal position={[node.position?.[0] ?? 0, 0.5, node.position?.[2] ?? 0]} />
          <FrequencyNode {...node} />
          {/* Gold marker tile so receiver vs emitter rows read at a glance. */}
          <mesh
            position={[node.position?.[0] ?? 0, 0.01, (node.position?.[2] ?? 0) + 1.2]}
            rotation-x={-Math.PI / 2}
          >
            <planeGeometry args={[0.5, 0.5]} />
            <meshBasicMaterial color={WORLD_PALETTE.accentGold} />
          </mesh>
        </group>
      ))}

      {/* --- Player ---------------------------------------------------------- */}
      <Player position={SPAWN} />
    </>
  );
}
