/**
 * Gravity-zone tunables (E15 N7 / issue #16 part 1 — SPEC 06 §1.1 "gravedad
 * alterada": the player's gravity is scaled 0.3×–2× inside `GravityZone`
 * volumes with a transition ≤ 0.5 s, air control always functional RF-054).
 *
 * All numbers live here; the pure resolver (`core/systems/gravityZones.ts`),
 * the scene component (`scene/GravityZone.tsx`) and the controller
 * (`entities/Player.tsx`) consume this config without hardcoding values.
 * Pure constants; no three.js / React / Rapier dependencies (core/config
 * stays leaf-level).
 */

export const GRAVITY_ZONE_CONFIG = {
  /** Minimum gravity scale (SPEC 06 §1.1): strong low gravity. */
  minScale: 0.3,
  /** Maximum gravity scale (SPEC 06 §1.1): heavy zones (boss, E16). */
  maxScale: 2,
  /**
   * Worst-case transition duration in seconds (SPEC 06 §1.1: ≤ 0.5 s). The
   * lerp rate is derived per transition from this budget: entering a zone
   * never takes longer than 0.5 s to converge, shorter jumps converge
   * proportionally faster.
   */
  transitionS: 0.5,
  /**
   * Priority tie-break: when two active zones share the top priority, the
   * WEAKER pull wins (the gentler gravity is the safer assumption for
   * traversal — documented decision, issue #16 part 1).
   */
  tieBreak: 'lower-scale' as const,
  /**
   * INVERTED-GRAVITY FALLBACK (issue #132): when true, inverted zones map
   * to "strong low gravity" (`invertedFallbackScale`) instead of real
   * ceiling gravity. FALSE since #132 ships true inversion (ceiling walk
   * in the controller, N7 PUZ-07-B, KCC up-vector flip); the fallback
   * remains available as this single config switch — no call-site changes.
   */
  invertedFallbackEnabled: false,
  /** Gravity scale substituted for inverted zones while the fallback holds. */
  invertedFallbackScale: 0.3,
  /**
   * Seconds the player's visual pose (model flip + camera pivot) takes to
   * turn upside down / back once the resolved inversion state flips
   * (issue #132): fast enough to read during the ≤ 0.5 s gravity
   * transition, slow enough to avoid a jarring snap.
   */
  inversionFlipS: 0.3,
} as const;
