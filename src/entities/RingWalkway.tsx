import { useRef, type ReactNode } from 'react';
import { CuboidCollider } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import { Quaternion, Vector3 } from 'three';
import type { Vec3 } from '@/core/config';
import { getGameDelta } from '@/core/time';
import { isRidingAnnulus, spinCarrierRider } from '@/core/systems/carrier';
import { offerCarrierRide, playerRuntime } from './playerRuntime';
import { BaseActor } from './BaseActor';

/**
 * Annular kinematic carrier (boss ring-walkways, SPEC 08 §6 / RF-134 part
 * II — E16 part 3, issue #17).
 *
 * A `kinematicPosition` body shaped as an ANNULUS (N overlapping arc-box
 * colliders — never a solid disc: the fall gaps between rings must stay
 * fall-through) spinning about the arena's vertical axis at a cap-respecting
 * angular speed. Standing riders are carried at their own radius with the
 * EXACT rigid-spin math (`spinCarrierRider`, same as the KinematicCarrier
 * disc mode): per-frame delta + tangent velocity + yaw delta, offered
 * through the shared `offerCarrierRide` contract (SPEC 13 §5 — one carrier
 * per player, overlap resolved at consume time, velocity inherited on jump
 * with the global cap). Ride detection is the annular band test
 * `isRidingAnnulus`.
 *
 * The Blender ring visual rides INSIDE the body as `children` (the
 * KinematicCarrier "dressing rides in the moving body" pattern), so visual
 * rotation and carry are consistent by construction.
 *
 * Frame rules (AGENTS.md #1): the spin angle lives in a ref and the body
 * transform is mutated per frame — no React state. Motion advances on the
 * GAME delta (RF-137: the dance freezes while paused).
 */

/** Arc segments per ring (30° each, chords overlapped ~8% to seal seams). */
const SEGMENTS = 12;

/** +Y unit axis for the spin quaternion (module constant, no allocation). */
const UP = new Vector3(0, 1, 0);

export interface RingWalkwayProps {
  id: string;
  /** Annulus center (arena center); `y` is the BODY center (deck top − h/2). */
  origin: Vec3;
  /** Inner walkway radius, m. */
  innerRadiusM: number;
  /** Outer walkway radius, m. */
  outerRadiusM: number;
  /** Deck thickness, m (graybox 0.6 — matches the ENM-05 ring assets). */
  thicknessM?: number;
  /** Signed angular speed, rad/s (must be ≤ the 0.12 cap per §6 rule 2). */
  angularSpeedRadPerS: number;
  /** false → the ring holds still and offers no carry (F3 Armonía Cero). */
  active?: boolean;
  /** Boarding margin on XZ radius, m (default 0.35, SPEC 13 §5 family). */
  rideMarginM?: number;
  /** Ring visual riding inside the body (BlenderAsset of the ring). */
  children?: ReactNode;
}

export function RingWalkway({
  id,
  origin,
  innerRadiusM,
  outerRadiusM,
  thicknessM = 0.6,
  angularSpeedRadPerS,
  active = true,
  rideMarginM = 0.35,
  children,
}: RingWalkwayProps) {
  // Mutable spin state (frame-only; never React state, rule 1).
  const angleRef = useRef(0);
  const quatRef = useRef(new Quaternion());

  const onTick = (body: RapierRigidBody, _rawDelta: number) => {
    if (!active) return; // parked: frozen pose, no carry (F3 alignment)
    const delta = getGameDelta();
    if (delta <= 0) return;

    angleRef.current += angularSpeedRadPerS * delta;
    quatRef.current.setFromAxisAngle(UP, angleRef.current);
    body.setNextKinematicRotation(quatRef.current);

    // Carry offer (SPEC 13 §5): exact rigid spin at the rider's own radius
    // while the capsule center is in the annular boarding band.
    const rider = playerRuntime.position;
    const topY = origin[1] + thicknessM / 2;
    if (
      isRidingAnnulus(
        rider,
        {
          centerX: origin[0],
          centerZ: origin[2],
          topY,
          innerRadiusM,
          outerRadiusM,
        },
        1.2, // same bandAbove as the generic carrier
        rideMarginM,
      )
    ) {
      const spin = spinCarrierRider(
        origin[0],
        origin[2],
        angularSpeedRadPerS,
        delta,
        rider.x,
        rider.z,
      );
      offerCarrierRide({
        carrierId: id,
        deckY: topY,
        delta: { x: spin.deltaX, y: 0, z: spin.deltaZ },
        velocity: { x: spin.velocityX, y: 0, z: spin.velocityZ },
        yawDelta: spin.yawDelta,
      });
    }
  };

  // Annulus approximation: SEGMENTS arc boxes. Chord length with ~8%
  // overlap so consecutive segments seal (no fall-through seams).
  const rMid = (innerRadiusM + outerRadiusM) / 2;
  const widthM = outerRadiusM - innerRadiusM;
  const chordM = 2 * rMid * Math.sin(Math.PI / SEGMENTS) * 1.08;
  const segments = Array.from({ length: SEGMENTS }, (_, i) => {
    const a = (2 * Math.PI * i) / SEGMENTS;
    return { key: i, x: Math.cos(a) * rMid, z: Math.sin(a) * rMid, rotY: a + Math.PI / 2 };
  });

  return (
    <BaseActor
      id={id}
      kind="scenery"
      bodyType="kinematicPosition"
      position={origin}
      onTick={onTick}
    >
      {segments.map((seg) => (
        <CuboidCollider
          key={seg.key}
          args={[chordM / 2, thicknessM / 2, widthM / 2]}
          position={[seg.x, 0, seg.z]}
          rotation={[0, seg.rotY, 0]}
        />
      ))}
      {children}
    </BaseActor>
  );
}
