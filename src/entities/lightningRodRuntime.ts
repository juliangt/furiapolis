import type { Vec3 } from '@/core/config';

/**
 * Lightning rod runtime registry — SPEC 07 §4 (E15 part 3, issue #16).
 *
 * Module-level map of the mounted `prop.n8.lightning-rod` dissipation
 * points (same pattern as `frequencyNodeRuntime`): static registration on
 * mount/unmount, cheap reads from the Spark Swarm each frame. Kept out of
 * the component module so fast refresh stays clean.
 *
 * The dissipation radius (SPEC 07 §4: 2 m) is measured HORIZONTALLY from
 * the rod base (the swarm hovers ~1.2 m; a radius measured from the 4 m
 * catch ring would be unreachable at hover height) — the swarm passes over
 * the base plate, discharges and disappears. The rod is a CONTACT TRAP,
 * not a chased source: the entity never targets it, the player baits a
 * hunting swarm across it (RF-064; SPEC 07 §4 "pararrayos activo" — an
 * UNARMED rod is inert furniture). `catchHeightM` remains the visual
 * anchor height (PROP-N8-04 ring at 4 m) for diagnostics.
 */

/** Per-rod runtime entry. */
export interface LightningRodRuntime {
  readonly id: string;
  /** World position of the rod BASE (origin of the asset placement). */
  readonly position: Vec3;
  /** Catch-ring anchor height above the base (PROP-N8-04: 4 m). */
  readonly catchHeightM: number;
  /** Armed (alta frequency flowing): the swarm sees it and dies in it. */
  armed: boolean;
  /** Game-time seconds of the last dissipation flash (rod-side VFX). */
  lastDissipateAtS: number | null;
}

const rods = new Map<string, LightningRodRuntime>();

/** Register a rod (called on mount by `LightningRod`). */
export function registerLightningRod(
  id: string,
  position: Vec3,
  catchHeightM: number,
  armed: boolean,
): void {
  rods.set(id, { id, position, catchHeightM, armed, lastDissipateAtS: null });
}

export function unregisterLightningRod(id: string): void {
  rods.delete(id);
}

export function getLightningRod(id: string): LightningRodRuntime | undefined {
  return rods.get(id);
}

/** Snapshot array of all live rods (swarm target selection). */
export function getLightningRods(): LightningRodRuntime[] {
  return [...rods.values()];
}

/** Arm/disarm a rod (level wiring or dev bridge). Returns false if unknown. */
export function setLightningRodArmed(id: string, armed: boolean): boolean {
  const rod = rods.get(id);
  if (!rod) return false;
  rod.armed = armed;
  return true;
}

/**
 * Record a dissipation (called by the swarm entity when its FSM hits `die`
 * inside this rod's radius): the rod flashes its catch ring. `atS` is the
 * caller's game-time clock.
 */
export function notifyRodDissipation(id: string, atS: number): void {
  const rod = rods.get(id);
  if (rod) rod.lastDissipateAtS = atS;
}
