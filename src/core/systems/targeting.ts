import { FREQUENCY_CONFIG, type Vec3 } from '../config';
import {
  selectTarget,
  type RejectionReason,
  type TargetCandidate,
  type ValidationResult,
} from './frequency';

/**
 * Targeting + reticle states — SPEC 03 §4 / RF-101 (issue #4 part 4).
 *
 * Pure math and state resolution only: the caller (scene frame system)
 * supplies camera position/direction and candidate nodes each frame, and
 * writes the result into `targetingRuntime` (a module-level snapshot, no
 * per-frame React state). The reticle UI subscribes via `subscribeTargeting`,
 * which only fires on CHANGE — event-rate, never frame-rate.
 *
 * Zero three.js / React / Rapier imports (core stays leaf-level). Nodes are
 * described by the structural `TargetingNode` shape so the scene can pass
 * registry runtimes directly without core importing entities.
 */

// ---------------------------------------------------------------------------
// Reticle states (RF-101)
// ---------------------------------------------------------------------------

/**
 * Reticle state machine:
 * - `idle`: nothing inside the aim cone.
 * - `hovering`: a target is in the cone, in range, and valid for the
 *   current mode — ready to act.
 * - `locked-in-range`: same as hovering while the mode action is in
 *   progress on that target (channeling/casting; Part 5 drives the flag).
 * - `rejected`: a target is in the cone but the action would be rejected;
 *   `reason` says why (band mismatch / busy / out-of-range / locked
 *   Diapasón / …).
 */
export type ReticleState = 'idle' | 'hovering' | 'locked-in-range' | 'rejected';

// ---------------------------------------------------------------------------
// Node shape (structural, so entity runtimes satisfy it without imports)
// ---------------------------------------------------------------------------

/**
 * Minimal targeting candidate. Structurally satisfied by the frequency
 * node registry runtimes (`FrequencyNodeRuntime`); positions are world
 * space, distances in m.
 */
export interface TargetingNode {
  readonly id: string;
  readonly kind: 'emitter' | 'receiver';
  /** World-space node position. */
  readonly position: Vec3;
  /** Interaction range override in m (undefined = config default). */
  readonly range: number | undefined;
  /** Emitters: mechanism running. Receivers: unused. */
  active: boolean;
  /** Receivers: animation in flight. Emitters: unused. */
  busy: boolean;
}

// ---------------------------------------------------------------------------
// Pure geometry — aim cone (SPEC 03 §4: central raycast + angular tolerance)
// ---------------------------------------------------------------------------

/**
 * Angle (rad) between the aim direction and the direction from the camera
 * to the node. Returns `Infinity` for zero-length inputs (degenerate aim
 * ray or node sitting exactly on the camera), which never passes the cone.
 */
export function angularDistance(camPos: Vec3, aimDir: Vec3, nodePos: Vec3): number {
  const tx = nodePos[0] - camPos[0];
  const ty = nodePos[1] - camPos[1];
  const tz = nodePos[2] - camPos[2];
  const aimLen = Math.hypot(aimDir[0], aimDir[1], aimDir[2]);
  const toNodeLen = Math.hypot(tx, ty, tz);
  if (aimLen === 0 || toNodeLen === 0) return Infinity;
  const cos = (aimDir[0] * tx + aimDir[1] * ty + aimDir[2] * tz) / (aimLen * toNodeLen);
  return Math.acos(Math.min(1, Math.max(-1, cos)));
}

/** Cone test: candidate is inside when within `toleranceDeg` of center. */
export function isInCone(angularDistanceRad: number, toleranceDeg: number): boolean {
  return angularDistanceRad <= (toleranceDeg * Math.PI) / 180;
}

/** Range test in m. */
export function isInRange(distanceM: number, rangeM: number): boolean {
  return distanceM <= rangeM;
}

/**
 * Optional inputs injected by the scene layer (RF-057 / RF-057 LOS part):
 * - `playerPos`: Kael's capsule-center position — the RANGE test measures
 *   from here, while the aim cone stays camera-relative (aim ray from the
 *   camera center per D-04). Falls back to `camPos` when omitted.
 * - `hasLineOfSight`: pure predicate injected by the scene (Rapier raycast
 *   there, core stays DOM/Rapier-free). When provided, in-cone candidates
 *   failing it are excluded; defaults to always-visible in tests.
 */
export interface TargetingPickOptions {
  playerPos?: Vec3;
  hasLineOfSight?: (from: Vec3, to: Vec3) => boolean;
}

/**
 * Result of `pickBestTarget`: the winning pick (null when nothing valid)
 * plus whether in-cone candidates existed but ALL failed the line-of-sight
 * check — the scene turns that into a 'blocked' rejection instead of a
 * plain idle reticle.
 */
export interface TargetingPickResult {
  pick: TargetNodePick | null;
  losBlocked: boolean;
}

/**
 * Rank candidates and pick the current target: smallest angular distance to
 * the reticle center wins (SPEC 03 §4, §7 case 3 — overlapped emitters).
 * Nodes outside the cone are excluded first; ties fall to the first seen.
 * Range is measured from the PLAYER position (RF-057: alcance medido desde
 * Kael), and line of sight (when injected) filters out walled candidates
 * even when they are angularly best.
 */
export function pickBestTarget(
  nodes: Iterable<TargetingNode>,
  camPos: Vec3,
  aimDir: Vec3,
  toleranceDeg: number,
  options: TargetingPickOptions = {},
): TargetingPickResult {
  const rangeOrigin = options.playerPos ?? camPos;
  const candidates: TargetCandidate<TargetingNode>[] = [];
  for (const node of nodes) {
    const distance = angularDistance(camPos, aimDir, node.position);
    if (isInCone(distance, toleranceDeg)) candidates.push({ target: node, angularDistance: distance });
  }
  const visible = options.hasLineOfSight
    ? candidates.filter((candidate) => options.hasLineOfSight!(rangeOrigin, candidate.target.position))
    : candidates;
  if (visible.length === 0) {
    return { pick: null, losBlocked: candidates.length > 0 };
  }
  const best = selectTarget(visible);
  if (!best) return { pick: null, losBlocked: false };
  return {
    pick: {
      node: best,
      angularDistance: angularDistance(camPos, aimDir, best.position),
      distanceM: metricDistance(rangeOrigin, best.position),
    },
    losBlocked: false,
  };
}

/**
 * Winning node pick: the node, its angular distance (rad, ranking metric)
 * and its metric distance from the range origin (m, range test).
 */
export interface TargetNodePick {
  node: TargetingNode;
  angularDistance: number;
  distanceM: number;
}

/** Euclidean distance in m between two positions. */
export function metricDistance(a: Vec3, b: Vec3): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

/** Effective interaction range in m: node override, else config default. */
export function effectiveRange(node: TargetingNode): number {
  return node.range ?? FREQUENCY_CONFIG.absorb.range;
}

// ---------------------------------------------------------------------------
// Pure state resolution (RF-101)
// ---------------------------------------------------------------------------

/** Inputs for `resolveReticleState`. Validation carries the mode rules. */
export interface ReticleInput {
  /** Whether a candidate won the cone ranking this frame. */
  hasTarget: boolean;
  /** Whether the winning candidate is within its interaction range. */
  inRange: boolean;
  /** Mode-specific validation result (capture/inject rules). */
  validation: ValidationResult;
  /** Mode action in progress on this target (channeling/casting). */
  channeling: boolean;
}

/** Resulting reticle state + rejection reason (`null` unless rejected). */
export interface ReticleResolution {
  state: ReticleState;
  reason: RejectionReason | null;
}

/**
 * Resolve the RF-101 reticle state. Rejection reasons come verbatim from
 * the validation result (out-of-range included — SPEC 03 §3.2 checks range
 * first), so the reticle never contradicts the action system.
 */
export function resolveReticleState(input: ReticleInput): ReticleResolution {
  if (!input.hasTarget) return { state: 'idle', reason: null };
  if (!input.validation.ok) return { state: 'rejected', reason: input.validation.reason };
  if (input.channeling) return { state: 'locked-in-range', reason: null };
  return { state: 'hovering', reason: null };
}

// ---------------------------------------------------------------------------
// Runtime snapshot (module-level, mutated in place — no per-frame React)
// ---------------------------------------------------------------------------

/** Current targeting snapshot, read by the reticle and debug overlays. */
export interface TargetingSnapshot {
  /** Winning node id this frame; `null` when idle. */
  targetId: string | null;
  state: ReticleState;
  /** Rejection reason; `null` unless `state === 'rejected'`. */
  reason: RejectionReason | null;
  /** Primary band color of the target (SPEC 03 §4 band outline), `null` when idle. */
  bandColorHex: string | null;
  /**
   * Emitter frequency in Hz of the current target (RF-007 reticle readout),
   * `null` when idle or targeting a non-emitter.
   */
  hz: number | null;
}

/** Module-level snapshot written by the scene frame system each frame. */
export const targetingRuntime: TargetingSnapshot = {
  targetId: null,
  state: 'idle',
  reason: null,
  bandColorHex: null,
  hz: null,
};

type TargetingListener = (snapshot: TargetingSnapshot) => void;

const targetingListeners = new Set<TargetingListener>();

/**
 * Write the snapshot (mutated in place; zero allocation per frame). Returns
 * whether anything changed; listeners are notified ONLY on change, so
 * subscribers run at event rate, not frame rate. `bandColorHex` is the
 * target's primary band color — carried here so the UI needs no entity
 * imports (ui must not depend on scene/entities).
 */
export function updateTargetingSnapshot(
  targetId: string | null,
  state: ReticleState,
  reason: RejectionReason | null,
  bandColorHex: string | null,
  hz: number | null,
): boolean {
  const current = targetingRuntime;
  if (
    current.targetId === targetId &&
    current.state === state &&
    current.reason === reason &&
    current.bandColorHex === bandColorHex &&
    current.hz === hz
  ) {
    return false;
  }
  current.targetId = targetId;
  current.state = state;
  current.reason = reason;
  current.bandColorHex = bandColorHex;
  current.hz = hz;
  const copy: TargetingSnapshot = { targetId, state, reason, bandColorHex, hz };
  for (const listener of targetingListeners) listener(copy);
  return true;
}

/**
 * Subscribe to snapshot CHANGES. The listener receives a fresh copy (the
 * runtime object itself keeps mutating). Returns the unsubscribe function.
 */
export function subscribeTargeting(listener: TargetingListener): () => void {
  targetingListeners.add(listener);
  return () => targetingListeners.delete(listener);
}

/**
 * Current snapshot as a fresh copy. Subscribers must seed from this on
 * mount: updates are change-only, so a state written BEFORE the subscription
 * (e.g. the targeting system rejecting a target while the HUD was still
 * mounting) would otherwise never reach the new subscriber (part 9 fix).
 */
export function getTargetingSnapshot(): TargetingSnapshot {
  return { ...targetingRuntime };
}
