import type { WatcherFsmStateId } from './watcherFsm';

/**
 * Watcher detection-cone REGISTRY (E09 part 5, issue #10 — RF-065).
 *
 * The bridge between the Watcher entities (which OWN the detection state)
 * and the Schematic Vision cone layer (`scene/vision`), which must DRAW the
 * exact cone the detection computes ("el MISMO dato que la detección, nunca
 * una aproximación decorativa" — SPEC 04 §4).
 *
 * Contract (same-data guarantee):
 * - `angle`/`distance` MUST be read from `WATCHER_DETECTION_CONFIG` at
 *   registration (the entity passes them; never literals) — the same frozen
 *   constants `isInsideCone` uses, so the drawn slant/angle equal the
 *   detection boundary by construction.
 * - `state` is ONE mutable object owned by the entity and updated FRAME-SIDE
 *   from the very values fed to `evaluateDetection` (eye anchor + yaw from
 *   `WatcherAutomaton.onTick`) plus the FSM state id — no copy, no React
 *   state, no event traffic per frame.
 *
 * Plain module registry (same discipline as `detectionOccluders.ts`); core
 * imports nothing upward. Rendering is opt-in per scene: the scene mounts the
 * consumer component (`scene/vision/WatcherCones`), so an unmounted layer
 * costs the entities one plain-object write per frame and nothing else.
 */

/** Per-frame, mutable cone pose + FSM phase (written by the entity, read by Vision). */
export interface WatcherConeFrameState {
  /** Cone apex: the watcher eye anchor, world space (the LampHead bone Y). */
  eyeX: number;
  eyeY: number;
  eyeZ: number;
  /** Watcher yaw (rad): the cone opens along `(sin yaw, 0, cos yaw)`. */
  yaw: number;
  /** Current FSM phase — Vision maps it to the cone color. */
  state: WatcherFsmStateId;
  /**
   * Suspicion buildup 0..1 (issue #186): `confirmedS / hysteresisS` from the
   * SAME hysteresis accumulator the detection used — lets every cone
   * consumer (normal-vision lamp, Schematic fill) read the pre-confirm
   * grace-window ramp, not just the binary FSM phase.
   */
  suspicion: number;
}

/** What a Watcher registers on mount. */
export interface WatcherConeRegistration {
  /** Watcher id (debug/tests). */
  id: string;
  /** FULL cone angle (rad) — from `WATCHER_DETECTION_CONFIG.coneAngle`. */
  angle: number;
  /** Cone slant reach (m) — from `WATCHER_DETECTION_CONFIG.coneDistance`. */
  distance: number;
  /** The entity-owned mutable frame state (see interface docstring). */
  state: WatcherConeFrameState;
}

const registrations = new Map<string, WatcherConeRegistration>();
const listeners = new Set<() => void>();
/**
 * Cached snapshot array, invalidated on every registry change. Identity-stable
 * between changes so `useSyncExternalStore` consumers (scene/vision) can rely
 * on `Object.is` snapshot comparison without render loops.
 */
let snapshot: WatcherConeRegistration[] = [];

/** Registers one Watcher cone. Returns the unregister fn (effect cleanup). */
export function registerWatcherCone(registration: WatcherConeRegistration): () => void {
  registrations.set(registration.id, registration);
  snapshot = [...registrations.values()];
  for (const listener of listeners) listener();
  return () => {
    // Identity guard: a re-registered entry (same id, new state object) must
    // not be removed by a stale cleanup from an earlier registration.
    if (registrations.get(registration.id) === registration) {
      registrations.delete(registration.id);
    }
    snapshot = [...registrations.values()];
    for (const listener of listeners) listener();
  };
}

/**
 * Snapshot of the current registrations (Vision re-renders on mount/unmount
 * only). Identity-stable between registry changes (see `snapshot` above).
 */
export function getWatcherConeRegistrations(): WatcherConeRegistration[] {
  return snapshot;
}

/** Change notification (registration lifetime only — never per frame). */
export function subscribeWatcherCones(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Clears the registry (level teardown / tests). */
export function resetWatcherCones(): void {
  registrations.clear();
  snapshot = [];
  for (const listener of listeners) listener();
}

/** Test helper: number of registered cones. */
export function watcherConeCount(): number {
  return registrations.size;
}
