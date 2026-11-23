import { useRef } from 'react';
import { CuboidCollider } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import { WORLD_PALETTE, type Vec3 } from '@/core/config';
import {
  createCarrierCycle,
  isRidingCarrier,
  tickCarrierCycle,
  type CarrierCycleConfig,
  type CarrierCycleState,
} from '@/core/systems/carrier';
import { getGameDelta } from '@/core/time';
import { BaseActor } from './BaseActor';
import { offerCarrierRide } from './playerRuntime';
import { playerRuntime } from './playerRuntime';

/**
 * Generic kinematic carrier (RF-134, SPEC 13 §5.1): a `kinematicPosition`
 * deck that ping-pongs between two endpoints along ONE world axis (linear
 * A↔B or vertical — the same cycle math, different axis mapping), with dwell
 * at the extremes and ease-in/ease-out. The cycle math is pure
 * (`core/systems/carrier.ts`); this entity only composes: it advances the
 * cycle with the GAME delta (RF-137), moves the Rapier body, and offers the
 * player a ride (per-frame delta + velocity) when the capsule center is in
 * the carry band over the deck (SPEC 13 §5). Overlapping carriers are
 * resolved by the runtime (highest deck wins) — one carrier per player.
 *
 * The angular/orbital trajectory and angular carry are part II of RF-134
 * (issue #38) and are intentionally NOT here yet.
 *
 * No per-frame React state: all motion mutates refs/three objects.
 */
export interface KinematicCarrierProps {
  id: string;
  /** World axis of travel: 'x' | 'y' | 'z' ('y' = vertical carrier). */
  axis: 'x' | 'y' | 'z';
  /** Deck CENTER position at extreme A. */
  origin: Vec3;
  /** Deck CENTER position at extreme B (only `axis` component differs). */
  target: Vec3;
  /** Deck box size, meters. */
  size: Vec3;
  /** Cruise speed between extremes, m/s. */
  cruiseSpeed: number;
  /** Ease-in/out acceleration, m/s². */
  accel: number;
  /** Dwell at each extreme, seconds. */
  dwellS: number;
  /** Initial travel direction: 1 = toward `target`, −1 = toward `origin`. */
  initialDirection?: 1 | -1;
  /** XZ boarding margin, meters ([x, z], default 0.45 / 0.35 per SPEC 13 §5). */
  rideMarginXZ?: [number, number];
  /** Carry band height above the deck top, meters (default 1.2 per SPEC 13 §5). */
  rideBandAbove?: number;
  /** Deck color (graybox visual). */
  color?: string;
}

export function KinematicCarrier({
  id,
  axis,
  origin,
  target,
  size,
  cruiseSpeed,
  accel,
  dwellS,
  initialDirection = 1,
  rideMarginXZ = [0.45, 0.35],
  rideBandAbove = 1.2,
  color = '#4a5568',
}: KinematicCarrierProps) {
  // Mutable cycle state (frame-only; never React state, rule 1).
  const cycleRef = useRef<CarrierCycleState>(
    createCarrierCycle({
      origin: origin[axisIndex(axis)],
      target: target[axisIndex(axis)],
      cruiseSpeed,
      accel,
      dwellS,
      initialDirection,
    }),
  );

  const onTick = (body: RapierRigidBody, _rawDelta: number) => {
    // Simulation delta (RF-137): carrier motion freezes while paused/hidden.
    const delta = getGameDelta();
    const cycle = cycleRef.current;
    const axisIdx = axisIndex(axis);

    const prev = cycle.position;
    tickCarrierCycle(cycle, cycleConfig(axisIdx, origin, target, cruiseSpeed, accel, dwellS), delta);

    // World-space transform: translate ONLY along the drive axis.
    const offset = cycle.position - origin[axisIdx];
    const center: Vec3 = [origin[0], origin[1], origin[2]];
    center[axisIdx] = origin[axisIdx] + offset;
    body.setNextKinematicTranslation({ x: center[0], y: center[1], z: center[2] });

    // Carry offer (SPEC 13 §5): delta + velocity while the capsule center is
    // in the band over the deck. Deck top derives from the live center (the
    // deck moves), half extents from size. Overlap resolution (highest deck
    // wins) happens in the runtime at consume time — never here.
    const deltaAxis = cycle.position - prev;
    const topY = center[1] + size[1] / 2;
    const riding = isRidingCarrier(
      playerRuntime.position,
      {
        centerX: center[0],
        centerZ: center[2],
        topY,
        halfX: size[0] / 2,
        halfZ: size[2] / 2,
        marginX: rideMarginXZ[0],
        marginZ: rideMarginXZ[1],
      },
      rideBandAbove,
    );
    if (riding && (deltaAxis !== 0 || cycle.velocity !== 0)) {
      const velocity = {
        x: axisIdx === 0 ? cycle.velocity : 0,
        y: axisIdx === 1 ? cycle.velocity : 0,
        z: axisIdx === 2 ? cycle.velocity : 0,
      };
      const rideDelta = {
        x: axisIdx === 0 ? deltaAxis : 0,
        y: axisIdx === 1 ? deltaAxis : 0,
        z: axisIdx === 2 ? deltaAxis : 0,
      };
      offerCarrierRide({ carrierId: id, deckY: topY, delta: rideDelta, velocity });
    }

    // Dev-only telemetry for headless verification (read `__carriers()`).
    if (import.meta.env.DEV) {
      const bridge = globalThis as unknown as Record<string, unknown>;
      const registry = (bridge.__carriers ??= {}) as Record<string, unknown>;
      registry[id] = {
        pos: +cycle.position.toFixed(3),
        v: +cycle.velocity.toFixed(3),
        dir: cycle.direction,
      };
    }
  };

  return (
    <BaseActor id={id} kind="actor" bodyType="kinematicPosition" position={origin} onTick={onTick}>
      <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} />
      <mesh castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color={color} roughness={0.6} metalness={0.4} />
      </mesh>
      {/* Gold walk-surface strip so the rideable deck reads as such. */}
      <mesh position={[0, size[1] / 2 + 0.01, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[size[0] * 0.9, size[2] * 0.9]} />
        <meshBasicMaterial color={WORLD_PALETTE.accentGold} />
      </mesh>
    </BaseActor>
  );
}

// --- Small axis helpers (kept module-local; no state) -----------------------

function axisIndex(axis: 'x' | 'y' | 'z'): 0 | 1 | 2 {
  return axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
}

/** Rebuilds the scalar config view each tick (cheap, avoids stale closures). */
function cycleConfig(
  axisIdx: 0 | 1 | 2,
  origin: Vec3,
  target: Vec3,
  cruiseSpeed: number,
  accel: number,
  dwellS: number,
): CarrierCycleConfig {
  return {
    origin: origin[axisIdx],
    target: target[axisIdx],
    cruiseSpeed,
    accel,
    dwellS,
  };
}
