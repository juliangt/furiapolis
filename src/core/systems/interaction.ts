import { INTERACTION_CONFIG, type Vec3 } from '../config';
import { gameEvents } from '../events';

/**
 * Central interaction prompt system (RF-007 / RF-102, SPEC 06 §4, E07b
 * phase 5) — mirrors the targeting pattern (`systems/targeting.ts`):
 *
 * - A module-level registry of interactable candidates (id + display
 *   strings + world position), filled by the scene (`InteractionSystem`
 *   iterates it; entities register/unregister on mount/unmount).
 * - A per-frame pure-ish update (`updateInteraction`) that picks the
 *   winner: XZ-plane radius (SPEC 06 §4 "en planta") AND a front cone
 *   around the camera facing; closest to the camera forward direction
 *   wins. With hysteresis so the prompt does not flicker.
 * - A SINGLE owner of the `interact` press edge: the scene system feeds
 *   the held state in, the edge is latched here exactly once per press,
 *   and `consumeInteractEdge()` hands it out once — only while a prompt is
 *   active — so two interactables can never both react to the same press.
 * - A change-only snapshot (`interactionRuntime` + `subscribeInteraction`)
 *   consumed by the prompt UI at event rate, never frame rate.
 * - Bus signals: `interaction:hover-start/end` when the prompt appears or
 *   disappears, `interaction:activated` when the edge is consumed.
 *
 * Zero three.js / React / Rapier imports (core stays leaf-level). Pause
 * support (RF-137): the caller passes the GAME delta; with delta 0 the
 * hysteresis and the edge latch freeze, so no prompt switch and no
 * activation can happen while paused.
 */

// ---------------------------------------------------------------------------
// Candidates (registry)
// ---------------------------------------------------------------------------

/** One interactable candidate. Display strings come from core/config. */
export interface InteractionCandidate {
  readonly id: string;
  /** Display name for the prompt (player-facing, from `INTERACTION_STRINGS`). */
  readonly name: string;
  /** Action verb for the prompt (player-facing, from `INTERACTION_STRINGS`). */
  readonly action: string;
  /** World-space interactable position (radius uses XZ only). */
  readonly position: Vec3;
  /**
   * Optional XZ radius override (m). Defaults to `INTERACTION_CONFIG.radiusM`;
   * big consoles whose full-envelope collider keeps the player ~2.6 m from
   * the anchor (issue #90) opt into a wider radius instead of shrinking the
   * proxy back to a walk-through size.
   */
  readonly radiusM?: number;
  /**
   * Optional outline handle for the pulse reveal (SPEC 03 §3.4 effect ④,
   * issue #121): a ref-like `{ current }` holding the entity's outlineable
   * root object (a three.js `Object3D`, kept `unknown` here so core stays
   * three-free). When present, a released pulse inside the radius outlines
   * this interactable for `PULSE_CONFIG.revealDuration` (scene driver).
   */
  readonly outline?: { current: unknown };
}

const candidates = new Map<string, InteractionCandidate>();

/** Register an interactable candidate (entity mount). Idempotent per id. */
export function registerInteractable(candidate: InteractionCandidate): void {
  candidates.set(candidate.id, candidate);
}

/** Unregister an interactable candidate (entity unmount). */
export function unregisterInteractable(id: string): void {
  candidates.delete(id);
}

/** Current candidates (read-only iteration for the scene system). */
export function getInteractables(): readonly InteractionCandidate[] {
  return [...candidates.values()];
}

/** Test/teardown helper: clears the registry (also resets the runtime). */
export function resetInteraction(): void {
  candidates.clear();
  promptId = null;
  pendingId = null;
  pendingTimeS = 0;
  interactPrevHeld = false;
  interactEdgeLatched = false;
  const current = interactionRuntime;
  current.promptId = null;
  current.name = null;
  current.action = null;
}

// ---------------------------------------------------------------------------
// Pure geometry — XZ radius + front cone (SPEC 06 §4)
// ---------------------------------------------------------------------------

/** Squared XZ distance helper (no sqrt for the radius test). */
export function xzDistanceSq(px: number, pz: number, cx: number, cz: number): number {
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

/**
 * Angle (rad, 0..π) in the XZ plane between the projected camera forward
 * and the direction to the candidate. This is simultaneously the front-cone
 * test (player facing derived from the camera yaw — SPEC 06 §4) and the
 * ranking metric (winner = closest to the camera center direction).
 * Returns `Infinity` for degenerate inputs (never passes the cone).
 */
export function frontAngle(camForward: Vec3, playerX: number, playerZ: number, targetX: number, targetZ: number): number {
  const fx = camForward[0];
  const fz = camForward[2];
  const fLen = Math.hypot(fx, fz);
  const tx = targetX - playerX;
  const tz = targetZ - playerZ;
  const tLen = Math.hypot(tx, tz);
  if (fLen === 0 || tLen === 0) return Infinity;
  const cos = (fx * tx + fz * tz) / (fLen * tLen);
  return Math.acos(Math.min(1, Math.max(-1, cos)));
}

/** Radius test on the XZ ground plane (SPEC 06 §4 "en planta"). */
export function isWithinRadius(distanceSq: number, radiusM: number): boolean {
  return distanceSq <= radiusM * radiusM;
}

/** Cone test: candidate is inside when within `coneDeg` (half-angle) of forward. */
export function isWithinCone(angleRad: number, coneDeg: number): boolean {
  return angleRad <= (coneDeg * Math.PI) / 180;
}

// ---------------------------------------------------------------------------
// Frame update — selection + hysteresis + edge latch
// ---------------------------------------------------------------------------

/** Per-frame inputs injected by the scene system (`scene/InteractionSystem`). */
export interface InteractionUpdateOptions {
  /** Player XZ position (radius origin, RF-057 convention). */
  playerX: number;
  playerZ: number;
  /** Camera forward direction (cone + ranking; XZ-projected internally). */
  camForward: Vec3;
  /** Current `isActionHeld('interact')` poll (edge detection happens here). */
  interactHeld: boolean;
  /** GAME delta in s (RF-137): 0 while paused — freezes hysteresis + edge. */
  gameDeltaS: number;
}

/**
 * Current prompt id (module-level selection state). `pendingId/pendingTimeS`
 * carry the hysteresis grace; `interactPrevHeld/interactEdgeLatched` own the
 * single E edge.
 */
let promptId: string | null = null;
let pendingId: string | null = null;
let pendingTimeS = 0;
let interactPrevHeld = false;
let interactEdgeLatched = false;

/**
 * Pick the frame winner among registered candidates: XZ radius AND front
 * cone filter, smallest front angle wins (ties fall to the first seen).
 */
export function selectCandidate(
  list: Iterable<InteractionCandidate>,
  playerX: number,
  playerZ: number,
  camForward: Vec3,
): InteractionCandidate | null {
  let best: InteractionCandidate | null = null;
  let bestAngle = Infinity;
  for (const candidate of list) {
    const distanceSq = xzDistanceSq(playerX, playerZ, candidate.position[0], candidate.position[2]);
    if (!isWithinRadius(distanceSq, candidate.radiusM ?? INTERACTION_CONFIG.radiusM)) continue;
    const angle = frontAngle(camForward, playerX, playerZ, candidate.position[0], candidate.position[2]);
    if (!isWithinCone(angle, INTERACTION_CONFIG.frontConeDeg)) continue;
    if (angle < bestAngle) {
      best = candidate;
      bestAngle = angle;
    }
  }
  return best;
}

/**
 * Advance the interaction state one frame. Writes the snapshot (change-only
 * notification), emits `interaction:hover-start/end` on transitions, and
 * latches the `interact` press edge (exactly once per press; the latch and
 * the hysteresis both freeze when `gameDeltaS` is 0, i.e. while paused).
 */
export function updateInteraction(options: InteractionUpdateOptions): void {
  const paused = options.gameDeltaS === 0;

  // --- Selection + hysteresis (frozen while paused) -----------------------
  const winner = selectCandidate(
    candidates.values(),
    options.playerX,
    options.playerZ,
    options.camForward,
  );

  if (!paused) {
    // Hysteresis (SPEC 06 §4 anti-flicker): the winner (or "none") must
    // persist `hysteresisS` before the shown prompt changes; during the
    // grace the previous prompt stays. Applied symmetrically to switching
    // AND clearing so brushing past a doorway never flickers the prompt.
    const winnerId = winner?.id ?? null;
    if (winnerId === promptId) {
      pendingId = null;
      pendingTimeS = 0;
    } else if (winnerId === pendingId) {
      pendingTimeS += options.gameDeltaS;
      if (pendingTimeS >= INTERACTION_CONFIG.hysteresisS) {
        pendingId = null;
        pendingTimeS = 0;
        setPrompt(winnerId);
      }
    } else {
      pendingId = winnerId;
      pendingTimeS = 0;
    }
  }

  // --- Single-owner E edge (frozen while paused) --------------------------
  const pressed = options.interactHeld && !interactPrevHeld;
  if (!paused) {
    interactPrevHeld = options.interactHeld;
    if (pressed) interactEdgeLatched = true;
  }
}

/**
 * Consume the single interact press edge: returns true EXACTLY ONCE per
 * press and only while a prompt is active; the latch is always cleared, so
 * a press with no active prompt is discarded. On success emits
 * `interaction:activated` (the bus is how entities like CalibrationStation
 * react without polling input themselves).
 */
export function consumeInteractEdge(): boolean {
  const latched = interactEdgeLatched;
  interactEdgeLatched = false;
  if (!latched || promptId === null) return false;
  gameEvents.emit('interaction:activated', { nodeId: promptId });
  return true;
}

// ---------------------------------------------------------------------------
// Snapshot (module-level, change-only subscription)
// ---------------------------------------------------------------------------

/** Current interaction snapshot, read by the prompt UI. */
export interface InteractionSnapshot {
  /** Prompted candidate id, `null` when no prompt is shown. */
  promptId: string | null;
  /** Display name + action of the prompted candidate (null when idle). */
  name: string | null;
  action: string | null;
}

/** Module-level snapshot written by the frame update each frame. */
export const interactionRuntime: InteractionSnapshot = {
  promptId: null,
  name: null,
  action: null,
};

type InteractionListener = (snapshot: InteractionSnapshot) => void;

const interactionListeners = new Set<InteractionListener>();

/** Apply a prompt change to the snapshot and notify (change-only). */
function setPrompt(id: string | null): void {
  const previousId = promptId;
  promptId = id;
  const current = interactionRuntime;
  const candidate = id === null ? undefined : candidates.get(id);
  current.promptId = id;
  current.name = candidate?.name ?? null;
  current.action = candidate?.action ?? null;
  const copy: InteractionSnapshot = { promptId: id, name: current.name, action: current.action };
  for (const listener of interactionListeners) listener(copy);
  if (previousId !== id) {
    if (previousId !== null) gameEvents.emit('interaction:hover-end', { nodeId: previousId });
    if (id !== null) gameEvents.emit('interaction:hover-start', { nodeId: id });
  }
}

/**
 * Subscribe to snapshot CHANGES. The listener receives a fresh copy (the
 * runtime object itself keeps mutating). Returns the unsubscribe function.
 */
export function subscribeInteraction(listener: InteractionListener): () => void {
  interactionListeners.add(listener);
  return () => interactionListeners.delete(listener);
}

/**
 * Current snapshot as a fresh copy. Subscribers must seed from this on
 * mount: updates are change-only, so a prompt written BEFORE the
 * subscription would otherwise never reach the new subscriber.
 */
export function getInteractionSnapshot(): InteractionSnapshot {
  return { ...interactionRuntime };
}

/**
 * The candidate currently SELECTED behind the shown prompt (issue #163
 * interaction magnet): its world position feeds the player's magnet
 * auto-alignment. `null` when no prompt is active or the id is stale (an
 * unregistered candidate during teardown). Frame-rate safe: plain getter
 * over module state, no allocation.
 */
export function getSelectedCandidate(): InteractionCandidate | null {
  if (promptId === null) return null;
  return candidates.get(promptId) ?? null;
}
