import {
  WATCHER_DETECTION_CONFIG,
  type LightFocusParams,
} from '@/core/config';
import type { Vec3Like } from './volumeShapes';

/**
 * Stealth detection model D-17 (SPEC 07 §0.1, E09 part 0 prototype / issue
 * #10): a Watcher detects Juan only when ALL THREE conditions hold —
 *
 * 1. CONE: Juan is inside the watcher's 60° × 20 m vision cone.
 * 2. LINE OF SIGHT: no collider blocks the rays from the watcher's eye to
 *    the player CAPSULE (E09 part 3: representative sample points — center +
 *    head; sight passes if ANY sample is unobstructed, so a knee-high
 *    occluder cannot hide a standing Juan).
 * 3. ILLUMINATED: Juan is lit by at least one ACTIVE zone focus (reflector,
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
 * geometry (any DETECTION OCCLUDER — static level geometry plus explicitly
 * registered dynamic occluders — excluding the entities involved). A shared
 * scene-side implementation lives in `entities/detectionOcclusion.ts`; the
 * semantics live in `core/systems/detectionOccluders.ts`.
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
 * E09 part 3 — vertical sample points on the player capsule. `target` is the
 * capsule CENTER; each offset in `offsetsM` (from `capsuleSampleOffsetsM`)
 * lifts one sample. The eye ray is cast per sample so partial-height
 * occluders behave per SPEC 07 §0.1: only geometry tall enough to cover
 * EVERY sample hides the capsule.
 */
export function capsuleSamplePoints(
  center: Vec3Like,
  offsetsM: readonly number[],
): { x: number; y: number; z: number }[] {
  return offsetsM.map((dy) => ({ x: center.x, y: center.y + dy, z: center.z }));
}

/**
 * Condition 2 — capsule-aware line of sight: UNOBSTRUCTED if ANY capsule
 * sample point has a clear ray from the eye (shortest path wins — a wall
 * covering the center but not the head does not hide a standing Juan).
 */
export function hasCapsuleLineOfSight(
  eye: Vec3Like,
  targetCenter: Vec3Like,
  offsetsM: readonly number[],
  isBlocked: OcclusionQuery,
): boolean {
  const samples = capsuleSamplePoints(targetCenter, offsetsM);
  return samples.some((sample) => !isBlocked(eye, sample));
}

/**
 * Condition 2 (point variant) — line of sight to a single point through the
 * injected occlusion query. Used for focus→target rays (condition 3).
 */
export function hasLineOfSight(eye: Vec3Like, target: Vec3Like, isBlocked: OcclusionQuery): boolean {
  return !isBlocked(eye, target);
}

/**
 * Condition 3 — is `target` inside at least one ACTIVE focus volume with
 * clear line from that focus to the target? A dark spot protects Juan even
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
  /** Condition 2: clear line of sight eye → capsule (any sample point). */
  lineOfSight: boolean;
  /** Condition 3: target lit by at least one active zone focus. */
  illuminated: boolean;
  /** All three conditions hold right now (pre-hysteresis). */
  conditionsMet: boolean;
}

/** Tunables of one detection evaluation (all defaulted from config). */
export interface DetectionParams {
  /** FULL cone angle (rad). */
  coneAngle?: number;
  /** Cone slant reach (m). */
  coneDistance?: number;
  /** Capsule sample offsets from the capsule center (m). */
  capsuleSampleOffsetsM?: readonly number[];
}

export const DEFAULT_DETECTION_PARAMS: Required<DetectionParams> = {
  coneAngle: WATCHER_DETECTION_CONFIG.coneAngle,
  coneDistance: WATCHER_DETECTION_CONFIG.coneDistance,
  capsuleSampleOffsetsM: WATCHER_DETECTION_CONFIG.capsuleSampleOffsetsM,
};

/**
 * Full three-condition evaluation for one frame. `eye` is the watcher eye
 * anchor; `forward` the watcher's vision direction (unit); `target` the
 * player capsule CENTER (samples are derived from it — E09 part 3).
 */
export function evaluateDetection(
  eye: Vec3Like,
  forward: Vec3Like,
  target: Vec3Like,
  foci: readonly LightFocusParams[],
  isBlocked: OcclusionQuery,
  params: DetectionParams = {},
): DetectionEval {
  const p: Required<DetectionParams> = {
    coneAngle: params.coneAngle ?? DEFAULT_DETECTION_PARAMS.coneAngle,
    coneDistance: params.coneDistance ?? DEFAULT_DETECTION_PARAMS.coneDistance,
    capsuleSampleOffsetsM: params.capsuleSampleOffsetsM ?? DEFAULT_DETECTION_PARAMS.capsuleSampleOffsetsM,
  };
  const inCone = isInsideCone(eye, forward, target, p.coneAngle, p.coneDistance);
  const lineOfSight = inCone
    ? hasCapsuleLineOfSight(eye, target, p.capsuleSampleOffsetsM, isBlocked)
    : false;
  const illuminated = inCone && lineOfSight ? isIlluminated(target, foci, isBlocked) : false;
  const conditionsMet = inCone && lineOfSight && illuminated;
  return { inCone, lineOfSight, illuminated, conditionsMet };
}

/**
 * Mutable-per-frame accumulator state of the detection hysteresis. The
 * caller owns one instance (in a ref) and passes it back every frame; the
 * step function is pure (returns a new object).
 */
export interface HysteresisState {
  /** Seconds the conditions have held continuously (confirm accumulator). */
  confirmedS: number;
  /** Seconds since the conditions first dropped while confirmed (release accumulator). */
  lostS: number;
}

/** Fresh hysteresis accumulator. */
export function createHysteresisState(): HysteresisState {
  return { confirmedS: 0, lostS: 0 };
}

/**
 * Detection hysteresis, edge-stable (SPEC 07 §1 + E09 part 3):
 *
 * - CONFIRM: the three conditions must hold CONTINUOUSLY for `hysteresisS`
 *   before `detected` flips true (no flicker on cone borders — mandatory
 *   per plan risk).
 * - RELEASE (part 3): once confirmed, `detected` holds for
 *   `releaseGraceS` after the conditions first drop, so a single frame
 *   grazing out of the cone border does not flicker the confirmed state;
 *   only after the full grace (or while not yet confirmed) does the
 *   accumulator reset and require the full confirm time again.
 *
 * Pure: returns a new state; the caller stores it in a ref.
 */
export function stepDetectionHysteresis(
  state: HysteresisState,
  conditionsMet: boolean,
  deltaS: number,
  hysteresisS: number,
  releaseGraceS = 0,
): { state: HysteresisState; detected: boolean } {
  if (conditionsMet) {
    const confirmed = state.confirmedS + deltaS;
    return {
      state: { confirmedS: confirmed, lostS: 0 },
      detected: confirmed >= hysteresisS,
    };
  }
  const wasDetected = state.confirmedS >= hysteresisS;
  if (wasDetected && state.lostS + deltaS <= releaseGraceS) {
    // Inside the release grace: hold the confirmation.
    return {
      state: { confirmedS: state.confirmedS, lostS: state.lostS + deltaS },
      detected: true,
    };
  }
  return { state: createHysteresisState(), detected: false };
}
