/**
 * Pure gravity-zone resolution math (E15 N7, issue #16 part 1 — SPEC 06
 * §1.1 "gravedad alterada", RF-054).
 *
 * Zero three.js / React / Rapier imports: deterministic, fully unit-testable
 * — same pattern as `volumeShapes.ts`. The scene component
 * (`scene/GravityZone.tsx`) registers volumes here; the Player controller
 * (`entities/Player.tsx`) probes the registry each frame with the capsule
 * position, resolves the target scale and steps a linear transition toward
 * it (budget from `GRAVITY_ZONE_CONFIG.transitionS`, ≤ 0.5 s per SPEC 06).
 * Air control is NOT scaled by the zone: horizontal acceleration stays
 * absolute, so steering authority is maintained proportionally in low
 * gravity (RF-054) — that is controller-side and needs no math here.
 *
 * Inverted zones resolve through this single point (issue #132): by default
 * TRUE inversion (`inverted: true` → gravity pulls toward the ceiling, the
 * controller flips its KCC up vector and walks under walkways); while
 * `GRAVITY_ZONE_CONFIG.invertedFallbackEnabled` holds they map to the
 * "strong low gravity" fallback instead — one config switch, no call-site
 * changes.
 */

import { GRAVITY_ZONE_CONFIG } from '@/core/config';

/** 3D point (structural: accepts config tuples and Rapier vectors alike). */
export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** Declared behavior of one gravity zone (level-data facing). */
export interface GravityZoneDef {
  /** Stable zone id (registration key, diagnostics). */
  id: string;
  /** Requested gravity multiplier (clamped to 0.3×–2× on resolution). */
  scale: number;
  /** Higher priority wins when zones overlap. */
  priority: number;
  /** True for ceiling/inverted stretches (mapped to the fallback for now). */
  inverted: boolean;
  /** Active flag — coil emitters (high frequency) flip this via the registry. */
  enabled: boolean;
}

// ---------------------------------------------------------------------------
// Resolution (pure)
// ---------------------------------------------------------------------------

/** Resolved gravity state: multiplier + whether it pulls toward the ceiling. */
export interface GravityResolution {
  /** Gravity multiplier (clamped 0.3×–2×). */
  scale: number;
  /** True → gravity pulls UP (ceiling walk, issue #132). */
  inverted: boolean;
}

/** Winner selection shared by both resolvers (documented tie-break rules). */
function pickWinner(zones: readonly GravityZoneDef[]): GravityZoneDef | null {
  let winner: GravityZoneDef | null = null;
  for (const zone of zones) {
    if (!zone.enabled) continue;
    if (!winner) {
      winner = zone;
      continue;
    }
    if (zone.priority > winner.priority) {
      winner = zone;
    } else if (zone.priority === winner.priority && zone.scale < winner.scale) {
      winner = zone;
    }
  }
  return winner;
}

/**
 * Full gravity resolution (issue #132): highest priority wins; equal
 * priority → the weaker (lower) scale wins (`GRAVITY_ZONE_CONFIG.tieBreak`).
 * An inverted winner yields `inverted: true` (gravity pulls toward the
 * ceiling) unless the fallback holds (`GRAVITY_ZONE_CONFIG
 * .invertedFallbackEnabled` → strong-low mapping, `inverted: false`).
 * `baseScale` (default 1, not inverted) applies when no zone is active.
 */
export function resolveGravity(
  zones: readonly GravityZoneDef[],
  baseScale = 1,
): GravityResolution {
  const winner = pickWinner(zones);
  if (!winner) return { scale: clampGravityScale(baseScale), inverted: false };
  if (winner.inverted) {
    if (GRAVITY_ZONE_CONFIG.invertedFallbackEnabled) {
      return {
        scale: clampGravityScale(GRAVITY_ZONE_CONFIG.invertedFallbackScale),
        inverted: false,
      };
    }
    return { scale: clampGravityScale(winner.scale), inverted: true };
  }
  return { scale: clampGravityScale(winner.scale), inverted: false };
}

/**
 * Legacy scalar form of `resolveGravity` (the multiplier only): identical
 * winner rules and clamping; the inversion flag is dropped. Kept for the
 * diagnostics/telemetry call sites that only report a number.
 */
export function resolveGravityScale(
  zones: readonly GravityZoneDef[],
  baseScale = 1,
): number {
  return resolveGravity(zones, baseScale).scale;
}

/** Clamps a requested scale to the SPEC 06 range (0.3×–2×). */
export function clampGravityScale(scale: number): number {
  return Math.min(
    GRAVITY_ZONE_CONFIG.maxScale,
    Math.max(GRAVITY_ZONE_CONFIG.minScale, scale),
  );
}

// ---------------------------------------------------------------------------
// Transition (pure, linear lerp with a per-transition rate)
// ---------------------------------------------------------------------------

/** Frame-mutable transition state owned by the controller (rule 1: no React state). */
export interface GravityTransitionState {
  /** Current applied multiplier. */
  current: number;
  /** Multiplier being approached. */
  target: number;
  /** Linear convergence rate in scale units per second. */
  unitsPerS: number;
}

/** Creates a transition state settled at `current` (no motion). */
export function createGravityTransition(current = 1): GravityTransitionState {
  return { current, target: current, unitsPerS: 0 };
}

/**
 * Points the transition at a new target. The rate is derived from the
 * configured budget (`transitionS`): even a full 0.3×↔2× swing converges
 * within ≤ 0.5 s; smaller jumps converge proportionally faster. Returns
 * true when the target actually changed (diagnostics).
 */
export function beginGravityTransition(
  state: GravityTransitionState,
  target: number,
): boolean {
  if (target === state.target) return false;
  state.target = target;
  const distance = Math.abs(target - state.current);
  state.unitsPerS =
    distance < 1e-9 ? 0 : distance / GRAVITY_ZONE_CONFIG.transitionS;
  return true;
}

/**
 * Advances the transition by `dt` seconds (linear approach, snaps on
 * arrival). Returns the new current multiplier — the controller applies
 * `JUMP_CONFIG.gravity * current` for both jump velocity and fall
 * integration, keeping jump apex height constant while gravity varies.
 */
export function stepGravityTransition(
  state: GravityTransitionState,
  dt: number,
): number {
  const delta = state.target - state.current;
  if (delta === 0) return state.current;
  const step = state.unitsPerS * dt;
  // Tiny tolerance: at 60 Hz the final step lands within float noise of the
  // 0.5 s budget boundary — snap instead of dragging an extra frame.
  if (Math.abs(delta) <= step + 1e-12) {
    state.current = state.target;
    state.unitsPerS = 0;
  } else {
    state.current += Math.sign(delta) * step;
  }
  return state.current;
}

// ---------------------------------------------------------------------------
// Live registry (same pattern as `wadeRegistry.ts`: plain mutable module,
// frame telemetry only, never React state — cross-layer comms without
// upward imports)
// ---------------------------------------------------------------------------

/** A registered zone volume: declared behavior + containment test. */
export interface GravityZoneVolume {
  def: GravityZoneDef;
  /** O(1) containment test against the player capsule position (world space). */
  contains(point: Point3): boolean;
}

const zones = new Map<string, GravityZoneVolume>();

/**
 * Registers (or replaces, same id) a gravity zone volume. Returns an
 * unregister function for the owner's cleanup effect.
 */
export function registerGravityZone(volume: GravityZoneVolume): () => void {
  zones.set(volume.def.id, volume);
  return () => {
    zones.delete(volume.def.id);
  };
}

/** Registered volumes (insertion order). Empty in levels without zones. */
export function getGravityZones(): readonly GravityZoneVolume[] {
  return [...zones.values()];
}

/**
 * Coil-emitter hook (issue #16 part 1): a high-frequency coil
 * (`frequency:emitter-changed`) flips its zone's `enabled` flag; Part 2/3
 * wire the emitter id → zone id mapping in level data. No-op for unknown
 * ids (fail-safe).
 */
export function setGravityZoneEnabled(id: string, enabled: boolean): void {
  const volume = zones.get(id);
  if (volume) volume.def.enabled = enabled;
}

/** Test/dev helper: drops every registration. */
export function clearGravityZones(): void {
  zones.clear();
}
