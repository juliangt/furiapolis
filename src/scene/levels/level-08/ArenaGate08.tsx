import { useEffect, useState } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { useBalanceStore, useBossStore } from '@/core/store';
import { gameEvents } from '@/core/events';
import { LEVEL_08_ARENA_GATE } from './level-08.data';
import { arenaGateOpensOnDecision, arenaGateStartsOpen } from './arenaGateRules';

/**
 * ArenaGate08 (issue #112 — GDD §5.4): the physical gate of the boss arena.
 *
 * The final Balance Valve (`LEVEL_08_BALANCE_VALVE`, decision 8) stands on
 * the entry platform BEFORE this gate; while the decision is pending a
 * solid bar blocks the radial bridge (z ≈ 30) and the boss stays idle
 * (`bossStore.tick` is a no-op while not engaged). Confirming the 8th
 * decision opens the gate and engages the fight (`beginFight`) — no run
 * can reach Armonía Cero with fewer than the 8 decisions.
 *
 * A save restored with all 8 decisions in mounts the gate ALREADY open
 * (`arenaGateStartsOpen`), consistently with `initialBossEngaged`.
 *
 * React state flips at most once per run (gate open is terminal); the
 * frame loop never touches it.
 */
export function ArenaGate08() {
  const [open, setOpen] = useState(() =>
    arenaGateStartsOpen(useBalanceStore.getState().decisions.length),
  );

  useEffect(() => {
    const offConfirmed = gameEvents.on('balance:decision-confirmed', ({ index }) => {
      if (!arenaGateOpensOnDecision(index)) return;
      setOpen(true); // Terminal: the decision is irreversible (RF-044).
      useBossStore.getState().beginFight();
    });
    return offConfirmed;
  }, []);

  if (open) return null;
  const { position, size } = LEVEL_08_ARENA_GATE;
  return (
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} position={position} />
      {/* Visible bar across the bridge — reads as a locked bulkhead until
          the final decision swings it away (disappears with the collider). */}
      <mesh position={position} castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color="#8a5a2b" roughness={0.7} metalness={0.35} />
      </mesh>
    </RigidBody>
  );
}
