import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { BlenderAsset } from '@/assets-pipeline';
import type { Group } from 'three';
import { bandColor } from '@/core/config';
import { useSaveStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { gameEvents } from '@/core/events';
import { setReceiverBusy, setReceiverCurrentEffect } from '@/entities';
import { LEVEL_01_SUBSTATION } from './level-01.data';

/** Namespaced save key for a receiver latch (lives in `puzzlesSolved`). */
function flagId(puzzleId: string, receiverId: string): string {
  return `${puzzleId}.${receiverId}`;
}

/**
 * PUZ-01-C mechanism — substation reactivation (SPEC 09 N1 beat ③, E07 part
 * 5). Composed by `Level01.tsx`; all constants live in `LEVEL_01_SUBSTATION`
 * (level-01.data.ts).
 *
 * MECHANISM DESIGN
 * - FREE ORDER: each of the three receivers (`rx.n1.sub-1..3`, bands baja/
 *   media/alta) latches on its FIRST accepted injection, whatever order the
 *   player plays them. Wrong-band injections are rejected by the pure system
 *   (band-mismatch) and never touch the latch.
 * - PER-STEP FEEDBACK (in-scene, no HUD): the FrequencyNode ring latches
 *   solid on acceptance (entity-level), and the gauge column beside the row
 *   lights one band-colored lamp per latched receiver.
 * - SOLVED: all 3 latched → `markPuzzleSolved('PUZ-01-C')` and the substation
 *   gauges light; the graybox gate sealing the exit arch to the funicular
 *   dock (x = 60) slides UP into the wall (visual-only transit — the player
 *   approaches from the west, the panel moves away from them; the collider
 *   drops at the first frame of travel so it can never push or crush).
 * - PERSISTENCE (RF-087): each receiver latch is stored as a NAMESPACED
 *   sub-flag in `puzzlesSolved` (`PUZ-01-C.<receiverId>` — the schema-pure
 *   E07-review representation; `saveStore.markPuzzleFlag` persists it
 *   immediately) so latches survive death/respawn mid-puzzle AND sessions;
 *   a solved PUZ-01-C reloads with all lamps lit and the gate already open.
 *
 * No per-frame React state: latch/solve flips are one-shot (`useState`
 * mirrors), the gate travel mutates the group transform in `useFrame`.
 */
export function SubstationPuzzle() {
  const { puzzleId, receivers, gauge, gate } = LEVEL_01_SUBSTATION;
  const gateGroupRef = useRef<Group>(null);
  // One-shot latch mirror for the gauge lamps (flips only on latch/restore).
  const [latchedFlags, setLatchedFlags] = useState<boolean[]>(() =>
    receivers.map((r) =>
      useSaveStore.getState().puzzlesSolved.includes(flagId(puzzleId, r.receiverId)),
    ),
  );
  // One-shot solved mirror for the gauges + gate start state.
  const [solved, setSolved] = useState(() =>
    useSaveStore.getState().puzzlesSolved.includes(puzzleId),
  );
  const latchedRef = useRef<boolean[]>([...latchedFlags]);
  const solvedRef = useRef(solved);

  // Restore: a solved puzzle implies every latch; unsolved keeps whatever
  // per-receiver flags are already registered (RF-087).
  useEffect(() => {
    if (useSaveStore.getState().puzzlesSolved.includes(puzzleId)) {
      latchedRef.current = receivers.map(() => true);
      solvedRef.current = true;
      setLatchedFlags([...latchedRef.current]);
      setSolved(true);
    }
  }, [puzzleId, receivers]);

  // Latch on accepted injections (free order); clear the receiver so the
  // node returns to idle after consuming the sample (same contract as the
  // pit platforms). Deaths never unmount the scene, so latches hold across
  // respawns; the flag in the save store covers reloads.
  useEffect(() => {
    return gameEvents.on('frequency:injected', ({ nodeId, accepted }) => {
      if (!accepted) return;
      const index = receivers.findIndex((r) => r.receiverId === nodeId);
      if (index < 0 || latchedRef.current[index]) return;
      latchedRef.current[index] = true;
      useSaveStore.getState().markPuzzleFlag(flagId(puzzleId, receivers[index].receiverId));
      setReceiverCurrentEffect(receivers[index].receiverId, null);
      setReceiverBusy(receivers[index].receiverId, false);
      setLatchedFlags([...latchedRef.current]);
      if (latchedRef.current.every(Boolean) && !solvedRef.current) {
        solvedRef.current = true;
        setSolved(true);
        useSaveStore.getState().markPuzzleSolved(puzzleId);
        console.info(`[level-01] ${puzzleId}: substation reactivated — dock gate opening`);
      } else {
        console.info(`[level-01] ${puzzleId}: receiver latched (${index + 1}/3)`);
      }
    });
  }, [puzzleId, receivers]);

  // Gate travel: slides up into the wall while solved until fully open.
  // Dev-only telemetry for headless verification is refreshed here too (refs
  // are only read inside the frame callback, never during render).
  useFrame(() => {
    // Simulation delta (RF-137): gate travel freezes while paused/hidden.
    const delta = getGameDelta();
    const group = gateGroupRef.current;
    if (group && solvedRef.current && group.position.y < gate.position[1] + gate.openRise) {
      group.position.y = Math.min(
        gate.position[1] + gate.openRise,
        group.position.y + gate.openSpeed * delta,
      );
    }
    if (import.meta.env.DEV) {
      const bridge = window as unknown as Record<string, unknown>;
      bridge.__substation = () => ({
        latched: [...latchedRef.current],
        solved: solvedRef.current,
        gateOpen: group
          ? group.position.y >= gate.position[1] + gate.openRise - 0.01
          : solvedRef.current,
        puzzlesSolved: useSaveStore.getState().puzzlesSolved,
      });
    }
  });

  return (
    <>
      {/* Gauge column with one band-colored lamp per receiver (bottom→top in
          receivers[] order); gauges light + column crown lamp on solve. */}
      <group position={gauge.position}>
        <mesh position={[0, 1.6, 0]} castShadow>
          <boxGeometry args={[0.5, 3.2, 0.4]} />
          <meshStandardMaterial color="#3a3428" roughness={0.7} metalness={0.4} />
        </mesh>
        {receivers.map((receiver, index) => {
          const accent = bandColor(receiver.key);
          return (
            <mesh
              key={receiver.key}
              position={[0.26, gauge.lampYs[index], 0]}
              rotation-y={Math.PI / 2}
            >
              <circleGeometry args={[0.16, 20]} />
              <meshStandardMaterial
                color={accent}
                emissive={accent}
                emissiveIntensity={latchedFlags[index] ? 1.4 : 0.12}
              />
            </mesh>
          );
        })}
        {/* Substation gauges (solve feedback): big dial + crown lamp. */}
        <mesh position={[-0.26, 2.9, 0]} rotation-y={-Math.PI / 2}>
          <circleGeometry args={[0.3, 24]} />
          <meshStandardMaterial
            color="#d8b45a"
            emissive="#d8b45a"
            emissiveIntensity={solved ? 1.4 : 0.1}
          />
        </mesh>
        <mesh position={[0, 3.35, 0]}>
          <sphereGeometry args={[0.14, 16, 12]} />
          <meshStandardMaterial
            color="#d8b45a"
            emissive="#d8b45a"
            emissiveIntensity={solved ? 1.6 : 0.08}
          />
        </mesh>
      </group>

      {/* Exit-arch gate (E08 part 3): the graybox panel is now the registered
          `game.floodgate` (GAME-05), scaled to the arch envelope — model panel
          6 wide x 3 high x 0.6 thick (base origin) → 4 wide (arch z) x 3.6
          high x 0.7 thick: scale [0.667, 1.2, 1.167], rotated π/2 so the
          model X width maps onto the arch's z span. The RigidBody already
          sits at gate.position (panel center y 1.9); the model is dropped by
          1.8 so the panel BASE lands on the floor tops (y 0.1) and the
          scaled panel center stays on the collider. */}
      <RigidBody type="fixed" colliders={false} position={gate.position}>
        {solved ? null : <CuboidCollider args={[gate.size[0] / 2, gate.size[1] / 2, gate.size[2] / 2]} />}
        <group ref={gateGroupRef}>
          <BlenderAsset
            asset="game.floodgate"
            position={[0, -1.8, 0]}
            rotation-y={Math.PI / 2}
            scale={[4 / 6, 3.6 / 3, 0.7 / 0.6]}
            // Static merge (issue #47 phase 3): the panel has no animated
            // nodes — everything folds into per-material merged draws.
            mergeStaticExcept={[]}
          />
        </group>
      </RigidBody>
    </>
  );
}
