import {
  WATCHER_DETECTION_CONFIG,
  type LightFocusParams,
} from '@/core/config';
import type { Vec3Like } from './volumeShapes';

/**
 * Stealth detection model D-17 (SPEC 07 §0.1, E09 part 0 prototype / issue
 * #10): a Watcher detects Kael only when ALL THREE conditions hold —
 *
 * 1. CONE: Kael is inside the watcher's 60° × 20 m vision cone.
 * 2. LINE OF SIGHT: no collider blocks the ray from the watcher's eye to the
 *    target.
 * 3. ILLUMINATED: Kael is lit by at least one ACTIVE zone focus (reflector,
 *    turret...) with clear line of sight from that focus. A dark corridor
 *    makes him invisible even inside the cone.
 *
 * Pure math only: raycasting is injected as a callback, so this module stays
 * free of Rapier/scene imports (core never imports upward) and is directly
 * unit-testable. The schematic vision cone and the detection read the SAME
 * parameters (RF-065: what is drawn is what is computed).
 */

/**
 * Callback that reports whether a segment `from → to` is blocked by scene
 * geometry (any collider, excluding the entities involved). Implemented at
 * scene level with a Rapier raycast.
 */
export type OcclusionQuery = (from: Vec3Like, to: Vec3Like) => boolean;

/**
 * Condition 1 — is `target` inside the cone `origin` + `direction` (full
 * angle `angle`, slant reach `distance`)? Distance is measured to the slant
 * (eye → target), matching the RevealCone geometry (RF-065).
 */
export function isInsideCone(
  origin: Vec3Like,
  direction: Vec3Like,
  target: Vec3Like,
  angle: number,
  distance: number,
): boolean {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dz = target.z - origin.z;
  const lengthSq = dx * dx + dy * dy + dz * dz;
  if (lengthSq === 0) return true; // exactly at the eye
  if (lengthSq > distance * distance) return false; // beyond reach
  const length = Math.sqrt(lengthSq);
  const dot = (dx * direction.x + dy * direction.y + dz * direction.z) / length;
  return dot >= Math.cos(angle / 2);
}

/**
 * Condition 2 — line of sight from `eye` to `target` through the injected
 * occlusion query (scene raycast). Symmetric segment: the cast is eye → target.
 */
export function hasLineOfSight(eye: Vec3Like, target: Vec3Like, isBlocked: OcclusionQuery): boolean {
  return !isBlocked(eye, target);
}

/**
 * Condition 3 — is `target` inside at least one ACTIVE focus volume with
 * clear line from that focus to the target? A dark spot protects Kael even
 * inside the watcher's cone (SPEC 07 §0.1: turning a reflector creates
 * shadow "in front of" a watcher). One occlusion query per active focus.
 */
export function isIlluminated(
  target: Vec3Like,
  foci: readonly LightFocusParams[],
  isBlocked: OcclusionQuery,
): boolean {
  return foci.some((focus) => {
    if (!focus.active) return false;
    const origin = { x: focus.origin[0], y: focus.origin[1], z: focus.origin[2] };
    const direction = { x: focus.direction[0], y: focus.direction[1], z: focus.direction[2] };
    if (!isInsideCone(origin, direction, target, focus.angle, focus.distance)) return false;
    return !isBlocked(origin, target);
  });
}

/** Result of one detection evaluation (per frame; mutated in place upstream). */
export interface DetectionEval {
  /** Condition 1: target inside the vision cone. */
  inCone: boolean;
  /** Condition 2: clear line of sight eye → target. */
  lineOfSight: boolean;
  /** Condition 3: target lit by at least one active zone focus. */
  illuminated: boolean;
  /** All three conditions hold right now (pre-hysteresis). */
  conditionsMet: boolean;
}

/**
 * Full three-condition evaluation for one frame. `eye` is the watcher eye
 * anchor; `forward` the watcher's vision direction (unit); `target` the
 * player capsule center.
 */
export function evaluateDetection(
  eye: Vec3Like,
  forward: Vec3Like,
  target: Vec3Like,
  foci: readonly LightFocusParams[],
  isBlocked: OcclusionQuery,
  params: { coneAngle: number; coneDistance: number } = {
    coneAngle: WATCHER_DETECTION_CONFIG.coneAngle,
    coneDistance: WATCHER_DETECTION_CONFIG.coneDistance,
  },
): DetectionEval {
  const inCone = isInsideCone(eye, forward, target, params.coneAngle, params.coneDistance);
  const lineOfSight = inCone ? hasLineOfSight(eye, target, isBlocked) : false;
  const illuminated = inCone && lineOfSight ? isIlluminated(target, foci, isBlocked) : false;
  const conditionsMet = inCone && lineOfSight && illuminated;
  return { inCone, lineOfSight, illuminated, conditionsMet };
}

/**
 * Detection hysteresis (SPEC 07 §1): the three conditions must hold
 * CONTINUOUSLY for `hysteresisS` before `detected` flips true (no flicker on
 * cone borders — mandatory per plan risk), and a single frame without them
 * drops it. Pure accumulator: the caller keeps `elapsed` in a ref.
 *
 * @param elapsedS  time already accumulated (s; carries across frames)
 * @param conditionsMet  this frame's three-condition result
 * @param deltaS  frame time (s)
 * @param hysteresisS  confirm threshold (s)
 * @returns `{ elapsedS, detected }`
 */
export function stepDetectionHysteresis(
  elapsedS: number,
  conditionsMet: boolean,
  deltaS: number,
  hysteresisS: number,
): { elapsedS: number; detected: boolean } {
  const elapsed = conditionsMet ? elapsedS + deltaS : 0;
  return { elapsedS: elapsed, detected: elapsed >= hysteresisS };
}
