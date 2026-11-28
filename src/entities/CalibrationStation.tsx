import { useCallback, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderCollider, RigidBody } from '@react-three/rapier';
import { BlenderAsset } from '@/assets-pipeline';
import type { NamedNodeMap } from '@/assets-pipeline/loaders/types';
import type { MeshStandardMaterial, Object3D } from 'three';
import {
  HARMONY_CONFIG,
  INTERACTION_STRINGS,
  type Vec3,
} from '@/core/config';
import { gameEvents } from '@/core/events';
import { registerInteractable, unregisterInteractable } from '@/core/systems/interaction';
import { useGameStore, useHarmonyStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import {
  advanceCalibrationChannel,
  startCalibrationChannel,
  type CalibrationChannel,
} from '@/core/systems/calibration';
import {
  getCalibrationStation,
  registerCalibrationStation,
  unregisterCalibrationStation,
} from './calibrationStationRuntime';
import { getPlayerControllerStatePin, setPlayerControllerState } from './playerRuntime';

/**
 * VISUALS (E08 part 3, issue #9): the registered `game.calibration-station`
 * altar (docs/blender/sistemas/GAME-01) replaces the issue-#6 placeholder
 * primitives. The mesh is driven through its named nodes — `GlowNode`
 * (per-instance cloned emissive material: channel progress + completion
 * pulse), `DialNeedle` (spins while channeling) and `Chimes` (ambient sway) —
 * and never collides (the fixed cylinder proxy below stays the only body).
 * Materials are cloned per instance so two stations glow independently.
 */

export interface CalibrationStationProps {
  /** Station id from level data (`st-n1-01` style). */
  id: string;
  /** Level the station belongs to — carried into `checkpoint:requested`. */
  levelId: string;
  position?: Vec3;
}

/**
 * Calibration Station (SPEC 05 §2, issue #6 part 4) — follows the entity
 * conventions WITHOUT embedding genre logic in the base `InteractiveNode`
 * (it registers itself as `interactive` and composes the pure calibration
 * system + harmony store directly).
 *
 * Interaction model (E07b phase 5, RF-007/RF-102 — central interaction
 * system):
 * - The station REGISTERS itself as an interaction candidate
 *   (`registerInteractable`) with its display strings from
 *   `INTERACTION_STRINGS` (interim i18n rule). The scene
 *   `InteractionSystem` owns selection (radius + front cone + hysteresis)
 *   AND the single `E` press edge; this entity does NOT poll input.
 * - When the edge is consumed with this station's prompt active, the bus
 *   emits `interaction:activated { nodeId }`; the subscription below
 *   starts the channel for its id (so two interactables can never both
 *   start on the same press).
 * - The press starts a COMMITTED 2 s channel (releasing E mid-channel does
 *   NOT cancel — the restore + save must not be lossy). During the channel
 *   the player controller is pinned to `interacting` (movement locked, the
 *   SAME external-pin mechanism the absorb channel uses for `channeling`;
 *   the controller already treats `interacting` as a full movement lock).
 * - On completion: `harmonyStore.restore()` (→100), then
 *   `calibration:completed` + `checkpoint:requested {stationId, levelId}`
 *   (part 5's save system will consume the latter; until then it is
 *   observable on the bus). Audio confirmation (low bell, mechanics bus)
 *   is wired in `core/audio/hooks.ts` via `calibration:completed`; visual
 *   confirmation is an emissive brass pulse driven here.
 * - Damage keeps ticking during the channel (the DamageVolumeCoordinator
 *   runs independently); the restore happens at the END, overriding it.
 * - Death mid-channel cancels without restore/save; the respawn flow owns
 *   the pin (same ownership rule as AbsorbSystem §7 case 5).
 * - Re-interaction at full Stability: STILL allowed as a cheap
 *   re-checkpoint (spec §2 "restaura a 100 y guarda checkpoint" — restore()
 *   is idempotent, `calibration:completed.restored` reports `false`, and the
 *   checkpoint is re-requested so part 5 always gets a fresh save point).
 *
 * Zero React state in the frame loop: the channel and the visual pulse live
 * in refs; the runtime registry carries observability.
 */
export function CalibrationStation({ id, levelId, position = [0, 0, 0] }: CalibrationStationProps) {
  const registerEntity = useGameStore((state) => state.registerEntity);
  const unregisterEntity = useGameStore((state) => state.unregisterEntity);

  const glowMaterialRef = useRef<MeshStandardMaterial | null>(null);
  const needleRef = useRef<Object3D | null>(null);
  const chimesRef = useRef<Object3D | null>(null);
  // Pulse reveal outline handle (SPEC 03 §3.4 effect ④, issue #121).
  const rootRef = useRef<Object3D | null>(null);

  const channelRef = useRef<CalibrationChannel | null>(null);
  const ownsPinRef = useRef(false);
  const pulseRef = useRef(0);

  const durationS = HARMONY_CONFIG.calibration.channelDurationS;

  // Grab the driveable nodes from the altar clone and clone ONLY the glow
  // material (the emissive is mutated per frame; brass/stone stay shared).
  const handleNodesReady = useCallback((nodes: NamedNodeMap) => {
    const glow = nodes['GlowNode'];
    glow?.traverse((child) => {
      const mesh = child as { isMesh?: boolean; material?: MeshStandardMaterial };
      if (mesh.isMesh && mesh.material) {
        glowMaterialRef.current = mesh.material.clone();
        mesh.material = glowMaterialRef.current;
      }
    });
    needleRef.current = nodes['DialNeedle'] ?? null;
    chimesRef.current = nodes['Chimes'] ?? null;
  }, []);

  useEffect(() => {
    registerEntity(id, 'interactive');
    gameEvents.emit('entity:spawned', { id, kind: 'interactive' });
    registerCalibrationStation({ id, levelId, channeling: false, progress: 0, completionCount: 0 });
    // Central interaction candidate (RF-007/RF-102): the scene
    // `InteractionSystem` selects this station and owns the E edge; display
    // strings come from core/config (interim i18n rule).
    registerInteractable({
      id,
      name: INTERACTION_STRINGS.calibration.name,
      action: INTERACTION_STRINGS.calibration.action,
      position,
      // Pulse reveal outline target (issue #121).
      outline: rootRef,
    });
    return () => {
      unregisterInteractable(id);
      unregisterCalibrationStation(id);
      unregisterEntity(id);
      gameEvents.emit('entity:removed', { id });
    };
  }, [id, levelId, position, registerEntity, unregisterEntity]);

  // Activation path: the central system owns the single E edge; when the
  // edge is consumed with THIS station's prompt active, the bus fires
  // `interaction:activated { nodeId }` and we start the committed channel.
  useEffect(() => {
    const offActivated = gameEvents.on('interaction:activated', ({ nodeId }) => {
      if (nodeId !== id) return;
      if (channelRef.current) return; // channel already running (committed)
      // Death owns the pin; never start a channel while it holds it.
      if (getPlayerControllerStatePin() === 'dead') return;
      channelRef.current = startCalibrationChannel(id);
      ownsPinRef.current = true;
      setPlayerControllerState('interacting');
      const station = getCalibrationStation(id);
      if (station) {
        station.channeling = true;
        station.progress = 0;
      }
      gameEvents.emit('calibration:started', { stationId: id });
    });
    return offActivated;
  }, [id]);

  // Unmount safety: never leave the controller pinned.
  useEffect(
    () => () => {
      if (ownsPinRef.current && getPlayerControllerStatePin() === 'interacting') {
        setPlayerControllerState(null);
      }
    },
    [],
  );

  useFrame((state, delta) => {
    // --- Visuals run EVERY frame (before the logic's early returns) -------
    // Uses the channel state as of the previous frame's end — a one-frame
    // lag that is invisible at interaction timescales.
    // The completion pulse is gameplay feedback (RF-137): it decays on the
    // GAME delta and freezes while paused. The ring spin stays ambient.
    const t = state.clock.elapsedTime;
    const gameDelta = getGameDelta();
    if (pulseRef.current > 0) pulseRef.current = Math.max(0, pulseRef.current - gameDelta * 0.8);
    const visualChannel = channelRef.current;
    const visualProgress = visualChannel ? visualChannel.elapsed / durationS : 0;
    if (glowMaterialRef.current) {
      glowMaterialRef.current.emissiveIntensity =
        0.25 + visualProgress * 1.4 + pulseRef.current * 2.5 + Math.sin(t * 2) * 0.08;
    }
    if (needleRef.current) {
      // The harmony-dial needle spins while channeling (placeholder for the
      // 2 s "Juan apoya el Diapasón" animation) and ticks ambiently.
      needleRef.current.rotation.y += delta * (visualChannel ? 4 + visualProgress * 6 : 0.4);
    }
    if (chimesRef.current) {
      // Hanging chimes sway gently; the sway quickens while channeling.
      const sway = visualChannel ? 0.18 : 0.05;
      chimesRef.current.rotation.x = Math.sin(t * (visualChannel ? 5 : 1.3)) * sway;
    }

    const station = getCalibrationStation(id);
    const channel = channelRef.current;

    if (!channel) {
      // --- Idle: activation comes via `interaction:activated` (bus) -------
      // (the central interaction system owns selection + the E edge; see
      // the subscription above).
      return;
    }

    // --- Channeling: the ONLY cancellation path is death ------------------
    // Channel progress advances on the GAME delta (RF-137): a pause holds
    // the channel instead of completing it.
    const result = advanceCalibrationChannel(
      channel,
      gameDelta,
      { dead: getPlayerControllerStatePin() === 'dead' },
      durationS,
    );

    if (result.step.kind === 'channeling') {
      channelRef.current = result.channel;
      if (station) station.progress = result.step.progress;
      return;
    }

    // Terminal step: release channel + pin first so state stays coherent.
    channelRef.current = null;
    if (station) {
      station.channeling = false;
      station.progress = 0;
    }
    if (ownsPinRef.current && getPlayerControllerStatePin() === 'interacting') {
      setPlayerControllerState(null);
    }
    ownsPinRef.current = false;

    if (result.step.kind === 'cancelled') {
      // Death mid-channel: no restore, no save (respawn flow owns Stability).
      return;
    }

    // --- Completed (SPEC 05 §2): restore to 100, request checkpoint ------
    const wasBelowMax = useHarmonyStore.getState().stability < HARMONY_CONFIG.maxStability;
    useHarmonyStore.getState().restore();
    if (station) station.completionCount += 1;
    pulseRef.current = 1;
    gameEvents.emit('calibration:completed', { stationId: id, restored: wasBelowMax });
    // `origin` feeds the in-memory respawn checkpoint (part 7): the respawn
    // teleports back here (+ configured offset). The persistent save ignores
    // it (SPEC 05 §3 — no free position in the save).
    gameEvents.emit('checkpoint:requested', {
      stationId: id,
      levelId,
      origin: { x: position[0], y: position[1], z: position[2] },
    });
  });

  return (
    <group ref={rootRef} position={position} name={`calibration-station-${id}`}>
      {/* Solid body (E07c part 5): fixed cylinder proxy over the pedestal so
          Juan and the camera cannot walk through the station (RF-131 spirit —
          station geometry is level furniture, not kit, so the proxy lives in
          the entity rather than the asset registry). r 0.75 splits the
          pedestal's 0.65/0.8 taper; the interaction radius (2.5 m) reaches
          well past it. */}
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.5, 0.75]} position={[0, 0.5, 0]} />
      </RigidBody>
      {/* Altar asset (registered `game.calibration-station`, GAME-01): the
          named nodes GlowNode/DialNeedle/Chimes carry the feedback above.
          excludeVision keeps the emissive bowl readable under the schematic
          swap (SPEC 05 §2, same mechanism as the band mechanisms).
          Static merge (issue #47 phase 3): the driveable named nodes keep
          their meshes (GlowNode's material is cloned per instance); the rest
          of the altar folds into per-material merged draws. */}
      <BlenderAsset
        asset="game.calibration-station"
        onNodesReady={handleNodesReady}
        userData={{ excludeVision: true }}
        mergeStaticExcept={['GlowNode', 'DialNeedle', 'Chimes']}
      />
    </group>
  );
}
