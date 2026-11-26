import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, useRapier } from '@react-three/rapier';
import { BlenderAsset, type NamedNodeMap } from '@/assets-pipeline';
import { DoubleSide, ConeGeometry, Quaternion, Vector3, type Mesh } from 'three';
import { Ray as RapierRay } from '@dimforge/rapier3d-compat';
import { TURRET_FSM_CONFIG, type TurretDef } from '@/core/config';
import {
  createFrozenTurretState,
  createTurretFsmState,
  isTurretBeamLive,
  isTurretLockEdge,
  resetTurretFsm,
  stepTurretFsm,
  type TurretFsmState,
} from '@/core/systems/turretFsm';
import { gameEvents } from '@/core/events';
import { useSaveStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { createOcclusionQuery } from './detectionOcclusion';
import { playerRuntime } from './playerRuntime';
import { frequencyNodeRegistry, setEmitterActive } from './frequencyNodeRuntime';
import {
  registerDamageVolume,
  setDamageVolumeInside,
  unregisterDamageVolume,
} from './damageVolumeRuntime';

/**
 * Searchlight Turret (ENM-03) — SPEC 07 §3, E13 part 1 (issue #14).
 *
 * A wall-mounted enemy whose BEAM IS THE DETECTION (SPEC 07 §3): per frame
 *
 * 1. the rotor advances: the PURE transition table (`core/systems/
 *    turretFsm.ts`) sweeps the joint-local yaw across the level-defined arc
 *    at 15°/s, ping-ponging at the arc ends — applied to the asset's
 *    `BaseYaw` node (pitch is fixed level data on `ArmPitch`);
 * 2. the beam raycasts from the `LensNode` world position along the lens
 *    forward: a shared-occlusion query (`detectionOcclusion.ts` — stops at
 *    static geometry and declared dynamic occluders, never at the player)
 *    finds the WALL STOP, and a segment-distance test decides whether the
 *    beam touches the player capsule. Touch = `sweep → lock` (rotor holds
 *    its yaw — the spec defines no tracking) + `turret-beam` drain 25/s
 *    (E05 damage registry) + a chain-alert broadcast to nearby Watchers on
 *    the lock EDGE (`watcher:shrieked` — the beam "alerta a Vigías
 *    cercanos", SPEC 07 §3);
 * 3. the beam VISUAL is a translucent amber cone mesh scaled along the
 *    raycast up to the wall stop (a fake volume, NOT a light — one shadowed
 *    light per view stays the level's discipline);
 * 4. the motor (`MotorHousing` node) registers as an ABSORBABLE media
 *    (~48 Hz) emitter in the frequency registry: committing an absorb on it
 *    freezes the turret AT ITS CURRENT ANGLE forever (RF-063) — the beam
 *    shuts off, the emitter goes inactive, and a save latch
 *    (`turret.frozen.<id>` in `saveStore.puzzlesSolved`) restores the
 *    freeze across death and sessions (RailHound PUZ-latch pattern).
 *
 * Dev bridge (DEV only): `__turrets[id]()` → FSM state + beam inputs.
 */

/** Asset nodes (ENM-03 prompt hierarchy, see registry comment). */
const BASE_YAW_NODE = 'BaseYaw';
const ARM_PITCH_NODE = 'ArmPitch';
const LENS_NODE = 'LensNode';
const MOTOR_NODE = 'MotorHousing';

const UP_Z = new Vector3(0, 0, 1);
// Scratch objects (module-level, mutated in place inside the tick only).
const _origin = new Vector3();
const _dir = new Vector3();
const _target = new Vector3();
const _to = new Vector3();
const _quat = new Quaternion();
/**
 * REUSED beam wall-stop ray (perf audit, E16 part 6): the turret casts once
 * per frame, so the per-cast `RapierRay` allocation was GC churn. A
 * module-level ray (like the scratch vectors above) is mutated in place.
 */
const _beamRay = new RapierRay({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });

/** Applies the FSM yaw/pitch to the asset's rotor nodes. */
function applyRotor(nodes: NamedNodeMap, fsm: TurretFsmState, def: TurretDef) {
  const baseYaw = nodes[BASE_YAW_NODE];
  const armPitch = nodes[ARM_PITCH_NODE];
  if (baseYaw) baseYaw.rotation.y = fsm.yaw;
  if (armPitch) armPitch.rotation.x = def.pitchDownRad;
}

/**
 * Cone geometry with its APEX at the origin opening +Z, unit height and
 * unit base radius (the entity scales z = length, x/y = length × spread —
 * a real cone volume along the raycast).
 */
function beamConeGeometry(): ConeGeometry {
  const geometry = new ConeGeometry(1, 1, 16, 1, true);
  geometry.translate(0, -0.5, 0); // apex at origin, opens -Y
  geometry.rotateX(-Math.PI / 2); // opens toward +Z
  return geometry;
}

export interface SearchlightTurretProps {
  /** Unique id (telemetry / dev bridges / save latch suffix). */
  id: string;
  /** Mount data (level data; see `TurretDef`). */
  def: TurretDef;
}

export function SearchlightTurret({ id, def }: SearchlightTurretProps) {
  const { world } = useRapier();

  const nodesRef = useRef<NamedNodeMap | null>(null);
  const beamRef = useRef<Mesh>(null);
  // RF-063 restore: the save latch mounts the turret already frozen.
  const initialFsm = useMemo(() => {
    const frozenFlag = `${TURRET_FSM_CONFIG.frozenFlagPrefix}${id}`;
    const restoredYaw = def.initialYawOffset ?? 0;
    return useSaveStore.getState().puzzlesSolved.includes(frozenFlag)
      ? createFrozenTurretState(restoredYaw)
      : createTurretFsmState(restoredYaw);
  }, [id, def.initialYawOffset]);
  const fsmRef = useRef<TurretFsmState>(initialFsm);
  const absorbedEdgeRef = useRef(false);
  /**
   * `pulse:released` latch (issue #115, SPEC 07 §5 "congela 8 s"): the tick
   * resolves the radius against THIS turret's XZ position and consumes the
   * edge (WatcherAutomaton pattern — one pulse, one stun edge).
   */
  const pulseRef = useRef<{ x: number; z: number; radius: number } | null>(null);
  // Beam reach (level-data override or the config default): a mount-time
  // constant — plain render values, never refs (react-hooks/refs).
  const beamRange = def.beamRangeM ?? TURRET_FSM_CONFIG.beamRangeM;
  const initialBeamLength = beamRange;
  const beamOnPlayerRef = useRef(false);
  /** Wall-stop distance of the last frame's raycast (beam visual length). */
  const beamLengthRef = useRef(initialBeamLength);
  /** Persistent emitter runtime entry (motor), registered on mount. */
  const motorEmitterId = def.motorEmitterId ?? `turret.motor.${id}`;
  const motorRuntimeRef = useRef({
    id: motorEmitterId,
    kind: 'emitter' as const,
    bands: ['media'] as const,
    acceptsZeroHz: false,
    hz: TURRET_FSM_CONFIG.motorFrequencyHz,
    effects: {},
    range: undefined,
    position: [def.position[0], def.position[1] + 0.5, def.position[2]] as [
      number,
      number,
      number,
    ],
    active: initialFsm.state !== 'frozen',
    busy: false,
    currentEffect: null,
  });
  const debugRef = useRef({
    fsm: initialFsm,
    beamOnPlayer: false,
    beamLength: initialBeamLength,
    beamOrigin: [def.position[0], def.position[1], def.position[2]] as [
      number,
      number,
      number,
    ],
    motorEmitterId,
  });

  // Beam VOLUME geometry (apex at origin, opens +Z; built once).
  const beamGeometry = useMemo(() => beamConeGeometry(), []);
  useEffect(() => () => beamGeometry.dispose(), [beamGeometry]);

  const handleNodes = (nodes: NamedNodeMap) => {
    nodesRef.current = nodes;
    // Restore pose as soon as the asset is bound (frozen latch / offset).
    applyRotor(nodes, fsmRef.current, def);
  };

  useEffect(
    () => () => {
      nodesRef.current = null;
    },
    [],
  );

  // --- Motor emitter registration (absorbable media ~48 Hz, SPEC 07 §3) ---
  // Registered directly in the frequency registry (same runtime contract as
  // FrequencyNode mounts) so targeting + AbsorbSystem treat the motor like
  // any emitter. Position tracks the MotorHousing node (the rotor moves it).
  useEffect(() => {
    frequencyNodeRegistry.set(motorEmitterId, motorRuntimeRef.current);
    return () => {
      frequencyNodeRegistry.delete(motorEmitterId);
    };
  }, [motorEmitterId]);

  // --- Absorb commit → FROZEN forever (RF-063) -----------------------------
  useEffect(
    () =>
      gameEvents.on('frequency:absorbed', ({ sourceId }) => {
        if (sourceId !== motorEmitterId) return;
        absorbedEdgeRef.current = true;
      }),
    [motorEmitterId],
  );

  // --- Damage registry (turret-beam 25/s, SPEC 05 §1.1) --------------------
  useEffect(() => {
    registerDamageVolume(id, 'turret-beam');
    return () => unregisterDamageVolume(id);
  }, [id]);

  // SPEC 07 §0: after the player respawn every enemy returns to patrol —
  // the turret drops any `lock` back to `sweep` (a motor-frozen turret
  // keeps its RF-063 freeze; see `resetTurretFsm`).
  useEffect(
    () =>
      gameEvents.on('player:died', () => {
        fsmRef.current = resetTurretFsm(fsmRef.current);
      }),
    [],
  );

  // Resonance pulse (SPEC 07 §5, issue #115): latch the bus event here; the
  // tick decides whether THIS turret was inside the radius.
  useEffect(
    () =>
      gameEvents.on('pulse:released', ({ origin, radius }) => {
        pulseRef.current = { x: origin.x, z: origin.z, radius };
      }),
    [],
  );

  // --- Occlusion queries -----------------------------------------------------
  // Player-aware blocking test (shared D-17 filter: static + declared
  // dynamic occluders; the player body never blocks).
  const isBlocked = useMemo(() => createOcclusionQuery(world), [world]);
  // Wall-stop raycast for the beam: same blocking semantics but the player
  // body must NOT stop the beam (it drains through instead).
  const castBeamStop = useMemo(() => {
    return (from: Vector3, direction: Vector3, maxDist: number): number => {
      _beamRay.origin.x = from.x;
      _beamRay.origin.y = from.y;
      _beamRay.origin.z = from.z;
      _beamRay.dir.x = direction.x;
      _beamRay.dir.y = direction.y;
      _beamRay.dir.z = direction.z;
      const hit = world.castRay(
        _beamRay,
        maxDist,
        true,
        undefined,
        undefined,
        undefined,
        undefined,
        (collider) => {
          const parent = collider.parent();
          if (parent === null) return true;
          // The player never stops the beam (drain path, not occlusion).
          return parent.handle !== playerRuntime.rigidBodyHandle;
        },
      );
      return hit === null ? maxDist : hit.timeOfImpact;
    };
  }, [world]);

  // --- Per-frame behavior -----------------------------------------------------
  const onTick = () => {
    const delta = getGameDelta();
    if (delta === 0) return;

    const nodes = nodesRef.current;
    const lens = nodes?.[LENS_NODE];
    const motor = nodes?.[MOTOR_NODE];

    // Beam origin/direction from the LIVE lens node pose (rotor applied).
    // Until the asset is bound the beam stays off (no fallback pose needed —
    // the mount happens within a frame or two of level start).
    const beamLive = isTurretBeamLive(fsmRef.current) && lens !== undefined;
    if (lens) {
      lens.getWorldPosition(_origin);
      lens.getWorldQuaternion(_quat);
      _dir.copy(UP_Z).applyQuaternion(_quat).normalize();
    }

    // Wall stop: the beam halts at the first geometry (SPEC 07 §3).
    const range = beamRange;
    const wallDist = beamLive ? castBeamStop(_origin, _dir, range) : range;
    beamLengthRef.current = wallDist;

    // Player touch: inside range, before the wall, near the beam segment.
    _target.copy(playerRuntime.position);
    _to.copy(_target).sub(_origin);
    const along = _to.dot(_dir);
    const perpSq = _to.lengthSq() - along * along;
    const hitRadius = TURRET_FSM_CONFIG.beamHitRadiusM + TURRET_FSM_CONFIG.capsuleRadiusM;
    beamOnPlayerRef.current =
      beamLive &&
      along > 0 &&
      along < Math.min(range, wallDist + TURRET_FSM_CONFIG.capsuleRadiusM) &&
      perpSq <= hitRadius * hitRadius &&
      !isBlocked(_origin, _target);

    // 1. FSM STEP (pure, unit-tested transition table).
    const previousFsm = fsmRef.current;
    const absorbedEdge = absorbedEdgeRef.current;
    absorbedEdgeRef.current = false;
    // Pulse-stun edge (issue #115): the latched `pulse:released` resolved
    // against the turret's mount position (it is fixed), consumed once.
    const pulse = pulseRef.current;
    pulseRef.current = null;
    const pulseStunEdge =
      pulse !== null &&
      Math.hypot(pulse.x - def.position[0], pulse.z - def.position[2]) <= pulse.radius;
    fsmRef.current = stepTurretFsm(
      previousFsm,
      { beamOnPlayer: beamOnPlayerRef.current, absorbedEdge, pulseStunEdge },
      delta,
      def.sweepHalfArcRad,
    );
    const fsm = fsmRef.current;

    // Debug mirror (RNF-012, issue #20 part 6): FSM state EDGES only.
    if (fsm.state !== previousFsm.state) {
      gameEvents.emit('enemy:fsm-changed', { id, kind: 'turret', state: fsm.state });
    }

    // FROZEN edge (RF-063): kill the beam, deactivate the emitter, latch the
    // save flag (permanent — "hasta nueva inyección"; injection restoring a
    // frozen turret is a later episode's mechanic, the freeze holds now).
    if (fsm.state === 'frozen' && previousFsm.state !== 'frozen') {
      setEmitterActive(motorEmitterId, false);
      useSaveStore.getState().markPuzzleFlag(`${TURRET_FSM_CONFIG.frozenFlagPrefix}${id}`);
      // Audio signature (SPEC 12 §5 "detención de torreta", E18 task 3):
      // strictly once — this branch is the freeze EDGE.
      gameEvents.emit('turret:frozen', { turretId: id });
      console.info(`[turret] ${id}: motor absorbed → frozen at yaw ${fsm.yaw.toFixed(3)}`);
    }

    // LOCK edge: the beam caught the player — alert nearby Watchers (SPEC 07
    // §3). Reuses the shriek channel (chain alert; no tool lock from here).
    if (isTurretLockEdge(previousFsm, fsm)) {
      gameEvents.emit('watcher:shrieked', {
        origin: { x: _origin.x, y: _origin.y, z: _origin.z },
      });
    }

    // Rotor: joint-local yaw → BaseYaw node (pitch is fixed on ArmPitch).
    if (nodes) applyRotor(nodes, fsm, def);

    // 2. Damage window (drain while the beam touches the capsule).
    setDamageVolumeInside(id, beamOnPlayerRef.current);

    // 3. Motor emitter runtime sync (targeting reads position/active).
    const motorRuntime = motorRuntimeRef.current;
    if (motor) {
      motor.getWorldPosition(_target);
      motorRuntime.position[0] = _target.x;
      motorRuntime.position[1] = _target.y;
      motorRuntime.position[2] = _target.z;
    }
    motorRuntime.active = fsm.state !== 'frozen';

    // 4. Beam visual: opaque mutations only (never React state, AGENTS rule 1).
    const beam = beamRef.current;
    if (beam) {
      beam.visible = beamLive;
      if (beamLive) {
        beam.position.copy(_origin);
        beam.quaternion.setFromUnitVectors(UP_Z, _dir);
        const length = beamLengthRef.current;
        beam.scale.set(length * 0.05, length * 0.05, length);
      }
    }

    // 5. Dev telemetry (mutated in place; read via `__turrets[id]()`).
    const debug = debugRef.current;
    debug.fsm = fsm;
    debug.beamOnPlayer = beamOnPlayerRef.current;
    debug.beamLength = beamLengthRef.current;
    debug.beamOrigin[0] = _origin.x;
    debug.beamOrigin[1] = _origin.y;
    debug.beamOrigin[2] = _origin.z;
  };

  if (import.meta.env.DEV) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {
      const bridge = globalThis as unknown as Record<string, unknown>;
      const registry = (bridge.__turrets ??= {}) as Record<string, unknown>;
      registry[id] = () => ({ ...debugRef.current, fsm: { ...debugRef.current.fsm } });
      return () => {
        delete registry[id];
      };
    }, [id]);
  }

  return (
    <RigidBody
      type="fixed"
      colliders={false}
      position={def.position}
      rotation={[0, def.yaw, 0]}
    >
      {/* Housing proxy (the E12 inert mount had NO collider; the live turret
          adds this small fixed box over the yaw drum). */}
      <CuboidCollider args={[0.35, 0.35, 0.35]} position={[0, 0.45, 0.3]} />
      {/* Visual only — no auto-collider (RF-131, mesh never collides). */}
      <BlenderAsset asset="enemy.searchlight-turret" onNodesReady={handleNodes} />
      {/* Beam VOLUME: translucent amber cone, apex at the lens, +Z — scaled
          per frame along the raycast (fake volumetric, no light). */}
      <mesh ref={beamRef} visible={false} geometry={beamGeometry}>
        <meshBasicMaterial
          color="#ffd98a"
          transparent
          opacity={0.22}
          side={DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {/* Frame hook (a fixed body has no onTick body loop of its own). */}
      <TurretTick onTick={onTick} />
    </RigidBody>
  );
}

/**
 * Frame driver: `BaseActor.onTick` needs a body reference; a wall turret is
 * a FIXED collider (no controller), so the tick runs from a minimal
 * `useFrame` component mounted INSIDE the turret (same RF-137 `getGameDelta`
 * gate as every other consumer).
 */
function TurretTick({ onTick }: { onTick: () => void }) {
  useFrame(() => onTick());
  return null;
}
