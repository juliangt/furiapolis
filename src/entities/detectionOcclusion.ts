import type { Collider } from '@dimforge/rapier3d-compat';
import { Ray, RigidBodyType } from '@dimforge/rapier3d-compat';
import type { RapierContext } from '@react-three/rapier';
import { playerRuntime } from './playerRuntime';
import { isDetectionOccluder } from '@/core/systems/detectionOccluders';

/**
 * Shared Rapier-backed occlusion query for the D-17 detection model
 * (`core/systems/detection.ts` — E09 parts 0/2/3, issue #10).
 *
 * OCCLUDER SEMANTICS (SPEC 07 §0.1, formalized in E09 part 3):
 * - the PLAYER body never blocks (the ray target is the player capsule);
 * - FIXED (static level geometry: walls, floors, kit placements) always
 *   blocks;
 * - NON-FIXED bodies (dynamic/kinematic: gates, crates, carriers) block ONLY
 *   if their handle is registered in `core/systems/detectionOccluders.ts`
 *   (level data declares them via `DetectionOccluderDef { dynamic: true }`).
 *
 * A segment counts as blocked only when a hit happens CLEARLY before the
 * endpoint (0.15 m margin): grazing the target capsule surface does not
 * self-occlude. The Ray object is allocated per query (the react-hooks
 * compiler forbids mutating hook-created scratch objects — same pattern as
 * the CameraRig boom).
 */

/** Endpoint tolerance (m): hits closer than this to the target don't block. */
const ENDPOINT_EPSILON_M = 0.15;

function blocksDetection(collider: Collider): boolean {
  const parent = collider.parent();
  if (parent === null) return true; // orphan collider: treat as level geometry
  if (parent.handle === playerRuntime.rigidBodyHandle) return false; // the player
  if (parent.bodyType() === RigidBodyType.Fixed) return true; // static geometry
  return isDetectionOccluder(parent.handle); // dynamic: only if declared
}

/**
 * Builds an `OcclusionQuery` over the given Rapier world (one per consumer;
 * the `world` reference is stable for the scene lifetime).
 */
export function createOcclusionQuery(world: RapierContext['world']) {
  return (from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) => {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const length = Math.hypot(dx, dy, dz);
    if (length < 1e-4) return false;
    const ray = new Ray(
      { x: from.x, y: from.y, z: from.z },
      { x: dx / length, y: dy / length, z: dz / length },
    );
    const hit = world.castRay(
      ray,
      length,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (collider) => blocksDetection(collider),
    );
    return hit !== null && hit.timeOfImpact < length - ENDPOINT_EPSILON_M;
  };
}
