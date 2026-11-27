import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, useRapier } from '@react-three/rapier';
import { ConeGeometry, DoubleSide, Vector3, type Mesh, type MeshBasicMaterial } from 'three';
import { Ray as RapierRay } from '@dimforge/rapier3d-compat';
import { BlenderAsset } from '@/assets-pipeline';
import { BOSS_CONFIG, TURRET_FSM_CONFIG, type Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { getGameDelta } from '@/core/time';
import { useBossStore } from '@/core/store';
import { WatcherAutomaton } from './WatcherAutomaton';
import { FrequencyNode } from './FrequencyNode';
import { SparkSwarm } from './SparkSwarm';
import { addDetectionSuppression, removeDetectionSuppression } from './detectionSuppression';
import { createOcclusionQuery } from './detectionOcclusion';
import { playerRuntime } from './playerRuntime';
import {
  registerDamageVolume,
  setDamageVolumeInside,
  unregisterDamageVolume,
} from './damageVolumeRuntime';
import { bossRingDeckHeight, bossRingMotion, resetBossRingTilt } from './bossRingMotion';

/**
 * BOSS Phase-2 "La Guardia de Cristal" beat composition (RF-071, SPEC 08
 * §3 — E16 part 4, issue #17). Mounted ONCE by the level; renders only while
 * `bossStore.phase === 'phase-2'` (reactive select — flips on phase change,
 * never per frame). All tunables live in `BOSS_CONFIG.phase2`.
 *
 * - TILT CONDUCTOR: each `ring-tilt` `boss:attack-fired` heartbeat plays ONE
 *   full sinusoidal tilt cycle (0 → ±12° → 0, 8 s period, axis cycled per
 *   firing) by writing the shared `bossRingMotion` singleton; every
 *   `RingWalkway` composes it into its kinematic rotation (walkable
 *   geometry changes; riders are carried — mid-ring tilt is safe) and the
 *   tilted decks STOP the core lasers (real occlusion cover).
 * - CORE LASERS ×2: opposed rotating beams from the arena center (1.2 m,
 *   10°/s, `boss-laser` 25/s). REAL raycasts in the ENM-03 turret pattern:
 *   geometry stops the beam (`castBeamStop`), and the player only takes the
 *   drain while exposed along the segment before the wall stop. Each
 *   `laser-sweep` firing REVERSES the sweep direction (readable pattern).
 * - WATCHERS ×3: the standard `WatcherAutomaton` (full D-17 detection /
 *   FSM / cone damage, inherited rules) mounted on the middle ring C with
 *   the orbit extension — their route frame rotates with the ring spin
 *   (positions track the rotating rings) and their ground height follows
 *   the tilted deck plane.
 * - SECONDARY REGULATORS ×2 + SIDE COILS ×2 (§3): the coils are ALTA-band
 *   emitters (`housing: 'coil'`) on ring C; absorbing their sample and
 *   injecting it into a regulator destroys it →
 *   `bossStore.registerRegulatorDestroyed` → the existing quota machinery →
 *   the phase-3 transition.
 * - SPARK SWARMS ×2 (issue #130 — SPEC 07 §4/§5 "0 (+2 en F2)", GDD §7.4):
 *   the standard `SparkSwarm` (pure high-frequency hunt, no player
 *   detection) mounted from `BOSS_CONFIG.phase2.swarms` for the whole beat.
 *   They spawn with the phase (this conductor renders only during phase-2)
 *   and despawn on the phase change / defeat (unmount). With the side coils
 *   active as ALTA emitters they drift hunting the COILS until the player
 *   fills an alta slot — carrying the regulator sample is what draws them
 *   (the "your own tools betray you" rule, SPEC 07 §4).
 *
 * graybox decision (documented): regulators and coils are STATIC mounts at
 * their ring radii — frequency targeting reads static `FrequencyNode`
 * snapshots, so mounting them into the rotating ring bodies would desync
 * the reticle (same decision as Phase 1, see `MolochPhase1`). The Watchers
 * use live per-frame detection, so THEY ride the rings instead.
 *
 * Retries (RF-074): `bossStore.resetForAttempt` re-enters phase-2
 * (previous === next); the conductor bumps a remount key so regulators
 * re-latch and lasers/watchers re-arm.
 */

const PHASE2 = BOSS_CONFIG.phase2;
const RINGS = BOSS_CONFIG.rings;

/** Polar helper (deg → [x, z]; angle measured from +X toward +Z). */
function polar(radiusM: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [Math.cos(rad) * radiusM, Math.sin(rad) * radiusM];
}

// ---------------------------------------------------------------------------
// Tilt conductor — writes the shared ring-motion singleton per frame
// ---------------------------------------------------------------------------

export function TiltConductor() {
  const activeRef = useRef(false);
  const timeRef = useRef(0);
  const axisIndexRef = useRef(0);

  // Each `ring-tilt` heartbeat (16 s period, 4 s initial delay — boss.config
  // duration balance: one full 8 s tilt cycle per firing + 8 s level rest)
  // plays one full tilt cycle on the next configured axis.
  useEffect(() => {
    return gameEvents.on('boss:attack-fired', ({ timerId, phase }) => {
      if (timerId !== 'ring-tilt' || phase !== 'phase-2') return;
      activeRef.current = true;
      timeRef.current = 0;
      axisIndexRef.current += 1;
    });
  }, []);

  // Phase exit / unmount: decks return to level (rings snap level between
  // cycles by construction — the sine starts and ends at 0).
  useEffect(() => resetBossRingTilt, []);

  useFrame(() => {
    const delta = getGameDelta();
    if (delta <= 0) return;
    if (!activeRef.current) return;
    timeRef.current += delta;
    const { maxAngleRad, periodS, axisAzimuthsDeg } = PHASE2.tilt;
    if (timeRef.current >= periodS) {
      // Cycle over: level decks until the next heartbeat.
      activeRef.current = false;
      resetBossRingTilt();
      return;
    }
    const t = timeRef.current;
    bossRingMotion.tiltAngleRad = maxAngleRad * Math.sin((2 * Math.PI * t) / periodS);
    const axisDeg = axisAzimuthsDeg[axisIndexRef.current % axisAzimuthsDeg.length];
    bossRingMotion.tiltAxisAzimuthRad = (axisDeg * Math.PI) / 180;
  });

  return null;
}

// ---------------------------------------------------------------------------
// Core lasers — opposed rotating beams with REAL occlusion
// ---------------------------------------------------------------------------

/** +Z unit axis for the beam quaternion (module constants, no allocation). */
const BEAM_AXIS = new Vector3(0, 0, 1);
const _origin = new Vector3();
const _dir = new Vector3();
const _to = new Vector3();
/**
 * REUSED wall-stop ray (perf audit, E16 part 6): both beams cast once per
 * frame, so allocating a `RapierRay` per cast was 120 GC-churn objects/s at
 * 60 FPS. A module-level ray (like the `_origin`/`_dir` scratch vectors —
 * not hook-created, so the react-hooks compiler rules don't apply) is
 * mutated in place per frame instead.
 */
const _ray = new RapierRay({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });

/** Beam cone geometry (apex at origin, opens +Z; built once per laser). */
function beamConeGeometry(): ConeGeometry {
  const geometry = new ConeGeometry(1, 1, 12, 1, true);
  geometry.translate(0, -0.5, 0);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/** One beam of a core laser (damage registry slot + visual mesh). */
function CoreLaserBeam({
  id,
  origin,
  getAngle,
}: {
  id: string;
  origin: Vec3;
  getAngle: () => number;
}) {
  const { world } = useRapier();
  const beamRef = useRef<Mesh>(null);
  const geometry = useMemo(() => beamConeGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useEffect(() => {
    registerDamageVolume(id, 'boss-laser');
    return () => unregisterDamageVolume(id);
  }, [id]);

  // Player-aware blocking test (shared occlusion filter) for the final
  // capsule check; geometry stopping is handled by the wall-stop cast below.
  const isBlocked = useMemo(() => createOcclusionQuery(world), [world]);

  useFrame(() => {
    const delta = getGameDelta();
    if (delta === 0) return;
    const { maxRangeM, hitRadiusM } = PHASE2.lasers;

    const angle = getAngle();
    _origin.set(origin[0], origin[1], origin[2]);
    _dir.set(Math.cos(angle), 0, Math.sin(angle));

    // Wall stop (real occlusion): the beam halts at the first geometry —
    // tilted ring decks included (kinematic bodies are not the player, so
    // they stop the beam). This is the RF-071 blockable-cover contract.
    // The module-level ray is reused (mutated in place — no per-frame alloc).
    _ray.origin.x = _origin.x;
    _ray.origin.y = _origin.y;
    _ray.origin.z = _origin.z;
    _ray.dir.x = _dir.x;
    _ray.dir.y = _dir.y;
    _ray.dir.z = _dir.z;
    const hit = world.castRay(_ray, maxRangeM, true);
    const wallDist = hit === null ? maxRangeM : hit.timeOfImpact;

    // Player touch: along the segment, before the wall stop, inside the
    // beam radius, and not behind occluding geometry.
    _to.set(playerRuntime.position.x, playerRuntime.position.y, playerRuntime.position.z);
    _to.sub(_origin);
    const along = _to.dot(_dir);
    const perpSq = _to.lengthSq() - along * along;
    const hitRadius = hitRadiusM + TURRET_FSM_CONFIG.capsuleRadiusM;
    const touching =
      along > 0 &&
      along < Math.min(maxRangeM, wallDist + TURRET_FSM_CONFIG.capsuleRadiusM) &&
      perpSq <= hitRadius * hitRadius &&
      !isBlocked(_origin, playerRuntime.position);
    setDamageVolumeInside(id, touching);

    // Beam visual (opaque mesh mutations only — AGENTS.md rule 1).
    const beam = beamRef.current;
    if (beam) {
      beam.position.copy(_origin);
      beam.quaternion.setFromUnitVectors(BEAM_AXIS, _dir);
      beam.scale.set(wallDist * 0.04, wallDist * 0.04, wallDist);
    }
  });

  return (
    <mesh ref={beamRef} visible geometry={geometry}>
      <meshBasicMaterial color="#ff6a4a" transparent opacity={0.3} side={DoubleSide} depthWrite={false} />
    </mesh>
  );
}

/** Two opposed beams sweeping about the arena center at 10°/s. */
function CoreLaser() {
  const yawRef = useRef((PHASE2.lasers.startAnglesDeg[0] * Math.PI) / 180);
  const directionRef = useRef(1);

  // `laser-sweep` heartbeat: reverse the sweep direction (readable pattern
  // change on the 8 s cadence).
  useEffect(() => {
    return gameEvents.on('boss:attack-fired', ({ timerId }) => {
      if (timerId === 'laser-sweep') directionRef.current *= -1;
    });
  }, []);

  useFrame(() => {
    const delta = getGameDelta();
    if (delta === 0) return;
    yawRef.current += directionRef.current * PHASE2.lasers.sweepRadPerS * delta;
  });

  const origin: Vec3 = [0, PHASE2.lasers.heightM, 0];
  return (
    <>
      {PHASE2.lasers.startAnglesDeg.map((deg, i) => (
        <CoreLaserBeam
          key={deg}
          id={`boss.laser-${i}`}
          origin={origin}
          getAngle={() => yawRef.current + (i * Math.PI) / PHASE2.lasers.startAnglesDeg.length}
        />
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Watchers — 3 standard Vigías riding the middle ring
// ---------------------------------------------------------------------------

/** Local patrol leg along the ring tangent (half-length from the mount). */
function watcherRoute(angleDeg: number) {
  const { radiusM, deckTopYM, patrolLegHalfM, patrolSpeedMps } = PHASE2.watchers;
  const rad = (angleDeg * Math.PI) / 180;
  const px = Math.cos(rad) * radiusM;
  const pz = Math.sin(rad) * radiusM;
  const tx = -Math.sin(rad) * patrolLegHalfM;
  const tz = Math.cos(rad) * patrolLegHalfM;
  // Face the arena center at mount (yaw = atan2 of the inward direction).
  const initialYaw = Math.atan2(-px, -pz);
  return {
    id: `boss.watcher-${angleDeg}`,
    waypoints: [
      [px - tx, pz - tz] as [number, number],
      [px + tx, pz + tz] as [number, number],
    ],
    groundY: deckTopYM,
    initialYaw,
    patrolSpeedMps,
  };
}

function BossRingWatcher({ angleDeg }: { angleDeg: number }) {
  const ring = RINGS.find((entry) => entry.id === PHASE2.watchers.ringId);
  if (!ring) throw new Error(`Unknown boss ring: ${PHASE2.watchers.ringId}`);
  return (
    <WatcherAutomaton
      id={`boss.watcher-${angleDeg}`}
      route={watcherRoute(angleDeg)}
      orbit={{ centerX: 0, centerZ: 0, angularSpeedRadPerS: ring.speedRadPerS }}
      // Ride the tilt: the mount height follows the tilted deck plane.
      groundYAt={bossRingDeckHeight}
    />
  );
}

// ---------------------------------------------------------------------------
// Secondary regulators (alta receivers) + side coils (alta emitters)
// ---------------------------------------------------------------------------

/** Secondary regulator: destroyed by injecting the ALTA sample. */
function BossRegulator({ id, angleDeg }: { id: string; angleDeg: number }) {
  // Event-driven visual flag (collapse when destroyed / phase re-entry).
  const [destroyed, setDestroyed] = useState(false);

  useEffect(() => {
    return gameEvents.on('frequency:injected', ({ nodeId, accepted }) => {
      if (nodeId !== id || !accepted) return;
      setDestroyed(true);
      // The store owns the quota, the transition and the bus event.
      useBossStore.getState().registerRegulatorDestroyed(id);
    });
  }, [id]);

  const [rx, rz] = polar(PHASE2.regulators.radiusM, angleDeg);
  return (
    <group
      position={[rx, PHASE2.regulators.baseYM, rz]}
      rotation-y={-((angleDeg * Math.PI) / 180)}
      visible={!destroyed}
    >
      <BlenderAsset asset="prop.n8.ring-regulator" />
      {/* Fixed stator proxy over the regulator body (issue #84, Phase-1
          convention): static brake stator standing on a boss walkway inside
          the player band; box from the real .glb bbox. */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.6, 1.5, 0.55]} position={[0.08, 1.2, 0]} />
      </RigidBody>
      {/* Receiver node floating at the dial (injection point). */}
      <FrequencyNode id={id} kind="receiver" bands={['alta']} position={[0.55, 2.4, 0]} />
    </group>
  );
}

/** Side coil: absorbable ALTA-band emitter (the sample for the regulators). */
function SideCoil({ id, angleDeg }: { id: string; angleDeg: number }) {
  const [rx, rz] = polar(PHASE2.coils.radiusM, angleDeg);
  return (
    <FrequencyNode
      id={id}
      kind="emitter"
      hz={PHASE2.coils.hz}
      bands={['alta']}
      housing="coil"
      position={[rx, PHASE2.coils.baseYM, rz]}
    />
  );
}

// ---------------------------------------------------------------------------
// Dome reflectors (issue #129 — SPEC 08 §3 / GDD §8): ALTA receivers whose
// injections blind the watchers
// ---------------------------------------------------------------------------

/**
 * One reused `prop.n5.searchlight` reflector on a dome column (outer
 * walkway band). Injecting the ALTA sample (absorbable from the side
 * coils) into its receiver re-arms its flare in `bossStore` — while
 * `requiredLit` flare at once, ALL THREE watchers are blinded (the F2
 * neutralization route that replaces the unreachable simultaneous-stun
 * hold). All frame work is mesh/material mutation (AGENTS.md rule 1): the
 * flare fraction is read non-reactively from the store each frame.
 */
function DomeReflector({ id, angleDeg, index }: { id: string; angleDeg: number; index: number }) {
  const flareRef = useRef<Mesh>(null);
  const flareMaterialRef = useRef<MeshBasicMaterial>(null);
  const [rx, rz] = polar(PHASE2.reflectors.radiusM, angleDeg);

  useEffect(() => {
    return gameEvents.on('frequency:injected', ({ nodeId, accepted }) => {
      if (nodeId !== id || !accepted) return;
      // The store owns flare timers, the blind edge and the F2 hold.
      useBossStore.getState().noteReflectorInjected(id);
    });
  }, [id]);

  useFrame(() => {
    const flareS = useBossStore.getState().reflectorFlaresS[index] ?? 0;
    const flare = flareRef.current;
    if (!flare) return;
    const fraction = Math.min(1, flareS / PHASE2.reflectors.flareDurationS);
    flare.visible = flareS > 0;
    const material = flareMaterialRef.current;
    if (material) material.opacity = 0.15 + 0.45 * fraction;
    flare.scale.setScalar(1 + 0.4 * (1 - fraction));
  });

  return (
    <group position={[rx, PHASE2.reflectors.baseYM, rz]} rotation-y={-((angleDeg * Math.PI) / 180)}>
      {/* Reused N5 searchlight prop aimed at the dome (SPEC 08 §3). */}
      <BlenderAsset asset="prop.n5.searchlight" />
      {/* Fixed pedestal proxy so the player can stand and target the dial
          (box from a conservative stand footprint). */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.55, 0.55, 0.55]} position={[0, 0.55, 0]} />
      </RigidBody>
      {/* Receiver node at the dial (injection point, ALTA band — same
          sample family as the side coils). */}
      <FrequencyNode id={id} kind="receiver" bands={['alta']} position={[0.3, 1.6, 0]} />
      {/* Flare volume: a translucent upward cone whose opacity/scale track
          the remaining flare fraction (visual only, no light cost). */}
      <mesh ref={flareRef} visible={false} position={[0, 1.8, 0]}>
        <coneGeometry args={[1.1, 6, 12, 1, true]} />
        <meshBasicMaterial
          ref={flareMaterialRef}
          color="#ffd98a"
          transparent
          opacity={0.5}
          side={DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/**
 * Blind conductor: mirrors the store's `boss:watchers-blinded` EDGE into
 * the generic detection-suppression runtime the WatcherAutomatons consult
 * per frame. Registration is event-edge-driven (never per-frame
 * subscription); teardown unregisters so a mid-blind phase exit cannot
 * leave the arena permanently suppressed.
 */
function BlindConductor() {
  useEffect(() => {
    const off = gameEvents.on('boss:watchers-blinded', ({ active }) => {
      if (active) addDetectionSuppression('boss.reflectors');
      else removeDetectionSuppression('boss.reflectors');
    });
    return () => {
      off();
      removeDetectionSuppression('boss.reflectors');
    };
  }, []);
  return null;
}

// ---------------------------------------------------------------------------
// Conductor — the whole Phase-2 beat, remount-safe on retries
// ---------------------------------------------------------------------------

export function MolochPhase2() {
  // Reactive phase gate — flips only on a phase change (never per frame).
  const phase = useBossStore((s) => s.phase);

  // Retry remount (RF-074): resetForAttempt re-enters phase-2 (previous ===
  // next) — bump the key so regulators unlatch and the beat re-arms.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    return gameEvents.on('boss:phase-changed', ({ previous, next }) => {
      if (previous === next && next === 'phase-2') setAttempt((n) => n + 1);
    });
  }, []);

  if (phase !== 'phase-2') return null;
  return (
    <group key={attempt}>
      <TiltConductor />
      <CoreLaser />
      {PHASE2.watchers.anglesDeg.map((deg) => (
        <BossRingWatcher key={`watcher-${deg}`} angleDeg={deg} />
      ))}
      {PHASE2.regulators.anglesDeg.map((deg) => (
        <BossRegulator key={`regulator-${deg}`} id={`boss.regulator2-${deg}`} angleDeg={deg} />
      ))}
      {PHASE2.coils.anglesDeg.map((deg) => (
        <SideCoil key={`coil-${deg}`} id={`boss.coil-${deg}`} angleDeg={deg} />
      ))}
      {PHASE2.swarms.positionsM.map((position, i) => (
        <SparkSwarm key={`swarm-${i}`} id={`boss.swarm-${i}`} position={position} />
      ))}
      {PHASE2.reflectors.anglesDeg.map((deg, i) => (
        <DomeReflector
          key={`reflector-${deg}`}
          id={`boss.reflector-${deg}`}
          angleDeg={deg}
          index={i}
        />
      ))}
      <BlindConductor />
    </group>
  );
}
