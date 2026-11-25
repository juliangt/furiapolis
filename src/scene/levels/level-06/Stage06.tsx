import { useEffect, useState } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { BlenderAsset } from '@/assets-pipeline/BlenderAsset';
import { WORLD_PALETTE } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useSaveStore } from '@/core/store';
import { MovingPlatform } from '@/scene/MovingPlatform';
import { LEVEL_06_STAGE, LEVEL_06_STAGE_TRIGGER } from './level-06.data';

/**
 * The rotating stage (E14 part 3 promoted): a rigid orbit disc — the E07c
 * ANGULAR CARRY (riders get ω×r delta + tangent velocity + yaw delta) —
 * dressed with the drum + gold off-center marker and the `prop.n6.stage-rig`
 * gear train behind it. CHAINED TO THE ACOUSTIC DOOR: `active` only once
 * PUZ-06-A is solved (the documented part-3 choice); a latched save mounts
 * it already spinning (RF-087). Boarding steps (0.3 m, autostep) at the
 * south rim.
 *
 * Event-driven flip, never per-frame state (rule 1): the chain solves at
 * most once per session.
 */
export function Stage06() {
  const [active, setActive] = useState(() =>
    useSaveStore.getState().puzzlesSolved.includes(LEVEL_06_STAGE.gateOnPuzzle),
  );

  useEffect(() => {
    return gameEvents.on('chain:success', ({ chainId }) => {
      if (chainId === LEVEL_06_STAGE.gateOnPuzzle) setActive(true);
    });
  }, []);

  return (
    <>
      <MovingPlatform
        config={{
          id: 'carrier.n6.escenario',
          mode: 'rotor',
          origin: LEVEL_06_STAGE.center,
          size: [8, 0.4, 8],
          angularSpeed: LEVEL_06_STAGE.angularSpeed,
          active,
        }}
      >
        {/* Stage visuals ride INSIDE the disc body (children replace the
            graybox default): drum + gold off-center marker so the spin
            reads, plus the brass rim of the scenario. */}
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[4, 4, 0.4, 40]} />
          <meshStandardMaterial color="#4a3a55" roughness={0.55} metalness={0.35} />
        </mesh>
        <mesh position={[2.2, 0.21, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.2, 1.2]} />
          <meshBasicMaterial color={WORLD_PALETTE.accentGold} />
        </mesh>
      </MovingPlatform>
      {[0.15, 0.45].map((h) => (
        <RigidBody key={`stage.step.${h}`} type="fixed" colliders={false} position={[0, h, 4.6]}>
          <CuboidCollider args={[1, 0.15, 0.5]} friction={0.9} />
          <mesh castShadow receiveShadow>
            <boxGeometry args={[2, 0.3, 1]} />
            <meshStandardMaterial color="#2c3856" roughness={0.6} metalness={0.15} />
          </mesh>
        </RigidBody>
      ))}
      <group position={[0, 0, 12.6]}>
        {/* Static merge (issue #67): the gear train is background dressing
            with no animated nodes — every sub-mesh is rigid relative to the
            clone root, so they fold into one draw per material (main pass +
            vision NormalPass). */}
        <BlenderAsset asset="prop.n6.stage-rig" mergeStaticExcept={[]} />
      </group>
      <StageSpinProbe active={active} />
    </>
  );
}

/** DEV-only probe: `__stageActive()` mirrors the rotor gate for playtests. */
function StageSpinProbe({ active }: { active: boolean }) {
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (globalThis as unknown as Record<string, unknown>).__stageActive = () => active;
    return () => {
      delete (globalThis as unknown as Record<string, unknown>).__stageActive;
    };
  }, [active]);
  return null;
}

export { LEVEL_06_STAGE_TRIGGER };
