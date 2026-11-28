import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { Quaternion, Vector3, type Group } from 'three';
import { BlenderAsset } from '@/assets-pipeline';
import { BOSS_CONFIG, bossPhaseIndex, type Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { getGameDelta } from '@/core/time';
import { setEmitterActive } from './frequencyNodeRuntime';
import { FrequencyNode } from './FrequencyNode';
import { useBossStore } from '@/core/store';

/**
 * BOSS Phase-1 "La Resonancia del Vapor" beat composition (RF-070, SPEC 08
 * §2 — E16 part 3, issue #17).
 *
 * Reuses the EXISTING frequency machinery end to end (SPEC 03): the 4
 * perimeter pendulums are `FrequencyNode` EMITTERS at the stable 20 Hz
 * (baja) with the PROP-N8-02 asset as housing; ABSORBING one neutralizes it
 * (emitter off — the same `setEmitterActive` contract every emitter uses).
 * The 4 ring regulators are `FrequencyNode` RECEIVERS accepting baja with
 * the PROP-N8-03 asset; an accepted injection destroys the regulator and
 * feeds `bossStore.registerRegulatorDestroyed` → `boss:regulator-destroyed`
 * → quota → the store's phase transition. Level data mounts this component
 * once inside the arena; attack entities (`HeatWave`, steam vents) are
 * separate.
 *
 * Retries (RF-074): `bossStore.resetForAttempt` re-enters phase-1 (emits
 * `boss:phase-changed` with previous === next), and the conductor bumps a
 * remount key so pendulums re-arm and regulators unlatch.
 *
 * graybox decision (documented): regulators are STATIC brake stators
 * clamping ring A from the fixed support frame — frequency targeting reads
 * static `FrequencyNode.position` snapshots, so mounting them into the
 * rotating ring body would desync the reticle. Pendulums hang from the
 * static SERVICE ring (PROP-N8-01) spanning the ring A–B fall gap.
 */

const PHASE1 = BOSS_CONFIG.phase1;

/** Pendulum mount angles (deg): 4 compass points. */
const PENDULUM_ANGLES_DEG = [0, 90, 180, 270];
/** Regulator mount angles (deg): offset from the pendulums. */
const REGULATOR_ANGLES_DEG = [45, 135, 225, 315];

/** Polar helper (deg → [x, z]; angle measured from +X toward +Z). */
function polar(radiusM: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [Math.cos(rad) * radiusM, Math.sin(rad) * radiusM];
}

// ---------------------------------------------------------------------------
// Pendulum — 20 Hz emitter, neutralized by absorbing it
// ---------------------------------------------------------------------------

function BossPendulum({ id, angleDeg }: { id: string; angleDeg: number }) {
  // Event-driven visual flag ONLY (never per frame — AGENTS.md #1).
  const [neutralized, setNeutralized] = useState(false);
  const swingRef = useRef<Group>(null);
  const bodyRef = useRef<RapierRigidBody>(null);
  // Game-clock accumulator for the swing phase (RF-137: freezes paused).
  const swingTimeRef = useRef(0);
  // Scratch quats for the kinematic body world rotation (no per-frame allocs).
  const qYaw = useMemo(() => new Quaternion(), []);
  const qSwing = useMemo(() => new Quaternion(), []);
  const qWorld = useMemo(() => new Quaternion(), []);
  const Z_AXIS = useMemo(() => new Vector3(0, 0, 1), []);
  const Y_AXIS = useMemo(() => new Vector3(0, 1, 0), []);

  useEffect(() => {
    return gameEvents.on('frequency:absorbed', ({ sourceId }) => {
      if (sourceId !== id) return;
      setNeutralized(true);
      setEmitterActive(id, false);
    });
  }, [id]);

  useFrame(() => {
    const swing = swingRef.current;
    if (!swing || neutralized) return;
    // Pendulum swing about the pivot (asset origin = swing axis). The
    // emitter NODE never swings (stable targeting anchor); the ASSET does.
    const { swingAmplitudeRad, swingPeriodS } = PHASE1.pendulums;
    swingTimeRef.current += getGameDelta();
    const angle = swingAmplitudeRad * Math.sin((2 * Math.PI * swingTimeRef.current) / swingPeriodS);
    swing.rotation.z = angle;
    // Kinematic collider follows the swing (issue #84: the arm/bob must not
    // sweep through Juan). setNextKinematicRotation takes the WORLD quat =
    // mount yaw ∘ swing (rapier bodies do not inherit the scene graph).
    qSwing.setFromAxisAngle(Z_AXIS, angle);
    qYaw.setFromAxisAngle(Y_AXIS, -((angleDeg * Math.PI) / 180));
    qWorld.multiplyQuaternions(qYaw, qSwing);
    bodyRef.current?.setNextKinematicRotation(qWorld);
  });

  const [px, pz] = polar(PHASE1.pendulums.pivotRadiusM, angleDeg);
  const pivotY = PHASE1.pendulums.pivotHeightM;
  // Bob world position (asset: EmitNode at pivot − 6 m on the up axis).
  const bobPos: Vec3 = [px, pivotY - 6, pz];
  // The arm reaches INWARD to the service-ring socket: local −X toward the
  // arena center → rotation-y = −angle.
  return (
    <group position={[px, pivotY, pz]} rotation-y={-((angleDeg * Math.PI) / 180)}>
      <group ref={swingRef}>
        <BlenderAsset asset="prop.n8.pendulum" />
      </group>
      {/* Kinematic swing body over the arm + bob (issue #84), driven by the
          frame loop above. Boxes from the real .glb bbox (arm/bob to x ±0.64,
          y -6.6..0.32; socket bracket out to x 2.5). */}
      <RigidBody ref={bodyRef} type="kinematicPosition" colliders={false}>
        <CuboidCollider args={[0.64, 3.3, 0.64]} position={[0, -3.15, 0]} />
        <CuboidCollider args={[0.95, 0.45, 0.64]} position={[1.55, -0.1, 0]} />
      </RigidBody>
      {/* Frequency emitter at the bob (camera-facing disc, SPEC 03). */}
      <FrequencyNode id={id} kind="emitter" hz={20} bands={['baja']} position={[0, bobPos[1] - pivotY, 0]} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Regulator — baja receiver, destroyed by injecting the 20 Hz sample
// ---------------------------------------------------------------------------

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

  const [rx, rz] = polar(PHASE1.regulators.radiusM, angleDeg);
  return (
    <group
      position={[rx, PHASE1.regulators.baseYM, rz]}
      rotation-y={-((angleDeg * Math.PI) / 180)}
      visible={!destroyed}
    >
      <BlenderAsset asset="prop.n8.ring-regulator" />
      {/* Fixed stator proxy over the regulator body (issue #84): static
          brake stator standing ON ring A's walkway, inside the player band;
          box from the real .glb bbox (1.26 x 3.2 x 1.1, y -0.33..2.85). */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.6, 1.5, 0.55]} position={[0.08, 1.2, 0]} />
      </RigidBody>
      {/* Receiver node floating at the dial (injection point). */}
      <FrequencyNode id={id} kind="receiver" bands={['baja']} position={[0.55, 2.4, 0]} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Service ring — static annular walkway (PROP-N8-01) with arc colliders
// ---------------------------------------------------------------------------

/** Arc segments for a static annulus (same seam-sealing as RingWalkway). */
const RING_SEGMENTS = 12;

export function BossServiceRing() {
  const { innerRadiusM, outerRadiusM, topYM } = PHASE1.serviceRing;
  const rMid = (innerRadiusM + outerRadiusM) / 2;
  const widthM = outerRadiusM - innerRadiusM;
  const thicknessM = 0.5;
  const chordM = 2 * rMid * Math.sin(Math.PI / RING_SEGMENTS) * 1.08;
  return (
    // Fixed body: static promenade, annular collision (fall gaps stay open
    // beyond its edges). The GLB mounts sunk so its deck top = `topYM`.
    <RigidBody type="fixed" colliders={false} position={[0, topYM - thicknessM / 2, 0]}>
      {Array.from({ length: RING_SEGMENTS }, (_, i) => {
        const a = (2 * Math.PI * i) / RING_SEGMENTS;
        return (
          <CuboidCollider
            key={i}
            args={[chordM / 2, thicknessM / 2, widthM / 2]}
            position={[Math.cos(a) * rMid, 0, Math.sin(a) * rMid]}
            rotation={[0, a + Math.PI / 2, 0]}
          />
        );
      })}
      <BlenderAsset asset="prop.n8.ring-walkway" position={[0, -topYM, 0]} />
    </RigidBody>
  );
}

// ---------------------------------------------------------------------------
// Phase bridges — the radial connectors that OPEN on the F1 → F2 transition
// ---------------------------------------------------------------------------

/** Radial bridge slabs spanning the ring fall gaps (z from 6.5 to 26.5). */
const PHASE_BRIDGE_SLABS: ReadonlyArray<{ position: Vec3; size: Vec3 }> = [
  { position: [0, -0.15, 16.5], size: [3, 0.5, 20] },
];

export function BossPhaseBridges() {
  // Reactive select — flips only on a phase change (never per frame).
  const phaseIndex = useBossStore((s) => bossPhaseIndex(s.phase));
  const open = phaseIndex >= 1; // F2+ → regulators braked → bridges open
  return (
    <>
      {open &&
        PHASE_BRIDGE_SLABS.map((slab, i) => (
          <RigidBody key={i} type="fixed" colliders={false} position={slab.position}>
            <CuboidCollider args={[slab.size[0] / 2, slab.size[1] / 2, slab.size[2] / 2]} />
            <mesh receiveShadow>
              <boxGeometry args={slab.size} />
              <meshStandardMaterial color="#4a5568" roughness={0.8} metalness={0.2} />
            </mesh>
          </RigidBody>
        ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Conductor — the whole Phase-1 beat, remount-safe on retries
// ---------------------------------------------------------------------------

export function MolochPhase1() {
  // Retry remount (RF-074): resetForAttempt re-enters phase-1 (previous ===
  // next) — bump the key so pendulums re-arm and regulators unlatch.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    return gameEvents.on('boss:phase-changed', ({ previous, next }) => {
      if (previous === next && next === 'phase-1') setAttempt((n) => n + 1);
    });
  }, []);

  return (
    <group key={attempt}>
      {PENDULUM_ANGLES_DEG.map((deg) => (
        <BossPendulum key={`pendulum-${deg}`} id={`boss.pendulum-${deg}`} angleDeg={deg} />
      ))}
      {REGULATOR_ANGLES_DEG.map((deg) => (
        <BossRegulator key={`regulator-${deg}`} id={`boss.regulator-${deg}`} angleDeg={deg} />
      ))}
    </group>
  );
}
