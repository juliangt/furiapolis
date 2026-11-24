/**
 * Detection-occluder registry (E09 part 3, issue #10 — SPEC 07 §0.1
 * condition 2 semantics).
 *
 * OCCLUDER SEMANTICS (formal contract, level-data-driven via
 * `DetectionOccluderDef` in `core/config/enemies.config.ts`):
 *
 * - STATIC level geometry (fixed-body colliders: walls, floors, kit
 *   placements) blocks detection rays BY DEFAULT — nothing to register.
 * - DYNAMIC occluders (gates, maneuverable covers on moving bodies) block
 *   detection ONLY when their rigid-body handle is registered here. Loose
 *   dynamic props (crates, debris) never jam a Watcher's vision.
 *
 * The registry is a plain handle set owned by core (no imports upward); the
 * scene side (`entities/detectionOcclusion.ts`) reads it inside the shared
 * Rapier occlusion filter.
 */

const dynamicOccluderHandles = new Set<number>();

/**
 * Registers a rigid-body handle as a dynamic detection occluder. Returns an
 * unregister function (React effect cleanup pattern).
 */
export function registerDetectionOccluder(handle: number): () => void {
  dynamicOccluderHandles.add(handle);
  return () => {
    dynamicOccluderHandles.delete(handle);
  };
}

/** Is this rigid-body handle an explicitly declared dynamic occluder? */
export function isDetectionOccluder(handle: number): boolean {
  return dynamicOccluderHandles.has(handle);
}

/** Clears the registry (level teardown / tests). */
export function resetDetectionOccluders(): void {
  dynamicOccluderHandles.clear();
}

/** Test helper: current number of registered handles. */
export function detectionOccluderCount(): number {
  return dynamicOccluderHandles.size;
}
