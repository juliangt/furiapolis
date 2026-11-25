import { BOSS_CONFIG } from '@/core/config';

/**
 * Shared frame-mutable runtime for the boss RING MOTION extras (E16 part 4,
 * issue #17 — SPEC 08 §3 / §6).
 *
 * Two concerns, both written per frame by their owner and read by consumers
 * in the SAME frame (module singleton, zero allocation — the AGENTS.md #1
 * pattern: never React state, frame data lives in mutable refs/objects):
 *
 * - TILT (F2 "La Guardia de Cristal"): the `TiltConductor` in
 *   `MolochPhase2.tsx` owns `tilt` — one ring-tilt attack firing plays a
 *   full sinusoidal cycle (0 → ±12° → 0, period from `BOSS_CONFIG.phase2`
 *   tilt) about a horizontal axis through the arena center. Every
 *   `RingWalkway` reads it each tick and composes
 *   `tiltQuat × spinQuat` into its kinematic rotation, so walkable
 *   geometry CHANGES with the tilt (real cover vs. the core lasers — the
 *   beams stop on the tilted decks).
 *
 * - SPIN ANGLES: each `RingWalkway` publishes its current spin angle under
 *   its carrier id so scene consumers (e.g. the orbit-riding phase-2
 *   Watchers) can track the rotating rings exactly.
 *
 * Deck-height math: tilting by θ about the horizontal axis with azimuth α
 * (unit axis `u = (cos α, 0, sin α)`) raises a point `(x, z)` by
 * `sin θ · (sin α · x − cos α · z)` — the analytic height of the tilted
 * deck plane at that point. Consumers use `bossRingDeckHeight` for
 * per-rider ride bands (mid-ring tilt test case) and Watcher ground
 * height.
 */

/** Current tilt state (angles; zero = level decks — every non-F2 frame). */
export const bossRingMotion = {
  /** Tilt angle, rad (0 = level; magnitude ≤ `phase2.tilt.maxAngleRad`). */
  tiltAngleRad: 0,
  /** Tilt-axis azimuth, rad (direction of the horizontal hinge on XZ). */
  tiltAxisAzimuthRad: 0,
  /** Published spin angle per carrier id (`boss.carrier.ring-a`, ...). */
  spinAngles: new Map<string, number>(),
};

/** Deck-top world Y of the walkable rings (carrier origin y + half deck). */
const RING_DECK_TOP_Y = BOSS_CONFIG.phase2.watchers.deckTopYM;

/**
 * World Y of the tilted deck plane at world point `(x, z)` (arena center at
 * the origin). With no tilt this is the flat deck top. Valid for any point
 * on the ring plane — the phase-2 Watchers use it as their per-frame ground
 * height while riding a tilting ring.
 */
export function bossRingDeckHeight(x: number, z: number): number {
  const { tiltAngleRad, tiltAxisAzimuthRad } = bossRingMotion;
  if (tiltAngleRad === 0) return RING_DECK_TOP_Y;
  return (
    RING_DECK_TOP_Y +
    Math.sin(tiltAngleRad) * (Math.sin(tiltAxisAzimuthRad) * x - Math.cos(tiltAxisAzimuthRad) * z)
  );
}

/** Resets the tilt to level (phase exit / conductor cleanup). */
export function resetBossRingTilt(): void {
  bossRingMotion.tiltAngleRad = 0;
  bossRingMotion.tiltAxisAzimuthRad = 0;
}
