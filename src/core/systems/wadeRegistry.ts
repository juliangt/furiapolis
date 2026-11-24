/**
 * Live registry of wadeable water sheets (E12 N4, issue #13 part 2 — SPEC 09
 * §N4 water rule).
 *
 * Scene-side water volumes (`WaterChamber` and later static level sheets)
 * REGISTER their footprint + a live surface getter on mount; the Player
 * controller (entities, downward dependency is legal: core ← entities ←
 * scene) probes the registry every frame to apply the wade rule (sheets
 * ≤ 0.5 m at 60 % speed, jump allowed). The registry is a plain mutable
 * module — frame telemetry only, never React state (AGENTS.md rule 1) — the
 * same pattern as the event bus: cross-layer comms without upward imports.
 */

import type { WadeSheet } from './waterLevel';

/** A registered sheet plus its LIVE water surface (read per probe). */
export interface WadeVolume extends WadeSheet {
  /** Stable volume id (registration key, diagnostics). */
  id: string;
  /** Current water surface, world Y (m) — read live each probe. */
  getSurfaceY(): number;
}

const volumes = new Map<string, WadeVolume>();

/**
 * Registers (or replaces, same id) a wade volume. Returns an unregister
 * function for the owner's cleanup effect.
 */
export function registerWadeVolume(volume: WadeVolume): () => void {
  volumes.set(volume.id, volume);
  return () => {
    volumes.delete(volume.id);
  };
}

/** Registered volumes (insertion order). Empty in levels without water. */
export function getWadeVolumes(): readonly WadeVolume[] {
  return [...volumes.values()];
}

/** Test/dev helper: drops every registration. */
export function clearWadeVolumes(): void {
  volumes.clear();
}
