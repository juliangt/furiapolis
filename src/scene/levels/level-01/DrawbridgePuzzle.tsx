import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import type { Group } from 'three';
import { bandColor } from '@/core/config';
import { useSaveStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import {
  advanceDrawbridge,
  deckPitchAngle,
  isColliderActive,
  type DrawbridgePhase,
  type DrawbridgeState,
} from '@/core/systems/drawbridge';
import {
  getFrequencyNode,
  setReceiverBusy,
  setReceiverCurrentEffect,
} from '@/entities/frequencyNodeRuntime';
import { LEVEL_01_DRAWBRIDGE } from './level-01.data';

/**
 * PUZ-01-E mechanism — drawbridge (RF-055; issue #138, owner decision B:
 * "add one drawbridge level element"). Composed by `Level01.tsx`; all
 * constants live in `LEVEL_01_DRAWBRIDGE` (level-01.data.ts) and the state
 * machine is the pure `core/systems/drawbridge.ts` (unit-tested).
 *
 * MECHANISM DESIGN
 * - The graybox deck starts RAISED (`open`) over the Túnel 2 zanja (x
 *   30..35): the 5 m gap is deliberately unjumpable (SPEC 13 §10, declared
 *   as `gaps.n1.zanja` in the validator fixture), so the path east is
 *   physically blocked.
 * - Injecting BAJA into `rx.n1.puente` delivers `targetState:
 *   'drawbridge.deploy'` via the standard receiver effect table (InjectSystem
 *   → `setReceiverCurrentEffect`); this component READS the runtime each
 *   frame (same pattern as WagonPuzzle) and starts the heavy, slow lowering
 *   pivot around the west hinge (open → opening → closed, SPEC 03: baja =
 *   heavy slow movement → puentes levadizos).
 * - PUSH-FREE (RF-055 acceptance): the deck collider only exists while the
 *   deck is fully raised (`open`) or fully deployed (`closed`) — it is
 *   retired BEFORE the first moved frame of `opening`, so the animated deck
 *   is visual-only and can never push or crush the player. The raised
 *   (`open`) deck stands vertical against the tunnel face, out of the
 *   walking band.
 * - PERSISTENCE (RF-087): on the deploy trigger `markPuzzleSolved('PUZ-01-E')`
 *   latches immediately (survives death/respawn and sessions); a solved
 *   reload mounts the deck already `closed`.
 *
 * No per-frame React state: the one-shot `phase` mirror flips only on
 * trigger/restore (it drives the declarative collider swap); the deck pitch
 * mutates the group transform in `useFrame` from the pure state machine.
 */
export function DrawbridgePuzzle() {
  const { puzzleId, receiverId, hinge, deckSize, deploySpeed, raisedAngle } =
    LEVEL_01_DRAWBRIDGE;
  const groupRef = useRef<Group>(null);
  // Solved latch read ONCE at mount (RF-087): a solved puzzle mounts the
  // deck already deployed. Deaths never unmount the scene, so no restore
  // effect is needed — the initializer covers session reloads (same
  // convention as WagonPuzzle's `departed` initializer).
  const solvedAtMount = useSaveStore.getState().puzzlesSolved.includes(puzzleId);
  // Pure state machine instance (mutated in useFrame — never re-rendered).
  const machine = useRef<DrawbridgeState>(
    solvedAtMount ? { phase: 'closed', progress: 1 } : { phase: 'open', progress: 0 },
  );
  // One-shot declarative mirror of the phase (drives the collider swap and
  // the accent lamp — re-renders only on the deploy trigger).
  const [phase, setPhase] = useState<DrawbridgePhase>(solvedAtMount ? 'closed' : 'open');

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    // Simulation delta (RF-137): the lowering freezes while paused.
    const delta = getGameDelta();

    if (machine.current.phase === 'open') {
      const effect = getFrequencyNode(receiverId)?.currentEffect ?? null;
      if (!effect?.targetState) return;
      // Deploy trigger: consume the effect, latch the puzzle (RF-087) and
      // start `opening` — the collider swap happens on THIS frame's render
      // commit via the phase mirror, before the deck visibly moves.
      machine.current = { phase: 'opening', progress: 0 };
      setPhase('opening');
      setReceiverCurrentEffect(receiverId, null);
      setReceiverBusy(receiverId, false);
      useSaveStore.getState().markPuzzleSolved(puzzleId);
      console.info(`[level-01] ${puzzleId}: baja accepted — drawbridge lowering`);
    }

    if (machine.current.phase !== 'opening') return;
    const result = advanceDrawbridge(machine.current, deploySpeed, delta);
    machine.current = result.state;
    const angle = deckPitchAngle(result.state.progress, raisedAngle);
    // Pivot around the west hinge: the deck group sits AT the hinge and the
    // deck mesh is offset by half its span along +X, so rotating the group's
    // Z axis swings the far edge down to the east slab.
    group.rotation.z = angle;
    if (result.justClosed) {
      setPhase('closed');
      console.info(`[level-01] ${puzzleId}: drawbridge deployed — zanja crossing open`);
    }

    if (import.meta.env.DEV) {
      const bridge = window as unknown as Record<string, unknown>;
      bridge.__drawbridge = () => ({
        phase: machine.current.phase,
        progress: machine.current.progress,
        puzzleSolved: useSaveStore.getState().puzzlesSolved.includes(puzzleId),
      });
    }
  });

  // Baja accent (amber, SPEC 03) so the mechanism reads as a BAND BAJA one.
  const accent = bandColor('baja');
  const [span, thickness, width] = deckSize;

  return (
    <>
      {/* Deck: fixed body at the hinge; the collider swap is declarative on
          the phase mirror — present fully raised or fully deployed, retired
          for the whole opening animation (RF-055 push-free). */}
      <RigidBody type="fixed" colliders={false} position={hinge}>
        {/* The RF-055 rule from the tested machine drives the swap: no
            collider exists while `opening` — the animated deck is
            visual-only and can never push or crush the player. */}
        {isColliderActive({ phase, progress: phase === 'closed' ? 1 : 0 }) &&
          (phase === 'open' ? (
            // Raised pose: deck standing on its west end against the zanja
            // face (vertical cuboid), far edge up — out of the walking band.
            <CuboidCollider
              args={[thickness / 2, span / 2, width / 2]}
              position={[thickness / 2, span / 2, 0]}
            />
          ) : (
            // Deployed pose: horizontal slab flush with both slab tops.
            <CuboidCollider args={[span / 2, thickness / 2, width / 2]} />
          ))}
        <group ref={groupRef} rotation-z={phase === 'closed' ? 0 : raisedAngle}>
          {/* Graybox deck (explicit collider above — RF-131: mesh never
              collides), offset half-span along +X from the hinge. */}
          <mesh position={[span / 2, 0, 0]} castShadow>
            <boxGeometry args={[span, thickness, width]} />
            <meshStandardMaterial color="#4a4136" roughness={0.7} metalness={0.4} />
          </mesh>
          {/* Deck top walking strips (kit plate dressing, visual only). */}
          {[(-width + 1) / 2, (width - 1) / 2].map((z) => (
            <mesh key={z} position={[span / 2, thickness / 2 + 0.01, z]}>
              <boxGeometry args={[span - 0.3, 0.02, 1]} />
              <meshStandardMaterial color="#5c5244" roughness={0.8} metalness={0.2} />
            </mesh>
          ))}
        </group>
      </RigidBody>

      {/* Hinge pedestal + baja accent lamp at the west zanja edge. */}
      <mesh position={[hinge[0] - 0.2, 0.55, hinge[2] - width / 2 - 0.15]} castShadow>
        <boxGeometry args={[0.7, 1, 0.4]} />
        <meshStandardMaterial color="#3a3428" roughness={0.7} metalness={0.4} />
      </mesh>
      <mesh
        position={[hinge[0] - 0.2, 1.15, hinge[2] - width / 2 - 0.34]}
        rotation-y={Math.PI}
      >
        <circleGeometry args={[0.14, 20]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={phase === 'closed' ? 0.3 : 1.2}
        />
      </mesh>
    </>
  );
}
