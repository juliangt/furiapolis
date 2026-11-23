import type { HarmonyDamageSourceId } from '@/core/config';

/**
 * Module-level damage-volume registry (E05 part 2).
 *
 * COORDINATOR DESIGN — the "registry + single tick owner" option:
 * every mounted `DamageVolume` registers itself here and, in its own
 * `useFrame`, only writes its per-frame containment result (`inside`) into
 * its registry entry. NO volume ever touches the harmony store. A single
 * scene-level component (`DamageVolumeCoordinator`, one per scene) reads
 * the registry once per frame, collects the deduplicated active source
 * list, and calls `harmonyStore.tickHarmony` exactly once. This keeps
 * writes materiality-gated in the store (part 1) and makes frame order
 * deterministic: the coordinator must be MOUNTED AFTER the volumes
 * (subscription order follows mount order at the default priority), so it
 * always sees this frame's containment results.
 */

/** Per-volume registry entry. */
export interface DamageVolumeEntry {
  /** Source id fed to `tickHarmony` (mirrors `HARMONY_DAMAGE_SOURCES`). */
  source: HarmonyDamageSourceId;
  /** Per-frame containment result written by the volume's frame callback. */
  inside: boolean;
}

const volumes = new Map<string, DamageVolumeEntry>();

/** Register a volume (called on mount by `DamageVolume`). */
export function registerDamageVolume(id: string, source: HarmonyDamageSourceId): void {
  volumes.set(id, { source, inside: false });
}

/** Unregister a volume (called on unmount); stale entries can never tick. */
export function unregisterDamageVolume(id: string): void {
  volumes.delete(id);
}

/** Containment write from the volume's frame callback (allocation-free). */
export function setDamageVolumeInside(id: string, inside: boolean): void {
  const entry = volumes.get(id);
  if (entry) entry.inside = inside;
}

/** Registry snapshot for dev bridges / debugging. */
export function getDamageVolumes(): Array<{ id: string; source: HarmonyDamageSourceId; inside: boolean }> {
  return Array.from(volumes, ([id, entry]) => ({ id, source: entry.source, inside: entry.inside }));
}

/**
 * Collect the ACTIVE damage sources this frame, deduplicated (several
 * volumes may share one source id; the pure system sums rates per
 * occurrence, so duplicates must be collapsed before ticking).
 * Order-stable; small array, one per frame — acceptable to allocate here.
 */
export function collectActiveDamageSources(): HarmonyDamageSourceId[] {
  const seen = new Set<HarmonyDamageSourceId>();
  const active: HarmonyDamageSourceId[] = [];
  for (const entry of volumes.values()) {
    if (entry.inside && !seen.has(entry.source)) {
      seen.add(entry.source);
      active.push(entry.source);
    }
  }
  return active;
}
