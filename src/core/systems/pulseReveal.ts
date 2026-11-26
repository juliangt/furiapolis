/**
 * Pulse reveal — effect ④ of the Resonance Pulse (SPEC 03 §3.4, issue #121):
 * a released pulse reveals the outline of the interactable mechanisms inside
 * the pulse radius for 1.5 s (game clock), then fades.
 *
 * Two halves, same discipline as `watcherCones.ts` / `interaction.ts`:
 *
 * - PURE timing math (`selectPulseRevealHits`, `pulseRevealIntensityAt`,
 *   tracker advance) — injectable `dt`, no timers, unit-tested.
 * - A module-level SINGLETON tracker + frame-intensity map: the scene writer
 *   (`scene/PulseReveal`) calls `notifyPulseReveal` on `pulse:released` and
 *   `tickPulseReveal` once per frame with the GAME delta (RF-137), and the
 *   outline renderer reads per-id intensities. No React state anywhere.
 *
 * The candidate list (id + world position + optional outline handle) comes
 * from the interaction registry (`interaction.ts`) — the SAME registry the
 * prompt system uses, so what gets outlined is exactly what is interactable,
 * never a parallel approximation.
 *
 * Zero three.js / React / Rapier imports (core stays leaf-level).
 */

import type { Vec3 } from '../config';

/** Minimal candidate source the selection needs (from the interaction registry). */
export interface PulseRevealCandidate {
  readonly id: string;
  /** World-space position (radius uses XZ only — RF-057 convention). */
  readonly position: Vec3;
}

/** Pulse event payload shape (mirrors `pulse:released`). */
export interface PulseRevealOrigin {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Reveal window per id: seconds since the pulse that hit it. */
export interface PulseRevealTracker {
  /** id → elapsed seconds since that id's revealing pulse. */
  readonly elapsed: Map<string, number>;
}

/** Create an empty tracker (no active reveals). */
export function createPulseRevealTracker(): PulseRevealTracker {
  return { elapsed: new Map<string, number>() };
}

/**
 * Pure radius selection: candidates whose XZ distance to `origin` is within
 * `radius` (same ground-plane semantics as the interaction radius, RF-057).
 */
export function selectPulseRevealHits(
  origin: PulseRevealOrigin,
  radius: number,
  candidates: readonly PulseRevealCandidate[],
): string[] {
  const radiusSq = radius * radius;
  const hits: string[] = [];
  for (const candidate of candidates) {
    const dx = candidate.position[0] - origin.x;
    const dz = candidate.position[2] - origin.z;
    if (dx * dx + dz * dz <= radiusSq) hits.push(candidate.id);
  }
  return hits;
}

/**
 * Latch a pulse's hits: every hit id restarts its window at 0 (a second
 * pulse re-reveals — the freshest pulse wins). Non-hit ids keep running.
 */
export function beginPulseReveal(tracker: PulseRevealTracker, hitIds: readonly string[]): void {
  for (const id of hitIds) tracker.elapsed.set(id, 0);
}

/** Advance every active window by `dt` seconds (injectable, game time). */
export function advancePulseReveal(tracker: PulseRevealTracker, dt: number): void {
  for (const [id, elapsed] of tracker.elapsed) {
    tracker.elapsed.set(id, elapsed + dt);
  }
}

/**
 * Intensity (0..1) at `elapsed` seconds into the window: FULL for
 * `holdS` (the spec's 1.5 s reveal), then a linear fade over `fadeS`.
 */
export function pulseRevealIntensityAt(elapsed: number, holdS: number, fadeS: number): number {
  if (elapsed <= 0) return elapsed < 0 ? 0 : 1;
  if (elapsed <= holdS) return 1;
  if (elapsed >= holdS + fadeS) return 0;
  return 1 - (elapsed - holdS) / fadeS;
}

/** True while the window still shows anything (hold or fade tail). */
export function isPulseRevealActive(elapsed: number, holdS: number, fadeS: number): boolean {
  return pulseRevealIntensityAt(elapsed, holdS, fadeS) > 0;
}

/** Drop expired windows (housekeeping; keeps the map bounded). */
export function prunePulseReveal(tracker: PulseRevealTracker, holdS: number, fadeS: number): void {
  for (const [id, elapsed] of tracker.elapsed) {
    if (!isPulseRevealActive(elapsed, holdS, fadeS)) tracker.elapsed.delete(id);
  }
}

// ---------------------------------------------------------------------------
// Module-level singleton (frame data, like the other core runtimes)
// ---------------------------------------------------------------------------

const tracker = createPulseRevealTracker();
/** Intensities computed by this frame's `tickPulseReveal` (id → 0..1). */
const frameIntensity = new Map<string, number>();

/**
 * React to a `pulse:released`: select the hits against the CURRENT
 * candidates and restart their windows. Called by the scene writer.
 */
export function notifyPulseReveal(
  origin: PulseRevealOrigin,
  radius: number,
  candidates: readonly PulseRevealCandidate[],
): string[] {
  const hits = selectPulseRevealHits(origin, radius, candidates);
  beginPulseReveal(tracker, hits);
  return hits;
}

/**
 * One frame of game time: advance, prune, and rebuild the frame-intensity
 * map. Called ONCE per frame by the scene driver with the GAME delta.
 */
export function tickPulseReveal(dt: number, holdS: number, fadeS: number): void {
  advancePulseReveal(tracker, dt);
  prunePulseReveal(tracker, holdS, fadeS);
  frameIntensity.clear();
  for (const [id, elapsed] of tracker.elapsed) {
    frameIntensity.set(id, pulseRevealIntensityAt(elapsed, holdS, fadeS));
  }
}

/** This frame's reveal intensity for `id` (0 = not revealed). */
export function getPulseRevealIntensity(id: string): number {
  return frameIntensity.get(id) ?? 0;
}

/** Ids revealed this frame (driver convenience; intensity > 0). */
export function getRevealedIds(): string[] {
  return [...frameIntensity.keys()];
}

/** Clears the singleton (level teardown / tests). */
export function resetPulseReveal(): void {
  tracker.elapsed.clear();
  frameIntensity.clear();
}

/** Test helper: number of tracked windows (active or fading). */
export function pulseRevealWindowCount(): number {
  return tracker.elapsed.size;
}
