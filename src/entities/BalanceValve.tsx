import { useCallback, useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { BlenderAsset } from '@/assets-pipeline';
import { InteractiveNode } from './InteractiveNode';
import type { NamedNodeMap } from '@/assets-pipeline/loaders/types';
import type { Object3D } from 'three';
import { INTERACTION_STRINGS, type Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { registerInteractable, unregisterInteractable } from '@/core/systems/interaction';
import { useBalanceStore, useBalanceUiStore, useGameStore, useSaveStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { getPlayerControllerStatePin, setPlayerControllerState } from './playerRuntime';

/**
 * VISUALS (E08 part 4, issue #9): the registered `game.balance-valve`
 * console (docs/blender/sistemas/GAME-02) stands at the end of the
 * funicular track. Named nodes carry the machine's read: `BalanceNeedle`
 * (dial needle — sways idle, settles to the confirmed side),
 * `WheelCrystal` / `WheelIron` (decision wheels — slow ambient spin, the
 * chosen one turns fully on confirm) and `GateCrystal` / `GateIron`
 * (indicator flags — the chosen side's flag raises on confirm).
 */
export interface BalanceValveProps {
  id: string;
  /** Level whose end this valve closes (carried into the decision). */
  levelId: string;
  /** 0-based slot this valve records (`balanceStore.decisions[index]`). */
  decisionIndex: number;
  position?: Vec3;
  /** Yaw so the console front (model −Z after export) faces the approach. */
  rotationY?: number;
  /**
   * Puzzle latch that ARMS the valve (the level's exit puzzle — e.g.
   * `PUZ-01-D`): a saved game restored past the exit still offers the
   * pending decision even though `level:completed` fired in a previous
   * session. When omitted, only this session's `level:completed` arms it.
   */
  armOnPuzzle?: string;
  /**
   * ARM the valve immediately on mount (issue #112): the N8 arena-entry
   * valve is NOT a level-end valve — it is always available (it gates the
   * boss fight itself). Default `false`: every other valve keeps arming by
   * `level:completed` / `armOnPuzzle`.
   */
  armedOnMount?: boolean;
}

/**
 * Balance Valve (SPEC 05 §4.1, E08 part 4 — issue #9): the campaign-loop
 * entity. Interacting at level end opens the diegetic 2-step Balance
 * overlay (RF-104, SPEC 11 §3) via `balanceUiStore`; confirming writes the
 * FIRST campaign decision into `balanceStore` (irreversible, RF-044) and
 * the `checkpoint:requested` emitted there persists it (E05 save schema —
 * no schema change needed: `balance` was in v1 from the start).
 *
 * Conventions: extends `InteractiveNode` (entity registration, `interactive`
 * kind — no genre logic in the base); interaction goes through the central
 * system (`registerInteractable` + `interaction:activated`, RF-007/RF-102)
 * exactly like `CalibrationStation`. While the overlay is open the player
 * controller is pinned to `interacting` (movement locked); the pin releases
 * when the overlay closes (confirm or cancel) — never left dangling on
 * unmount.
 */
export function BalanceValve({
  id,
  levelId,
  decisionIndex,
  position = [0, 0, 0],
  rotationY = 0,
  armOnPuzzle,
  armedOnMount = false,
}: BalanceValveProps) {
  const registerEntity = useGameStore((state) => state.registerEntity);
  const unregisterEntity = useGameStore((state) => state.unregisterEntity);

  // Decision state is store state (reactive, cheap — flips once per run).
  const decided = useBalanceStore((state) => state.decisions[decisionIndex] !== undefined);

  // Armed = level finished (this session's `level:completed`), restored
  // past the exit puzzle, or the always-on N8 arena valve (`armedOnMount`,
  // issue #112). One-shot mirrors; never per-frame state.
  const [armed, setArmed] = useState(
    () =>
      armedOnMount ||
      (armOnPuzzle ? useSaveStore.getState().puzzlesSolved.includes(armOnPuzzle) : false),
  );
  const armedRef = useRef(armed);
  useEffect(() => {
    armedRef.current = armed;
  }, [armed]);

  const ownsPinRef = useRef(false);

  // Pulse reveal outline handle (SPEC 03 §3.4 effect ④, issue #121): the
  // console body group the selection-based outline draws around.
  const bodyRef = useRef<Object3D | null>(null);

  // Driveable nodes from the console clone (see visuals docstring).
  const needleRef = useRef<Object3D | null>(null);
  const wheelCrystalRef = useRef<Object3D | null>(null);
  const wheelIronRef = useRef<Object3D | null>(null);
  const gateCrystalRef = useRef<Object3D | null>(null);
  const gateIronRef = useRef<Object3D | null>(null);

  const handleNodesReady = useCallback((nodes: NamedNodeMap) => {
    needleRef.current = nodes['BalanceNeedle'] ?? null;
    wheelCrystalRef.current = nodes['WheelCrystal'] ?? null;
    wheelIronRef.current = nodes['WheelIron'] ?? null;
    gateCrystalRef.current = nodes['GateCrystal'] ?? null;
    gateIronRef.current = nodes['GateIron'] ?? null;
  }, []);

  useEffect(() => {
    registerEntity(id, 'interactive');
    gameEvents.emit('entity:spawned', { id, kind: 'interactive' });
    registerInteractable({
      id,
      name: INTERACTION_STRINGS.balance.name,
      action: INTERACTION_STRINGS.balance.action,
      position,
      // Full-envelope proxy (issue #90): the nearest stand point against the
      // console front is ~2.58 m from the anchor (2.23 m proxy half-depth +
      // 0.35 m capsule radius), past the default 2.5 m radius — widen it.
      radiusM: 3.2,
      // Pulse reveal outline target (issue #121). The ref starts null and is
      // attached on mount — the registry entry stays the same object.
      outline: bodyRef,
    });
    // Level-end arming: `level:completed` for THIS level opens the valve.
    const offCompleted = gameEvents.on('level:completed', ({ levelId: completed }) => {
      if (completed === levelId) setArmed(true);
    });
    // In-session arming: the exit-puzzle latch (`armOnPuzzle`) fires while
    // this valve is already mounted (the normal flow — the player solves
    // PUZ-xx-XX then walks to the console). The mount-time initializer only
    // covers saves RESTORED past the puzzle.
    const offPuzzle = armOnPuzzle
      ? gameEvents.on('puzzle:solved', ({ puzzleId }) => {
          if (puzzleId === armOnPuzzle) setArmed(true);
        })
      : null;
    return () => {
      offCompleted();
      offPuzzle?.();
      unregisterInteractable(id);
      unregisterEntity(id);
      gameEvents.emit('entity:removed', { id });
    };
  }, [id, levelId, armOnPuzzle, position, registerEntity, unregisterEntity]);

  // Activation path: the central interaction system owns the E edge; the
  // valve only answers while ARMED and UNDECIDED (decision final, RF-044).
  useEffect(() => {
    const offActivated = gameEvents.on('interaction:activated', ({ nodeId }) => {
      if (nodeId !== id) return;
      if (!armedRef.current || decided) return;
      if (useBalanceUiStore.getState().step !== 'closed') return;
      ownsPinRef.current = true;
      setPlayerControllerState('interacting');
      useBalanceUiStore.getState().open(levelId, decisionIndex);
    });
    return offActivated;
  }, [id, levelId, decisionIndex, decided]);

  // Release the movement pin when the overlay closes (confirm or cancel).
  // Subscribed (not polled) so the frame loop stays free of React state.
  useEffect(() => {
    return useBalanceUiStore.subscribe((state) => {
      if (state.step === 'closed' && ownsPinRef.current) {
        ownsPinRef.current = false;
        if (getPlayerControllerStatePin() === 'interacting') {
          setPlayerControllerState(null);
        }
      }
    });
  }, []);

  // Unmount safety: never leave the controller pinned.
  useEffect(
    () => () => {
      if (ownsPinRef.current && getPlayerControllerStatePin() === 'interacting') {
        setPlayerControllerState(null);
      }
    },
    [],
  );

  // Console read: idle sway/spin; once decided, the needle settles to the
  // chosen side, the chosen wheel turns fully and its gate flag raises.
  // All mutations hit three.js objects on the GAME delta (RF-137) — no
  // React state in the frame.
  useFrame((state) => {
    const gameDelta = getGameDelta();
    const t = state.clock.elapsedTime;
    const decision = useBalanceStore.getState().decisions[decisionIndex];

    if (needleRef.current) {
      if (decision) {
        // Settle toward the confirmed side (−30° cristal / +30° hierro).
        const target = decision === 'cristal' ? -Math.PI / 6 : Math.PI / 6;
        const needle = needleRef.current;
        needle.rotation.z += (target - needle.rotation.z) * Math.min(1, gameDelta * 3);
      } else {
        needleRef.current.rotation.z = Math.sin(t * 1.1) * 0.28;
      }
    }
    // Wheels: slow ambient spin while undecided; the CHOSEN wheel turns a
    // full open swing on confirm (and keeps still afterward).
    const spin = (ref: { current: Object3D | null }, open: boolean) => {
      const wheel = ref.current;
      if (!wheel) return;
      if (open) {
        wheel.rotation.z = Math.min(Math.PI * 1.5, wheel.rotation.z + gameDelta * 2.4);
      } else if (!decision) {
        wheel.rotation.z += gameDelta * 0.35;
      }
    };
    spin(wheelCrystalRef, decision === 'cristal');
    spin(wheelIronRef, decision === 'hierro');
    // Gate flags: chosen side raises (hinge rotation.x), others rest.
    const flag = (ref: { current: Object3D | null }, open: boolean) => {
      const node = ref.current;
      if (!node) return;
      const target = open ? -Math.PI / 2 : 0;
      node.rotation.x += (target - node.rotation.x) * Math.min(1, gameDelta * 3);
    };
    flag(gateCrystalRef, decision === 'cristal');
    flag(gateIronRef, decision === 'hierro');
  });

  return (
    <InteractiveNode
      id={id}
      label={`balance-valve-${id}`}
      position={position}
      disabled={!armed || decided}
    >
      <group ref={bodyRef} rotation-y={rotationY} name={`balance-valve-body-${id}`}>
        {/* Solid console: fixed box proxy over the desk+cabinet envelope so
            Juan cannot walk through (RF-131 spirit — registry preset `none`,
            the proxy lives with the entity, same route as GAME-01). The
            interaction radius (2.5 m) reaches well past it. Sized from the
            real .glb bbox (x ±1.57, y −1.04..1.23, z −2.2..0.61 — issue #90:
            the old 1.5×2.2×1.1 box only covered the back third, so the desk
            half facing the arriving player was walk-through): the box covers
            the full above-floor envelope, and its west face (x 87.77 world at
            the N1 vestibule) stays clear of the parked funicular car (max
            x 87.7). */}
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[1.6, 0.65, 1.45]} position={[0, 0.65, -0.78]} />
        </RigidBody>
        {/* Decision console (registered `game.balance-valve`, GAME-02).
            excludeVision: the amber/brass read stays out of the schematic
            swap (same mechanism as the calibration altar). Static merge
            (issue #47 phase 3): only the driveable named nodes keep their
            meshes; the rest folds into per-material merged draws. */}
        <BlenderAsset
          asset="game.balance-valve"
          onNodesReady={handleNodesReady}
          userData={{ excludeVision: true }}
          mergeStaticExcept={[
            'BalanceNeedle',
            'WheelCrystal',
            'WheelIron',
            'GateCrystal',
            'GateIron',
          ]}
        />
      </group>
    </InteractiveNode>
  );
}
