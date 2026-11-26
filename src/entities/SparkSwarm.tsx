import { useEffect, useMemo, useRef } from 'react';
import type { Object3D } from 'three';
import type { RapierRigidBody } from '@react-three/rapier';
import { BlenderAsset, type NamedNodeMap } from '@/assets-pipeline';
import { audioEngine } from '@/core/audio';
import type { ToneSpec } from '@/core/audio/tones';
import type { Vec3 } from '@/core/config';
import { SPARK_SWARM_CONFIG } from '@/core/config';
import { useToolStore } from '@/core/store';
import { gameEvents } from '@/core/events';
import {
  createSparkSwarmFsmState,
  resetSparkSwarmFsm,
  selectSwarmTarget,
  SPARK_SWARM_FSM_TARGET_PLAYER,
  stepSparkSwarmFsm,
  swarmSteeringSpeedMps,
  type SparkSwarmCandidate,
  type SparkSwarmFsmState,
} from '@/core/systems/sparkSwarm';
import { getFrequencyNodes } from './frequencyNodeRuntime';
import { getLightningRods, notifyRodDissipation } from './lightningRodRuntime';
import {
  registerDamageVolume,
  setDamageVolumeInside,
  unregisterDamageVolume,
} from './damageVolumeRuntime';
import { playerRuntime } from './playerRuntime';
import { getGameDelta } from '@/core/time';
import { BaseActor } from './BaseActor';

/**
 * Spark Swarm (ENM-04) — SPEC 07 §4, E15 part 3 (issue #16).
 *
 * A floating plasma anomaly that hunts HIGH-frequency sources. NOT a
 * hunter: it has no player detection at all — it reads frequency. Per
 * frame it:
 *
 * 1. gathers high-source candidates (active alta emitters > the player's
 *    filled alta slot — see the pure selector in
 *    `core/systems/sparkSwarm.ts`; the ROD is not a chased source) and
 *    steps the PURE FSM;
 * 2. steers toward the selected target with slow acceleration (spec:
 *    4.5 m/s top speed — dodgeable by running), drifting aimlessly in
 *    `wander` and recoiling in place during `discharge`;
 * 3. feeds the shared damage registry on CONTACT with the player
 *    (source `electric-discharge` — 30 per contact, 1 s re-application
 *    cooldown owned by the harmony store, same path as the E05 coils,
 *    SPEC 05 §1.1); contact with an emitter/rod damages nobody;
 * 4. dissolves (`die`) inside an armed rod's 2 m radius (RF-064) and
 *    tells the rod to flash;
 * 5. plays the HUNT CUE on the edge where the swarm starts targeting the
 *    player — the "your own tools betray you" moment must be legible
 *    (SPEC 07 §4 / RF-064 verification) — plus a zap on each discharge.
 *
 * RF-064 / RF-058: empty alta slots → the selector never returns a player
 * target, so the swarm ignores Kael entirely (discard the sample to shake
 * it off).
 *
 * Frame rules: refs only, no React state in the loop (AGENTS.md rule 1).
 * Dev bridge (DEV only): `__swarmStates[id]()` → FSM state + target + distance.
 */

const SWARM_ROOT_NODE = 'FUR_ENM_04_SparkSwarm';

/** Hunt cue: bright alta-flavored double tone — "your slots are hunted". */
const SWARM_HUNT_CUE: ToneSpec = {
  voices: [
    { type: 'sine', freqHz: 1320, gain: 0.5 },
    { type: 'triangle', freqHz: 1980, gain: 0.25 },
  ],
  durationS: 0.55,
  attackS: 0.01,
  releaseS: 0.3,
  gain: 0.6,
};

/** Discharge zap: noisy crack approximated by a detuned square pair. */
const SWARM_ZAP: ToneSpec = {
  voices: [
    { type: 'square', freqHz: 240, gain: 0.4 },
    { type: 'sawtooth', freqHz: 90, gain: 0.5 },
  ],
  durationS: 0.22,
  attackS: 0.005,
  releaseS: 0.12,
  filterHz: 900,
  gain: 0.7,
};

export interface SparkSwarmProps {
  /** Unique id (store registration + dev bridge key). */
  id: string;
  /** Spawn position, world space (hovers at `hoverHeightM` above it). */
  position: Vec3;
}

export function SparkSwarm({ id, position }: SparkSwarmProps) {

  const nodesRef = useRef<NamedNodeMap | null>(null);
  const rootRef = useRef<Object3D | null>(null);
  const fsmRef = useRef<SparkSwarmFsmState>(useMemo(() => createSparkSwarmFsmState(), []));
  /** Steering velocity (m/s) — slow acceleration toward the target. */
  const velRef = useRef({ x: 0, y: 0, z: 0 });
  /** Wander heading (rad) — slowly precesses while aimless. */
  const headingRef = useRef(0.8);
  /** Game-time clock (bob, agitation, rod flash stamps). */
  const gameTimeRef = useRef(0);
  /** Hunt-cue latch: fires on the edge of the player becoming the target. */
  const huntingPlayerRef = useRef(false);
  /** Discharge-zap latch: one zap per contact application. */
  const dischargingRef = useRef(false);
  /** Bob phase. */
  const phaseRef = useRef(0);
  /** Last body translation (dev bridge telemetry; updated each tick). */
  const bodyPosRef = useRef({ x: position[0], y: position[1] + SPARK_SWARM_CONFIG.hoverHeightM, z: position[2] });
  /**
   * `pulse:released` latch (issue #115): the tick resolves this pulse's
   * radius against THIS body's XZ position and consumes the edge
   * (WatcherAutomaton pattern — one pulse, one stun edge).
   */
  const pulseRef = useRef<{ x: number; z: number; radius: number } | null>(null);

  useEffect(
    () => () => {
      nodesRef.current = null;
      rootRef.current = null;
    },
    [],
  );

  // Contact damage: reuse the E05 registry so the single coordinator ticks
  // the harmony store once per frame with everyone else's sources.
  useEffect(() => {
    registerDamageVolume(id, 'electric-discharge');
    return () => unregisterDamageVolume(id);
  }, [id]);

  // Resonance pulse (SPEC 07 §5, issue #115): latch the bus event here; the
  // tick decides whether THIS swarm was inside the radius.
  useEffect(
    () =>
      gameEvents.on('pulse:released', ({ origin, radius }) => {
        pulseRef.current = { x: origin.x, z: origin.z, radius };
      }),
    [],
  );

  // SPEC 07 §0: after the player respawn every enemy returns to patrol —
  // the swarm drops any hunt back to `wander` (a rod-dissipated swarm
  // stays dead; see `resetSparkSwarmFsm`).
  useEffect(
    () =>
      gameEvents.on('player:died', () => {
        fsmRef.current = resetSparkSwarmFsm(fsmRef.current);
        velRef.current.x = 0;
        velRef.current.y = 0;
        velRef.current.z = 0;
        huntingPlayerRef.current = false;
        dischargingRef.current = false;
      }),
    [],
  );

  const onTick = (body: RapierRigidBody) => {
    const delta = getGameDelta();
    if (delta === 0) return;
    gameTimeRef.current += delta;
    const nowS = gameTimeRef.current;
    const pos = body.translation();
    bodyPosRef.current = pos;
    phaseRef.current += delta * SPARK_SWARM_CONFIG.bobRateRadS;

    // --- 1. Candidates + FSM step (pure tables). -------------------------
    const rods = getLightningRods();
    const candidates: SparkSwarmCandidate[] = [];
    // Lightning rods are NOT candidates: SPEC 07 §4 hunts only filled alta
    // slots and active coils. The rod neutralizes by CONTACT (the player
    // baits a hunting swarm across it) — checked below as rodDissipateEdge.
    for (const node of getFrequencyNodes()) {
      if (node.kind !== 'emitter' || !node.active || !node.bands.includes('alta')) continue;
      candidates.push({ kind: 'emitter', id: node.id, x: node.position[0], y: node.position[1], z: node.position[2] });
    }
    // RF-064: the player only exists for the swarm while a slot holds a
    // FILLED alta sample (read straight from the store snapshot — frame
    // code, no subscription needed).
    const playerHasHighSlot = useToolStore
      .getState()
      .slots.some((slot) => slot.kind === 'filled' && slot.sample.band === 'alta');
    if (playerHasHighSlot) {
      candidates.push({
        kind: 'player',
        id: SPARK_SWARM_FSM_TARGET_PLAYER,
        x: playerRuntime.position.x,
        y: playerRuntime.position.y,
        z: playerRuntime.position.z,
      });
    }

    const target = selectSwarmTarget(pos, candidates, playerHasHighSlot);

    // Rod dissipation edge: any ARMED rod within its radius, regardless of
    // the selected target (SPEC 07 §4: contact with the rod discharges and
    // dissolves the swarm — the rod is a trap on its path, never a chased
    // source). Distance is HORIZONTAL (XZ) to the rod base: the swarm
    // hovers ~1.2 m while the catch ring sits at 4 m — a 3D radius measured
    // from the ring would be unreachable at hover height.
    let rodDissipateEdge = false;
    let dissipateRodId: string | null = null;
    for (const rod of rods) {
      if (!rod.armed) continue;
      const dxz2 = (rod.position[0] - pos.x) ** 2 + (rod.position[2] - pos.z) ** 2;
      if (dxz2 <= SPARK_SWARM_CONFIG.rodDissipateRadiusM ** 2) {
        rodDissipateEdge = true;
        dissipateRodId = rod.id;
        break;
      }
    }

    // Contact edge: tracked target inside the contact radius (player only
    // damages; emitter/rod contact still discharges the FSM state).
    let contactEdge = false;
    if (target) {
      const d2 =
        (target.x - pos.x) ** 2 + (target.y - pos.y) ** 2 + (target.z - pos.z) ** 2;
      contactEdge = d2 <= SPARK_SWARM_CONFIG.contactRadiusM ** 2;
    }

    // Pulse-stun edge: the latched `pulse:released` resolved against THIS
    // body's XZ position (SPEC 07 §5 "sí (5 s)" — issue #115), consumed
    // exactly once like the Watcher's stun edge.
    const pulse = pulseRef.current;
    pulseRef.current = null;
    const pulseStunEdge =
      pulse !== null && Math.hypot(pulse.x - pos.x, pulse.z - pos.z) <= pulse.radius;

    const prev = fsmRef.current;
    const fsm = (fsmRef.current = stepSparkSwarmFsm(
      prev,
      { target, contactEdge, rodDissipateEdge, pulseStunEdge },
      delta,
    ));

    // Debug mirror (RNF-012, issue #20 part 6): FSM state EDGES only.
    if (fsm.state !== prev.state) {
      gameEvents.emit('enemy:fsm-changed', { id, kind: 'sparkswarm', state: fsm.state });
    }

    // --- Edges: rod flash, audio cues, damage registry. ------------------
    if (fsm.state === 'die' && prev.state !== 'die') {
      if (dissipateRodId) notifyRodDissipation(dissipateRodId, nowS);
      setDamageVolumeInside(id, false);
      audioEngine.playTone(SWARM_ZAP, 'mechanics');
    }
    if (fsm.state === 'die') {
      // Dissipated: sink out of sight and stop everything (refs only).
      const root = rootRef.current;
      if (root) {
        root.visible = false;
        root.scale.setScalar(0.01);
      }
      velRef.current.x = 0;
      velRef.current.y = -0.6;
      velRef.current.z = 0;
      body.setNextKinematicTranslation({ x: pos.x, y: pos.y - 0.6 * delta, z: pos.z });
      return;
    }

    // Hunt cue: only while actively hunting (seek/discharge) — the pulse
    // stun must not blare the cue (issue #115).
    const huntingPlayer =
      (fsm.state === 'seek' || fsm.state === 'discharge') && target?.kind === 'player';
    if (huntingPlayer && !huntingPlayerRef.current) {
      audioEngine.playTone(SWARM_HUNT_CUE, 'mechanics');
    }
    huntingPlayerRef.current = huntingPlayer;

    if (fsm.state === 'discharge' && !dischargingRef.current) {
      audioEngine.playTone(SWARM_ZAP, 'mechanics');
    }
    dischargingRef.current = fsm.state === 'discharge';

    // No contact damage while stunned: "no seeking, no discharge" (issue
    // #115) — the swarm may drift into the player but stays harmless.
    setDamageVolumeInside(
      id,
      fsm.state !== 'stunned' && contactEdge && target?.kind === 'player',
    );

    // --- 2. Steering: accelerate toward the target / drift wandering. ----
    const speed = swarmSteeringSpeedMps(fsm.state);
    let desiredX = 0;
    let desiredY = 0;
    let desiredZ = 0;
    if (fsm.state === 'seek' && target) {
      const dx = target.x - pos.x;
      const dy = target.y - pos.y;
      const dz = target.z - pos.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      desiredX = (dx / len) * speed;
      desiredY = (dy / len) * speed;
      desiredZ = (dz / len) * speed;
    } else if (fsm.state === 'wander') {
      // Aimless drift: heading precesses slowly, altitude hugs the hover.
      headingRef.current += delta * 0.35;
      desiredX = Math.sin(headingRef.current) * speed;
      desiredZ = Math.cos(headingRef.current) * speed;
    }
    // `discharge` (recoil) and any other state hold position: desired 0.
    // Slow acceleration (spec: "aceleración lenta — esquivable corriendo").
    const accel = SPARK_SWARM_CONFIG.accelerationMps2 * delta;
    const hoverY = position[1] + SPARK_SWARM_CONFIG.hoverHeightM;
    const bobY = Math.sin(phaseRef.current) * SPARK_SWARM_CONFIG.bobAmplitudeM;
    velRef.current.x = approach(velRef.current.x, desiredX, accel);
    velRef.current.y = approach(velRef.current.y, desiredY + (hoverY + bobY - pos.y) * 2, accel);
    velRef.current.z = approach(velRef.current.z, desiredZ, accel);
    body.setNextKinematicTranslation({
      x: pos.x + velRef.current.x * delta,
      y: pos.y + velRef.current.y * delta,
      z: pos.z + velRef.current.z * delta,
    });

    // --- 3. Visuals: gyroscopic rings + agitation (refs only). ----------
    const nodes = nodesRef.current;
    if (nodes) {
      const r1 = nodes.Ring_01;
      const r2 = nodes.Ring_02;
      const r3 = nodes.Ring_03;
      if (r1) r1.rotation.x += delta * 2.2;
      if (r2) r2.rotation.y += delta * 1.7;
      if (r3) r3.rotation.z += delta * 2.6;
    }
    const root = rootRef.current;
    if (root) {
      // Agitation: swell + jitter rise when the swarm has locked a source.
      const agitation = fsm.state === 'seek' ? 1 : fsm.state === 'discharge' ? 1.6 : 0.35;
      const jitter = agitation * 0.06 * Math.sin(nowS * 31);
      root.scale.setScalar(1 + 0.1 * agitation * Math.sin(nowS * 9) + jitter);
    }
  };

  if (import.meta.env.DEV) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {
      const bridge = globalThis as unknown as Record<string, unknown>;
      const registry = (bridge.__swarmStates ??= {}) as Record<string, unknown>;
      registry[id] = () => {
        const fsm = fsmRef.current;
        const pos = playerRuntime.position;
        return {
          state: fsm.state,
          stateTimeS: +fsm.stateTimeS.toFixed(2),
          recoilRemainingS: +fsm.recoilRemainingS.toFixed(2),
          huntingPlayer: huntingPlayerRef.current,
          swarm: { ...bodyPosRef.current },
          player: { ...pos },
        };
      };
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
      position={[position[0], position[1] + SPARK_SWARM_CONFIG.hoverHeightM, position[2]]}
      onTick={onTick}
    >
      {/* Visual only — no collider: the swarm never pushes Kael (RF-131);
          contact is the damage registry, not physics. */}
      <BlenderAsset
        asset="enemy.spark-swarm"
        onNodesReady={(nodes) => {
          nodesRef.current = nodes;
          rootRef.current = (nodes[SWARM_ROOT_NODE] as Object3D) ?? null;
        }}
      />
    </BaseActor>
  );
}

/** Move `current` toward `target` by at most `maxDelta` (scalar). */
function approach(current: number, target: number, maxDelta: number): number {
  const diff = target - current;
  if (Math.abs(diff) <= maxDelta) return target;
  return current + Math.sign(diff) * maxDelta;
}
