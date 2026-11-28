import { useEffect, useMemo, useRef } from 'react';
import {
  AnimationMixer,
  LoopOnce,
  LoopRepeat,
  Quaternion,
  Vector3,
  type AnimationAction,
} from 'three';
import type { RapierRigidBody } from '@react-three/rapier';
import { BlenderAsset, useBlenderModel, type NamedNodeMap } from '@/assets-pipeline';
import { RAILHOUND_FSM_CONFIG, type RailHoundDef } from '@/core/config';
import {
  createDivertedRailHoundFsmState,
  createRailHoundFsmState,
  mountsDiverted,
  RAILHOUND_DIVERT_PUZZLE_ID,
  resolveRailhoundClip,
  stepRailHoundFsm,
  type RailHoundClipDecision,
  type RailHoundFsmState,
} from '@/core/systems/railhoundFsm';
import { gameEvents } from '@/core/events';
import { useSaveStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { BaseActor } from './BaseActor';
import { playerRuntime } from './playerRuntime';
import {
  registerDamageVolume,
  setDamageVolumeInside,
  unregisterDamageVolume,
} from './damageVolumeRuntime';

/**
 * Rail Hound (ENM-02) — SPEC 07 §2, E11 part 8 (issue #12).
 *
 * A `kinematicPosition` body on `BaseActor` bound to a RAIL (SPEC 07 §2: "su
 * ruta es fija al riel"): per frame it
 *
 * 1. consumes the frame's mailbox (bus edges land in refs — injection events
 *    fire outside the tick) and steps the PURE transition table
 *    (`core/systems/railhoundFsm.ts`),
 * 2. moves along the ping-pong waypoint route at the FSM cruise speed (8 m/s
 *    fresh; 2 m/s after a stall; the diverted dead-track route once the
 *    switch flips), facing along the rail,
 * 3. evaluates the frontal detection LINE (30 m ahead along its facing, 1.5 m
 *    half-corridor — SPEC 07 §2 "línea frontal de 30 m sobre su riel"): an
 *    edge plays the `alert` one-shot (siren posture); the hound does NOT
 *    chase off-rail — it simply keeps rolling into whatever stands on the
 *    track,
 * 4. feeds the shared damage registry on CONTACT (within `contactRadiusM`):
 *    source `electric-discharge` (30 per contact, 1 s re-application
 *    cooldown — the E05 harmony path applies it, SPEC 05 §1.1),
 * 5. drives one AnimationMixer from the FSM clip mapping (frame-side
 *    mutation only — no React state in the frame loop, AGENTS.md rule 1).
 *
 * Injection consumption (the entity subscribes to the bus — RF-017 keeps
 * `effectForBand(def, null)` table-free, the brake consumer is HERE):
 * - `frequency:injected` on the brake receiver with band `null` (the 0 Hz
 *   special sample) ARMS the braking section for `brakeArmTimeoutS`
 *   (place-and-wait trap: the hound trips it on its next patrol pass);
 * - `frequency:injected` on the switch receiver with phase −1 (RF-013
 *   inverted media) DIVERTS to the dead track and latches PUZ-03-D (RF-087,
 *   store dedupes); phase 1 restores the main route (the latch stays).
 *
 * Persistence (RF-087): a mount whose save registry holds PUZ-03-D starts
 * DIVERTED on the dead-track route (restored, never replayed).
 *
 * Dev bridge (DEV only): `__hounds[id]()` → FSM state + detection inputs.
 */

/** Root node of the enemy.railhound clone (mixer binding anchor). */
const HOUND_ROOT_NODE = 'FUR_ENM_02_Railhound';

const UP = new Vector3(0, 1, 0);
const _quat = new Quaternion();

export interface RailHoundProps {
  /** Unique id (store registration + dev bridge key). */
  id: string;
  /** Rail mount data (level data; see `RailHoundDef`). */
  def: RailHoundDef;
}

export function RailHound({ id, def }: RailHoundProps) {
  const model = useBlenderModel('enemy.railhound');

  const nodesRef = useRef<NamedNodeMap | null>(null);
  const mixerRef = useRef<AnimationMixer | null>(null);
  const actionsRef = useRef<Partial<Record<RailHoundClipDecision['clip'], AnimationAction>>>({});
  const currentClipRef = useRef<RailHoundClipDecision['clip'] | null>(null);
  /** Seconds left on a one-shot maneuver clip (alert/divert) before the FSM mapping resumes. */
  const oneShotHoldRef = useRef(0);
  /** Alert latch: the frontal line edge fires once per continuous sighting. */
  const alertLatchRef = useRef(false);

  // Mount decision (one-shot per level mount, lazy initializer): RF-087
  // restore — the diversion latch solved means the hound was diverted in a
  // past run. Switch-less hounds (no dead track: N3's real threat #135, N4
  // interior) always mount fresh on the main route — the latch cannot apply
  // to them (there is no diversion to restore).
  const initialFsm = useMemo(() => {
    return mountsDiverted(
      def.divertedWaypoints !== undefined,
      useSaveStore.getState().puzzlesSolved,
    )
      ? createDivertedRailHoundFsmState()
      : createRailHoundFsmState();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot mount decision (def is fixed per mount)
  }, []);
  const initialYaw =
    def.initialYaw ?? yawToWaypoint(def.waypoints[0], def.waypoints[1] ?? def.waypoints[0]);

  const fsmRef = useRef<RailHoundFsmState>(initialFsm);
  /** Active route (main until the switch flips; restored by phase 1). */
  const routeIsDivertedRef = useRef(initialFsm.state === 'diverted');
  const routeIndexRef = useRef(0);
  const routeDirRef = useRef<1 | -1>(1);
  const yawRef = useRef(initialYaw);
  /** Seconds left on the armed braking section (0 = unarmed). */
  const brakeArmRef = useRef(0);
  /** Re-arm guard after a trip (no instant re-trip while stalled nearby). */
  const brakeCooldownRef = useRef(0);
  /** Mailbox edges written by the bus handlers, consumed inside the tick. */
  const divertEdgeRef = useRef(false);
  const restoreEdgeRef = useRef(false);

  const debugRef = useRef({
    fsm: initialFsm,
    armed: false,
    onSection: false,
    alerting: false,
    yaw: initialYaw,
    contact: false,
    diverted: initialFsm.state === 'diverted',
    x: def.waypoints[0][0],
    z: def.waypoints[0][1],
  });

  // --- Asset binding (watcher route) ---------------------------------------
  const handleNodes = (nodes: NamedNodeMap) => {
    nodesRef.current = nodes;
    if (mixerRef.current || !nodes[HOUND_ROOT_NODE]) return;
    mixerRef.current = new AnimationMixer(nodes[HOUND_ROOT_NODE]);
  };

  useEffect(
    () => () => {
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
      actionsRef.current = {};
      currentClipRef.current = null;
      nodesRef.current = null;
    },
    [],
  );

  // --- Injection consumption (see docstring) --------------------------------
  useEffect(
    () =>
      gameEvents.on('frequency:injected', (payload) => {
        if (payload.nodeId === def.brakeReceiverId && payload.band === null) {
          // 0 Hz special sample accepted by the brake section (RF-017): arm
          // the place-and-wait trap (the FSM consumes it on the next pass).
          brakeArmRef.current = RAILHOUND_FSM_CONFIG.brakeArmTimeoutS;
          console.info(`[railhound] ${id}: braking section armed (0 Hz accepted)`);
        }
        if (def.switchReceiverId !== undefined && payload.nodeId === def.switchReceiverId && payload.phase === -1) {
          divertEdgeRef.current = true;
        }
        if (def.switchReceiverId !== undefined && payload.nodeId === def.switchReceiverId && payload.phase === 1) {
          restoreEdgeRef.current = true;
        }
      }),
    [def.brakeReceiverId, def.switchReceiverId, id],
  );

  // Respawn: an UNSOLVED run clears the armed trap; a diverted hound keeps
  // its route (the save flag is the source of truth).
  useEffect(
    () =>
      gameEvents.on('player:died', () => {
        if (fsmRef.current.state !== 'diverted') {
          brakeArmRef.current = 0;
        }
      }),
    [],
  );

  // Contact damage: reuse the E05 registry so the single coordinator ticks
  // the harmony store once per frame with everyone else's sources.
  useEffect(() => {
    registerDamageVolume(id, 'electric-discharge');
    return () => unregisterDamageVolume(id);
  }, [id]);

  const ensureAction = (clip: RailHoundClipDecision['clip']): AnimationAction | null => {
    const mixer = mixerRef.current;
    if (!mixer) return null;
    let action = actionsRef.current[clip];
    if (!action) {
      const clipData = model.animations.find((a) => a.name === clip);
      if (!clipData) return null;
      action = mixer.clipAction(clipData);
      actionsRef.current[clip] = action;
    }
    return action;
  };

  /** Plays a one-shot maneuver clip immediately (alert/divert). */
  const playOneShot = (clip: RailHoundClipDecision['clip'], holdS: number): void => {
    const action = ensureAction(clip);
    if (!action) return;
    action.reset();
    action.setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.fadeIn(0.08).play();
    currentClipRef.current = null; // force the mapping to cross-fade after
    oneShotHoldRef.current = holdS;
  };

  const applyRouteFlip = (diverted: boolean): void => {
    routeIsDivertedRef.current = diverted;
    routeIndexRef.current = 0;
    routeDirRef.current = 1;
    playOneShot('divert', 1.0);
    console.info(
      `[railhound] ${id}: ${diverted ? 'switch inverted — diverted to the dead track' : 'switch normal — main route restored'}`,
    );
  };

  // --- Per-frame behavior ---------------------------------------------------
  const onTick = (body: RapierRigidBody) => {
    const delta = getGameDelta();
    if (delta === 0) return;

    const pos = body.translation();

    // 0. Mailbox: switch edges (the bus handlers wrote the flags).
    const divertEdge = divertEdgeRef.current && !routeIsDivertedRef.current;
    const restoreEdge = restoreEdgeRef.current && routeIsDivertedRef.current;
    divertEdgeRef.current = false;
    restoreEdgeRef.current = false;
    if (divertEdge && fsmRef.current.state !== 'diverted') {
      // PUZ-03-D solve (RF-087 latch, store dedupes) — the diversion is the
      // puzzle's victory condition (the main rail clears → galpón open).
      useSaveStore.getState().markPuzzleSolved(RAILHOUND_DIVERT_PUZZLE_ID);
    }
    if (divertEdge || restoreEdge) {
      applyRouteFlip(divertEdge);
    }

    // 1. Braking-section trap: arm timer + crossing check (main rail only).
    brakeArmRef.current = Math.max(0, brakeArmRef.current - delta);
    brakeCooldownRef.current = Math.max(0, brakeCooldownRef.current - delta);
    const onSection =
      brakeArmRef.current > 0 &&
      brakeCooldownRef.current <= 0 &&
      fsmRef.current.state === 'patrol' &&
      isOnBrakeSection(def, pos.x, pos.z);
    let brakeEdge = false;
    if (onSection) {
      brakeEdge = true;
      brakeArmRef.current = 0; // trap consumed
      brakeCooldownRef.current = RAILHOUND_FSM_CONFIG.stallDurationS;
    }

    // 2. FSM step (pure table; diverted is terminal — the route swap above
    //    carries the behavior).
    const previousState = fsmRef.current.state;
    if (fsmRef.current.state !== 'diverted') {
      fsmRef.current = stepRailHoundFsm(fsmRef.current, { brakeEdge, divertEdge: false }, delta);
    }
    const fsm = fsmRef.current;

    // Debug mirror (RNF-012, issue #20 part 6): FSM state EDGES only.
    if (fsm.state !== previousState) {
      gameEvents.emit('enemy:fsm-changed', { id, kind: 'railhound', state: fsm.state });
    }

    // 3. Movement: ping-pong the active route at the cruise speed.
    // Switch-less hounds (N4 interior, 0 Hz consolidation) always run the
    // main route — a diverted state without a dead track is unreachable.
    const waypoints =
      routeIsDivertedRef.current && def.divertedWaypoints ? def.divertedWaypoints : def.waypoints;
    tickRailMove(body, waypoints, routeIndexRef, routeDirRef, yawRef, fsm.cruiseSpeedMps, def.railY, delta);

    // 4. Frontal detection LINE: edge plays the alert one-shot once per
    //    continuous sighting (siren posture — no off-rail chase, SPEC 07 §2).
    const fwdX = Math.sin(yawRef.current);
    const fwdZ = Math.cos(yawRef.current);
    const dx = playerRuntime.position.x - pos.x;
    const dz = playerRuntime.position.z - pos.z;
    const dyAbs = Math.abs(playerRuntime.position.y - def.railY);
    const ahead = dx * fwdX + dz * fwdZ;
    const lateral = Math.abs(dx * fwdZ - dz * fwdX);
    const inLine =
      ahead > 0 &&
      ahead <= RAILHOUND_FSM_CONFIG.detectionAheadM &&
      lateral <= RAILHOUND_FSM_CONFIG.detectionLateralM &&
      dyAbs < 2.5;
    if (inLine && !alertLatchRef.current) {
      alertLatchRef.current = true;
      playOneShot('alert', 0.6);
    }
    if (!inLine) alertLatchRef.current = false;

    // 5. Contact discharge (30 / 1 s cooldown via the harmony source).
    const contact =
      Math.hypot(dx, dz) <= RAILHOUND_FSM_CONFIG.contactRadiusM && dyAbs < 2.5;
    setDamageVolumeInside(id, contact);

    // 6. Animation: maneuver one-shots hold, then the FSM mapping resumes.
    oneShotHoldRef.current = Math.max(0, oneShotHoldRef.current - delta);
    if (oneShotHoldRef.current <= 0) {
      const decision = resolveRailhoundClip(fsm);
      applyClip(mixerRef, actionsRef, currentClipRef, decision, delta, ensureAction);
    } else {
      mixerRef.current?.update(delta);
    }

    // Dev telemetry.
    const debug = debugRef.current;
    debug.fsm = fsm;
    debug.armed = brakeArmRef.current > 0;
    debug.onSection = onSection;
    debug.alerting = oneShotHoldRef.current > 0;
    debug.yaw = yawRef.current;
    debug.contact = contact;
    debug.diverted = routeIsDivertedRef.current;
    debug.x = +pos.x.toFixed(2);
    debug.z = +pos.z.toFixed(2);
  };

  if (import.meta.env.DEV) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {
      const bridge = globalThis as unknown as Record<string, unknown>;
      const registry = (bridge.__hounds ??= {}) as Record<string, unknown>;
      registry[id] = () => ({ ...debugRef.current, fsm: { ...debugRef.current.fsm } });
      return () => {
        delete registry[id];
      };
    }, [id]);
  }

  return (
    <BaseActor
      id={id}
      kind="actor"
      bodyType="kinematicPosition"
      position={[def.waypoints[0][0], def.railY, def.waypoints[0][1]]}
      onTick={onTick}
    >
      {/* Visual only — no collider: the hound never pushes Juan (RF-131). */}
      <BlenderAsset asset="enemy.railhound" onNodesReady={handleNodes} />
    </BaseActor>
  );
}

// ---------------------------------------------------------------------------
// Movement + clip application (entity-side, refs only)
// ---------------------------------------------------------------------------

type YawRef = { current: number };

function yawToWaypoint(a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  return Math.hypot(dx, dz) < 1e-4 ? 0 : Math.atan2(dx, dz);
}

/** True when the body sits inside the def's braking section band. */
function isOnBrakeSection(def: RailHoundDef, x: number, z: number): boolean {
  const along = def.brakeSection.axis === 'x' ? x : z;
  const lateral = def.brakeSection.axis === 'x' ? z : x;
  return (
    along >= def.brakeSection.from &&
    along <= def.brakeSection.to &&
    Math.abs(lateral - (def.brakeSection.axis === 'x' ? def.waypoints[0][1] : def.waypoints[0][0])) <=
      2.5
  );
}

/**
 * Ping-pong patrol: advance toward the current waypoint at `speedMps`,
 * bounce at the ends (the vaivén read comes from the smooth yaw flip),
 * facing along the rail.
 */
function tickRailMove(
  body: RapierRigidBody,
  waypoints: readonly [number, number][],
  indexRef: { current: number },
  dirRef: { current: 1 | -1 },
  yawRef: YawRef,
  speedMps: number,
  railY: number,
  delta: number,
): void {
  const [tx, tz] = waypoints[indexRef.current];
  const pos = body.translation();
  const dx = tx - pos.x;
  const dz = tz - pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= RAILHOUND_FSM_CONFIG.waypointReachRadiusM) {
    const next = indexRef.current + dirRef.current;
    if (next < 0 || next >= waypoints.length) {
      dirRef.current = dirRef.current === 1 ? -1 : 1; // vaivén bounce
    }
    indexRef.current = Math.max(0, Math.min(waypoints.length - 1, indexRef.current + dirRef.current));
    return;
  }
  if (speedMps > 0) {
    const step = Math.min(speedMps * delta, dist);
    const x = pos.x + (dx / dist) * step;
    const z = pos.z + (dz / dist) * step;
    body.setNextKinematicTranslation({ x, y: railY, z });
    faceTowards(body, Math.atan2(dx, dz), yawRef, delta, railY, pos);
  }
}

/** Smooth yaw at the configured turn rate; keeps the rail height. */
function faceTowards(
  body: RapierRigidBody,
  targetYaw: number,
  yawRef: YawRef,
  delta: number,
  railY: number,
  pos: { x: number; y: number; z: number },
): void {
  let diff = targetYaw - yawRef.current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const maxTurn = RAILHOUND_FSM_CONFIG.turnRateRadS * delta;
  yawRef.current += Math.max(-maxTurn, Math.min(maxTurn, diff));
  _quat.setFromAxisAngle(UP, yawRef.current);
  body.setNextKinematicRotation(_quat);
  if (Math.abs(pos.y - railY) > 1e-4) {
    body.setNextKinematicTranslation({ x: pos.x, y: railY, z: pos.z });
  }
}

/** Cross-fades to the mapped clip and applies its playback speed (refs only). */
function applyClip(
  mixerRef: { current: AnimationMixer | null },
  actionsRef: { current: Partial<Record<RailHoundClipDecision['clip'], AnimationAction>> },
  currentClipRef: { current: RailHoundClipDecision['clip'] | null },
  decision: RailHoundClipDecision,
  delta: number,
  ensure: (clip: RailHoundClipDecision['clip']) => AnimationAction | null,
): void {
  const mixer = mixerRef.current;
  if (!mixer) return;
  mixer.update(delta);
  const action = ensure(decision.clip);
  if (!action) return;
  if (decision.clip !== currentClipRef.current) {
    const prev = currentClipRef.current ? actionsRef.current[currentClipRef.current] : null;
    action.reset();
    action.setLoop(decision.mode === 'loop' ? LoopRepeat : LoopOnce, Infinity);
    if (decision.mode === 'once') action.clampWhenFinished = true;
    action.fadeIn(decision.crossfadeS).play();
    prev?.fadeOut(decision.crossfadeS);
    currentClipRef.current = decision.clip;
  }
  action.setEffectiveTimeScale(decision.speed);
}
