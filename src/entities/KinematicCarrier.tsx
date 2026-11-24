import { useRef, type ReactNode } from 'react';
import { CuboidCollider, CylinderCollider } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import { Quaternion, Vector3 } from 'three';
import { WORLD_PALETTE, type Vec3 } from '@/core/config';
import {
  carrierOrbitPoint,
  carrierOrbitTangentVelocity,
  createCarrierCycle,
  createCarrierOrbit,
  isRidingCarrier,
  spinCarrierRider,
  tickCarrierCycle,
  tickCarrierOrbit,
  type CarrierCycleState,
  type CarrierOrbitState,
} from '@/core/systems/carrier';
import { getGameDelta } from '@/core/time';
import { BaseActor } from './BaseActor';
import { offerCarrierRide } from './playerRuntime';
import { playerRuntime } from './playerRuntime';

/**
 * Generic kinematic carrier (RF-134, SPEC 13 §5.1): a `kinematicPosition`
 * deck that either (a) ping-pongs between two endpoints along ONE world axis
 * (`axis: 'x' | 'y' | 'z'` — linear A↔B or vertical, same cycle math) or
 * (b) spins about its own center as a flat disc (`axis: 'orbit'` — rigid
 * angular carry, RF-134 part II). The cycle math is pure
 * (`core/systems/carrier.ts`); this entity only composes: it advances the
 * cycle with the GAME delta (RF-137), moves/rotates the Rapier body, and
 * offers the player a ride (per-frame delta + velocity + yaw delta) when the
 * capsule center is in the carry band over the deck (SPEC 13 §5). Overlapping
 * carriers are resolved by the runtime (highest deck wins) — one carrier per
 * player.
 *
 * Orbit mode: the disc center stays at `origin`; the deck rotates about +Y.
 * Each rider is carried at its OWN radius (exact rigid rotation via
 * `spinCarrierRider`), so the tangent velocity on jump is ω × r and the yaw
 * delta is ω · dt. No dwell — a spin is continuous rotation.
 *
 * No per-frame React state: all motion mutates refs/three objects.
 */
export interface KinematicCarrierProps {
  id: string;
  /** Travel mode: world axis `'x' | 'y' | 'z'`, or `'orbit'` (spinning disc). */
  axis: 'x' | 'y' | 'z' | 'orbit';
  /** Deck CENTER position (linear: at extreme A; orbit: fixed disc center). */
  origin: Vec3;
  /** Deck CENTER position at extreme B (only `axis` component differs). */
  target: Vec3;
  /**
   * Deck size, meters. Linear: box [w, h, d]. Orbit: size[0] is the DISC
   * DIAMETER and size[1] its thickness (size[2] unused).
   */
  size: Vec3;
  /** Cruise speed between extremes, m/s (linear/vertical modes). */
  cruiseSpeed?: number;
  /** Ease-in/out acceleration, m/s² (linear/vertical modes). */
  accel?: number;
  /** Dwell at each extreme, seconds (linear/vertical modes). */
  dwellS?: number;
  /** Initial travel direction: 1 = toward `target`, −1 = toward `origin`. */
  initialDirection?: 1 | -1;
  /** Orbit mode: signed angular speed rad/s (positive = +X toward +Z). */
  orbitAngularSpeed?: number;
  /** Orbit mode: angle at mount, radians (default 0, from +X toward +Z). */
  orbitStartAngle?: number;
  /**
   * Orbit mode: when > 0 the deck does NOT spin as a disc — it rides a RING
   * of this radius about the axis (contenedor suspendido on a curved rail):
   * the deck TRANSLATES along the circle keeping its mount orientation, and
   * riders are carried by the support-point's arc delta + tangent velocity
   * (no yaw). Default 0 = rigid spinning disc about its own center.
   */
  orbitRadius?: number;
  /**
   * Frequency-governance slowdown factor (RF-016, SPEC 03 §6, E11 N3):
   * multiplies the per-frame cycle delta BEFORE integrating (0 = frozen).
   * Static value — default 1 (ungoverned). For a factor that changes at
   * runtime, pass `governanceRef` instead (read per frame; a React prop
   * flip re-renders, which the frame loop schedules late).
   */
  speedScale?: number;
  /**
   * Frame-mutable governance factor (same contract as `speedScale`, read
   * every tick): scene wrappers like `MovingPlatform` mutate `.current`
   * from their own frame loop when the governing receiver's effect changes
   * — no React state involved. Takes precedence over `speedScale`.
   */
  governanceRef?: { current: number };
  /** XZ boarding margin, meters ([x, z], default 0.45 / 0.35 per SPEC 13 §5). */
  rideMarginXZ?: [number, number];
  /** Carry band height above the deck top, meters (default 1.2 per SPEC 13 §5). */
  rideBandAbove?: number;
  /** Deck color (graybox visual). */
  color?: string;
  /**
   * Gate (default true): when false the carrier is PARKED — the cycle does
   * not advance, no ride is offered and the body holds its mount transform.
   * Puzzle logic (receiver gating, boarding dwells) flips this; the entity
   * stays gameplay-agnostic.
   */
  active?: boolean;
  /**
   * Replaces the default deck visual (box + gold strip) while the deck's
   * CuboidCollider (sized from `size`) is still mounted by the entity —
   * puzzle dressing (car shells, accent strips) rides INSIDE the moving body.
   */
  children?: ReactNode;
  /**
   * Fired once when the cycle SNAPS to an extreme (before the dwell at that
   * extreme, if any). `extreme` names which end was reached. Level logic
   * uses it for one-way rides (deactivate on arrival at `target`).
   */
  onArrive?: (extreme: 'origin' | 'target') => void;
  /**
   * Per-frame cycle mirror for dressing (crank wheels, telemetry): invoked
   * each tick with the pure cycle state. Read-only — mutate nothing.
   */
  onCycleTick?: (state: Readonly<CarrierCycleState>) => void;
  /**
   * Orbit-mode mirror (PUZ-03-B crane alignment): invoked each tick with the
   * live spin angle (rad). Read-only — mutate nothing.
   */
  onOrbitTick?: (angleRad: number) => void;
}

/** +Y unit axis for the spin quaternion (module constant, no allocation). */
const UP = new Vector3(0, 1, 0);

export function KinematicCarrier({
  id,
  axis,
  origin,
  target,
  size,
  cruiseSpeed = 2,
  accel = 1.5,
  dwellS = 0,
  initialDirection = 1,
  orbitAngularSpeed = 1,
  orbitStartAngle = 0,
  orbitRadius = 0,
  speedScale = 1,
  governanceRef,
  rideMarginXZ = [0.45, 0.35],
  rideBandAbove = 1.2,
  color = '#4a5568',
  active = true,
  children,
  onArrive,
  onCycleTick,
  onOrbitTick,
}: KinematicCarrierProps) {
  const isOrbit = axis === 'orbit';

  // Mutable cycle state (frame-only; never React state, rule 1).
  const cycleRef = useRef<CarrierCycleState | null>(
    isOrbit
      ? null
      : createCarrierCycle({
          origin: origin[axisIndex(axis)],
          target: target[axisIndex(axis)],
          cruiseSpeed,
          accel,
          dwellS,
          initialDirection,
        }),
  );
  const orbitRef = useRef<CarrierOrbitState | null>(
    isOrbit
      ? createCarrierOrbit({
        centerX: origin[0],
        centerZ: origin[2],
        radius: orbitRadius, // 0 = rigid disc; > 0 = point deck on a ring
        angularSpeed: orbitAngularSpeed,
          startAngle: orbitStartAngle,
        })
      : null,
  );
  // Reusable spin quaternion (frame-mutated, never recreated).
  const spinQuatRef = useRef(new Quaternion());

  const onTick = (body: RapierRigidBody, _rawDelta: number) => {
    // Parked gate (puzzle-driven): the cycle, the body transform and the ride
    // offer all freeze while inactive — a gated carrier holds its mount pose.
    if (!active) return;
    // Simulation delta (RF-137): carrier motion freezes while paused/hidden.
    const delta = getGameDelta();
    // Governance factor: the frame-mutable ref wins over the static prop.
    const scale = governanceRef ? governanceRef.current : speedScale;

    if (isOrbit) {
      // Orbit deck: its top is fixed at the mount height. Radius 0 = rigid
      // spinning disc; radius > 0 = point deck riding a ring (translating,
      // mount orientation kept, no yaw carry).
      const topY = origin[1] + size[1] / 2;
      tickOrbit(body, {
        id,
        state: orbitRef.current!,
        centerX: origin[0],
        centerZ: origin[2],
        centerY: origin[1],
        ringRadius: orbitRadius,
        halfXZ: orbitRadius > 0 ? Math.max(size[0], size[2]) / 2 : size[0] / 2,
        angularSpeed: orbitAngularSpeed,
        speedScale: scale,
        delta,
        topY,
        rideMarginXZ,
        rideBandAbove,
        quat: spinQuatRef.current,
        onOrbitTick,
      });
      return;
    }

    tickLinear(body, {
      id,
      state: cycleRef.current!,
      axisIdx: axisIndex(axis),
      origin,
      target,
      size,
      cruiseSpeed,
      accel,
      dwellS,
      speedScale: scale,
      delta,
      rideMarginXZ,
      rideBandAbove,
      onArrive,
      onCycleTick,
    });
  };

  // Rigid disc: cylinder collider + spin marker. Ring decks and linear
  // carriers fall through to the box branch below (ring decks keep their
  // mount orientation, so the box collider sized from `size` is correct).
  if (isOrbit && orbitRadius === 0) {
    return (
      <BaseActor id={id} kind="actor" bodyType="kinematicPosition" position={origin} onTick={onTick}>
        <CylinderCollider args={[size[1] / 2, size[0] / 2]} />
        {children ?? (
          <>
            <mesh castShadow receiveShadow>
              <cylinderGeometry args={[size[0] / 2, size[0] / 2, size[1], 32]} />
              <meshStandardMaterial color={color} roughness={0.6} metalness={0.4} />
            </mesh>
            {/* Off-center gold marker so the spin reads visually. */}
            <mesh position={[size[0] * 0.28, size[1] / 2 + 0.01, 0]} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[size[0] * 0.3, size[0] * 0.3]} />
              <meshBasicMaterial color={WORLD_PALETTE.accentGold} />
            </mesh>
          </>
        )}
      </BaseActor>
    );
  }

  return (
    <BaseActor id={id} kind="actor" bodyType="kinematicPosition" position={origin} onTick={onTick}>
      <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} />
      {children ?? (
        <>
          <mesh castShadow receiveShadow>
            <boxGeometry args={size} />
            <meshStandardMaterial color={color} roughness={0.6} metalness={0.4} />
          </mesh>
          {/* Gold walk-surface strip so the rideable deck reads as such. */}
          <mesh position={[0, size[1] / 2 + 0.01, 0]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[size[0] * 0.9, size[2] * 0.9]} />
            <meshBasicMaterial color={WORLD_PALETTE.accentGold} />
          </mesh>
        </>
      )}
    </BaseActor>
  );
}

// --- Per-mode frame logic (kept module-local; no state) ---------------------

interface LinearTickArgs {
  id: string;
  state: CarrierCycleState;
  axisIdx: 0 | 1 | 2;
  origin: Vec3;
  target: Vec3;
  size: Vec3;
  cruiseSpeed: number;
  accel: number;
  dwellS: number;
  /** Governance factor (RF-016): scales the cycle delta and the carry. */
  speedScale: number;
  delta: number;
  rideMarginXZ: [number, number];
  rideBandAbove: number;
  onArrive?: (extreme: 'origin' | 'target') => void;
  onCycleTick?: (state: Readonly<CarrierCycleState>) => void;
}

/** Linear/vertical mode: advance the ping-pong cycle and translate on one axis. */
function tickLinear(body: RapierRigidBody, a: LinearTickArgs): void {
  const prev = a.state.position;
  tickCarrierCycle(
    a.state,
    {
      origin: a.origin[a.axisIdx],
      target: a.target[a.axisIdx],
      cruiseSpeed: a.cruiseSpeed,
      accel: a.accel,
      dwellS: a.dwellS,
    },
    a.delta,
    a.speedScale,
  );

  // Arrival edges (snap-to-extreme frames only): the pure cycle sets the
  // position EXACTLY to the extreme it reached, so an equality hit that was
  // not there last frame is an arrival (level logic hooks one-way rides here).
  if (a.onArrive) {
    if (a.state.position === a.target[a.axisIdx] && prev !== a.target[a.axisIdx]) {
      a.onArrive('target');
    } else if (a.state.position === a.origin[a.axisIdx] && prev !== a.origin[a.axisIdx]) {
      a.onArrive('origin');
    }
  }
  a.onCycleTick?.(a.state);

  // World-space transform: translate ONLY along the drive axis.
  const offset = a.state.position - a.origin[a.axisIdx];
  const center: Vec3 = [a.origin[0], a.origin[1], a.origin[2]];
  center[a.axisIdx] = a.origin[a.axisIdx] + offset;
  body.setNextKinematicTranslation({ x: center[0], y: center[1], z: center[2] });

  // Carry offer (SPEC 13 §5): delta + velocity while the capsule center is
  // in the band over the deck. Overlap resolution (highest deck wins)
  // happens in the runtime at consume time — never here.
  // The deck top is the CURRENT body top: on a vertical carrier the deck
  // translates, so the carry band must track it (a topY frozen at the mount
  // height drops the offer once the piston rises past the band).
  const deltaAxis = a.state.position - prev;
  const topY = center[1] + a.size[1] / 2;
  const riding = isRidingCarrier(
    playerRuntime.position,
    {
      centerX: center[0],
      centerZ: center[2],
      topY,
      halfX: a.size[0] / 2,
      halfZ: a.size[2] / 2,
      marginX: a.rideMarginXZ[0],
      marginZ: a.rideMarginXZ[1],
    },
    a.rideBandAbove,
  );
  if (riding && (deltaAxis !== 0 || a.state.velocity !== 0)) {
    // Velocity offered to the rider is scaled by the governance factor: the
    // eased-cycle speed is unscaled by it, so a slowed deck must not fling
    // the jump with full-speed inheritance (a scale 0 deck inherits none).
    const v = a.state.velocity * a.speedScale;
    offerCarrierRide({
      carrierId: a.id,
      deckY: topY,
      delta: {
        x: a.axisIdx === 0 ? deltaAxis : 0,
        y: a.axisIdx === 1 ? deltaAxis : 0,
        z: a.axisIdx === 2 ? deltaAxis : 0,
      },
      velocity: {
        x: a.axisIdx === 0 ? v : 0,
        y: a.axisIdx === 1 ? v : 0,
        z: a.axisIdx === 2 ? v : 0,
      },
    });
  }

  // Dev-only telemetry for headless verification (read `__carriers()`).
  writeTelemetry(a.id, {
    pos: +a.state.position.toFixed(3),
    v: +a.state.velocity.toFixed(3),
    dir: a.state.direction,
  });
}

interface OrbitTickArgs {
  id: string;
  state: CarrierOrbitState;
  centerX: number;
  centerZ: number;
  centerY: number;
  /** Ring radius (0 = rigid disc about the axis). */
  ringRadius: number;
  /** Deck half extent on XZ (disc: radius; ring: square approx of the box). */
  halfXZ: number;
  angularSpeed: number;
  /** Governance factor (RF-016): scales ω this frame and the carry. */
  speedScale: number;
  delta: number;
  topY: number;
  rideMarginXZ: [number, number];
  rideBandAbove: number;
  quat: Quaternion;
  /** Orbit-mode mirror (PUZ-03-B): invoked per tick with the spin angle. */
  onOrbitTick?: (angleRad: number) => void;
}

/**
 * Orbit mode. Disc (`ringRadius` 0): advance the spin angle, rotate the body
 * about +Y, carry each rider at its own radius (exact rigid rotation: delta =
 * rotation by ω·dt, velocity = ω × r tangent, yawDelta = ω·dt).
 * Ring (`ringRadius` > 0): the deck TRANSLATES along the circle at that
 * radius keeping its mount orientation (contenedor on a curved rail) — carry
 * is the support point's arc delta + tangent velocity, no yaw.
 * Both apply the governance `speedScale` to the angular step and to the
 * velocity offered to the rider.
 */
function tickOrbit(body: RapierRigidBody, a: OrbitTickArgs): void {
  const omega = a.angularSpeed * a.speedScale;
  tickCarrierOrbit(
    a.state,
    { centerX: a.centerX, centerZ: a.centerZ, radius: a.ringRadius, angularSpeed: a.angularSpeed, startAngle: a.state.angle },
    a.delta,
    a.speedScale,
  );

  if (a.ringRadius > 0) {
    // --- Ring: translate the deck along the circle (orientation kept). ---
    const point = carrierOrbitPoint(a.centerX, a.centerZ, a.ringRadius, a.state.angle);
    body.setNextKinematicTranslation({ x: point.x, y: a.centerY, z: point.z });

    const rider = playerRuntime.position;
    const riding = isRidingCarrier(
      rider,
      {
        centerX: point.x,
        centerZ: point.z,
        topY: a.topY,
        halfX: a.halfXZ,
        halfZ: a.halfXZ,
        marginX: a.rideMarginXZ[0],
        marginZ: a.rideMarginXZ[1],
      },
      a.rideBandAbove,
    );
    if (riding && omega !== 0 && a.delta > 0) {
      const tangent = carrierOrbitTangentVelocity(a.ringRadius, omega, a.state.angle);
      offerCarrierRide({
        carrierId: a.id,
        deckY: a.topY,
        delta: { x: tangent.x * a.delta, y: 0, z: tangent.z * a.delta },
        velocity: { x: tangent.x, y: 0, z: tangent.z },
      });
    }

    writeTelemetry(a.id, {
      angle: +a.state.angle.toFixed(3),
      omega,
      x: +point.x.toFixed(3),
      z: +point.z.toFixed(3),
    });
    return;
  }

  // --- Disc: rigid spin about the axis. -------------------------------------
  a.quat.setFromAxisAngle(UP, a.state.angle);
  body.setNextKinematicTranslation({ x: a.centerX, y: a.centerY, z: a.centerZ });
  body.setNextKinematicRotation(a.quat);

  const rider = playerRuntime.position;
  const riding = isRidingCarrier(
    rider,
    {
      centerX: a.centerX,
      centerZ: a.centerZ,
      topY: a.topY,
      halfX: a.halfXZ,
      halfZ: a.halfXZ,
      marginX: a.rideMarginXZ[0],
      marginZ: a.rideMarginXZ[1],
    },
    a.rideBandAbove,
  );
  if (riding && omega !== 0 && a.delta > 0) {
    const spin = spinCarrierRider(a.centerX, a.centerZ, omega, a.delta, rider.x, rider.z);
    offerCarrierRide({
      carrierId: a.id,
      deckY: a.topY,
      delta: { x: spin.deltaX, y: 0, z: spin.deltaZ },
      velocity: { x: spin.velocityX, y: 0, z: spin.velocityZ },
      yawDelta: spin.yawDelta,
    });
  }

  // Per-frame angle mirror for puzzle logic (PUZ-03-B crane alignment) and
  // dev telemetry (read `__carriers()`).
  a.onOrbitTick?.(a.state.angle);
  writeTelemetry(a.id, {
    angle: +a.state.angle.toFixed(3),
    omega,
    scale: a.speedScale,
    ts: Math.round(performance.now()),
  });
}

function writeTelemetry(id: string, entry: Record<string, unknown>): void {
  if (!import.meta.env.DEV) return;
  const bridge = globalThis as unknown as Record<string, unknown>;
  const registry = (bridge.__carriers ??= {}) as Record<string, unknown>;
  registry[id] = entry;
}

// --- Small helpers -----------------------------------------------------------

function axisIndex(axis: 'x' | 'y' | 'z'): 0 | 1 | 2 {
  return axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
}
