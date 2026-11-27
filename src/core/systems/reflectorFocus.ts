import type { LightFocusParams } from '@/core/config';
import type { Vec3Like } from './volumeShapes';

/**
 * Reflector light-focus REGISTRY (E13 part 2, issue #14 — D-17 / SPEC 04).
 *
 * A `ShadowCaster` (SPEC 02 §2 family) is a REAL light source per the D-17
 * model: its lit volume is a detection condition-3 focus (`LightFocusParams`)
 * AND the volume Vision draws. This registry is the bridge between the
 * reflector entities (which OWN the live aim) and the two consumers:
 *
 * - DETECTION: `collectIlluminationFoci` merges the scene's static foci with
 *   the registered reflector foci, so a Watcher's `isIlluminated` test treats
 *   the reflector as the zone focus — geometry standing between the reflector
 *   and the player casts a REAL shadow that fails condition 3 (the raycast
 *   from the focus is blocked). This closes the loop promised since E09:
 *   shadows break detection, not just rendering.
 * - VISION: `scene/vision/ReflectorVolumes` draws the exact lit volume
 *   (RF-065 — the drawn cone IS the computed volume; the registration reads
 *   its mutable `focus` object every frame, so the drawing tracks the rotor).
 *
 * Contract (same discipline as `watcherCones.ts`):
 * - the registered `focus` is ONE mutable object owned by the entity, whose
 *   `origin`/`direction`/`active` are updated FRAME-SIDE from the very values
 *   the detection consumes — no copy, no React state, no per-frame events;
 * - `angle`/`distance` are mount-time level data and never change.
 *
 * Plain module registry; core imports nothing upward. Rendering is opt-in:
 * scenes without reflectors carry zero cost, and consumers subscribe only on
 * registration lifetime changes.
 */

/** What a ShadowCaster registers on mount. */
export interface ReflectorFocusRegistration {
  /** Reflector id (debug/tests). */
  id: string;
  /**
   * The entity-owned mutable focus params (live aim). `angle`/`distance` are
   * mount-time constants; `origin`/`direction`/`active` are mutated per frame
   * by the entity (read by detection + Vision).
   */
  focus: LightFocusParams;
}

const registrations = new Map<string, ReflectorFocusRegistration>();
const listeners = new Set<() => void>();
/**
 * Cached snapshot array, invalidated on every registry change. Identity-stable
 * between changes so `useSyncExternalStore` consumers (scene/vision) can rely
 * on `Object.is` snapshot comparison without render loops.
 */
let snapshot: ReflectorFocusRegistration[] = [];

function notify(): void {
  snapshot = [...registrations.values()];
  for (const listener of listeners) listener();
}

/** Registers one reflector focus. Returns the unregister fn (effect cleanup). */
export function registerReflectorFocus(registration: ReflectorFocusRegistration): () => void {
  registrations.set(registration.id, registration);
  notify();
  return () => {
    // Identity guard: a re-registered entry (same id, new object) must not be
    // removed by a stale cleanup from an earlier registration.
    if (registrations.get(registration.id) === registration) {
      registrations.delete(registration.id);
    }
    notify();
  };
}

/**
 * Snapshot of the current registrations (Vision re-renders on mount/unmount
 * only). Identity-stable between registry changes (see `snapshot` above).
 */
export function getReflectorFocusRegistrations(): ReflectorFocusRegistration[] {
  return snapshot;
}

/** Per-id lookup (PUZ-05-A reads the live aim from the registration). */
export function getReflectorFocus(id: string): ReflectorFocusRegistration | null {
  return registrations.get(id) ?? null;
}

/** Change notification (registration lifetime only — never per frame). */
export function subscribeReflectorFoci(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Clears the registry (level teardown / tests). */
export function resetReflectorFoci(): void {
  registrations.clear();
  snapshot = [];
  for (const listener of listeners) listener();
}

/** Test helper: number of registered reflector foci. */
export function reflectorFocusCount(): number {
  return registrations.size;
}

/**
 * Detection condition-3 input builder: writes the scene's STATIC foci plus
 * every registered reflector focus into `out` (reused, length-reset — no
 * per-frame allocation) and returns it. The Watcher entity calls this once
 * per frame with a ref-owned scratch array and feeds the result to
 * `evaluateDetection` — a reflector then behaves exactly like any other zone
 * focus (D-17: a light source with line of sight).
 */
export function collectIlluminationFoci(
  staticFoci: readonly LightFocusParams[],
  out: LightFocusParams[],
): LightFocusParams[] {
  out.length = 0;
  for (const focus of staticFoci) out.push(focus);
  for (const registration of snapshot) out.push(registration.focus);
  return out;
}

/**
 * Shadow-budget proximity rule (SPEC 09 §N5, E13 part 7): a reflector's
 * spotlight only PAYS A SHADOW MAP within `radiusM` of the camera (default
 * 40 m — distant reflectors still light and still feed detection, they just
 * stop casting shadows). Pure so the budget is unit-testable; ShadowCaster
 * applies the result per frame as a plain `light.castShadow` property write
 * (no React state).
 */
export function reflectorCastsShadow(
  origin: readonly [number, number, number],
  camera: Vec3Like,
  radiusM: number,
): boolean {
  const dx = camera.x - origin[0];
  const dy = camera.y - origin[1];
  const dz = camera.z - origin[2];
  return dx * dx + dy * dy + dz * dz <= radiusM * radiusM;
}

/**
 * Full shadow-budget gate (issue #194): the proximity rule above AND the
 * active quality preset's `shadows` toggle. A reflector never pays a shadow
 * map on the `low` quality preset, even inside the camera radius. Pure so
 * ShadowCaster applies the result per frame as a plain property write.
 */
export function reflectorShadowBudget(
  origin: readonly [number, number, number],
  camera: Vec3Like,
  radiusM: number,
  shadowsEnabled: boolean,
): boolean {
  return shadowsEnabled && reflectorCastsShadow(origin, camera, radiusM);
}

/**
 * Shadow-map resolution budget (issue #194): the preset's `shadowMapSize`
 * capped at 1024 px — reflectors are one of several shadow lights in a view,
 * so they never consume a whole 2048 map. Pure.
 */
export function reflectorShadowMapSize(presetShadowMapSize: number, cap = 1024): number {
  return Math.min(Math.max(0, presetShadowMapSize), cap);
}

/**
 * Rotor step (pure): advances the aim yaw while the reflector is GOVERNED
 * (a receiver injection is in effect — receiver-controlled rotor, same
 * governance discipline as the crane rotors). Yaw wraps into [-π, π) so the
 * value stays stable for comparisons and telemetry.
 */
export function stepReflectorRotor(
  yawRad: number,
  deltaS: number,
  angularSpeedRadS: number,
  governed: boolean,
): number {
  if (!governed || deltaS === 0) return yawRad;
  const next = yawRad + angularSpeedRadS * deltaS;
  const wrapped = ((next + Math.PI) % (2 * Math.PI)) - Math.PI;
  return wrapped === -Math.PI ? Math.PI : wrapped;
}

/**
 * Aim direction (pure, unit length) from the rotor yaw and the FIXED pitch
 * below horizontal (positive pitch = aiming down): yaw 0 opens toward +Z,
 * matching the watcher cone convention (`(sin yaw, 0, cos yaw)` with a
 * vertical drop). This is the exact vector written into the registered
 * `focus.direction` and aimed at the spotlight target.
 */
export function reflectorAimDirection(
  yawRad: number,
  pitchDownRad: number,
): [number, number, number] {
  const cosPitch = Math.cos(pitchDownRad);
  return [Math.sin(yawRad) * cosPitch, -Math.sin(pitchDownRad), Math.cos(yawRad) * cosPitch];
}

/**
 * Test helper: whether the point `target` is currently lit by the registered
 * reflector `id` (inside its focus cone, ignoring occlusion). Thin pure
 * wrapper used by tests to assert the live-aim contract.
 */
export function reflectorCoversPoint(id: string, target: Vec3Like): boolean {
  const registration = registrations.get(id);
  if (!registration || !registration.focus.active) return false;
  const focus = registration.focus;
  const dx = target.x - focus.origin[0];
  const dy = target.y - focus.origin[1];
  const dz = target.z - focus.origin[2];
  const lengthSq = dx * dx + dy * dy + dz * dz;
  if (lengthSq === 0) return true;
  if (lengthSq > focus.distance * focus.distance) return false;
  const length = Math.sqrt(lengthSq);
  const dot =
    (dx * focus.direction[0] + dy * focus.direction[1] + dz * focus.direction[2]) / length;
  return dot >= Math.cos(focus.angle / 2);
}
