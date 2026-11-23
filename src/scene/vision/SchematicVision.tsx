import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Material, Mesh, Object3D, Scene } from 'three';
import { MeshLambertMaterial } from 'three';
import { VISION_CONFIG } from '@/core/config';
import { useVisionStore } from '@/core/store';

/**
 * Saved material state per eligible mesh, so deactivation restores the
 * exact original materials (single or array).
 */
type SavedMaterial = Material | Material[];

/**
 * Exclusion predicate: a mesh is excluded when it (or any ancestor, so a
 * tagged group excludes its whole subtree) carries one of the config tags:
 * - `userData.excludeVision = true` — per-mesh/group opt-out.
 * - `userData.visionExclude = <category>` — category opt-out (SPEC 04 §3:
 *   sky, particles, HUD-3D sprites, ghost/reveal layers).
 */
function isExcluded(mesh: Mesh, scene: Scene): boolean {
  let node: Object3D | null = mesh;
  while (node && node !== scene) {
    if (node.userData[VISION_CONFIG.excludeTag] === true) return true;
    if (typeof node.userData[VISION_CONFIG.excludeCategoryTag] === 'string') return true;
    node = node.parent;
  }
  return false;
}

/**
 * Schematic vision (SPEC 04 / issue #5, E04 phase 1).
 *
 * While `visionActive`, the whole scene graph is flattened into a B/W
 * architectural look by swapping every eligible mesh's material(s) for ONE
 * shared high-contrast bone-white `MeshLambertMaterial` (lit by the existing
 * rig's lights, giving the subtle 2-level shading of SPEC 04 §3 for free).
 * Excluded meshes are never touched, so they keep their original materials.
 *
 * IMPLEMENTATION NOTE — why per-mesh swap instead of `scene.overrideMaterial`:
 * `scene.overrideMaterial` is applied by the renderer to EVERY rendered
 * object with no per-mesh escape hatch, so excluded meshes (sky, particles,
 * HUD sprites, later reveal layers) could not keep their materials while it
 * is set. The simplest robust mechanism is a direct material swap limited to
 * eligible meshes, with originals saved in a map and restored on deactivate.
 * The look is identical (same shared flat material) and exclusions are
 * trivially expressible. The shared-material constraint keeps the GPU state
 * change to a single program (same cost profile as the override material).
 *
 * Zero cost when off: the useFrame only compares a boolean; no scene walk,
 * no allocation. The activation walk itself runs once per toggle. The
 * `vision` input edge is consumed in the Player tick (single `readInput()`
 * call per frame) and routed to `visionStore.toggleVision()`.
 *
 * Known risk validated here (issue #5): `InstancedMesh` renders correctly
 * with the material swap — see `InstancedPillars` in `FrequencyScene.tsx`
 * (E04 phase-1 validation fixture). No fallback needed: three r1xx applies
 * `mesh.material` to instanced draws normally, and the swap is plain
 * `mesh.material = shared`, so instancing is orthogonal.
 */
export function SchematicVision() {
  const scene = useThree((state) => state.scene);
  const savedRef = useRef(new Map<Mesh, SavedMaterial>());
  const activeRef = useRef(false);

  // Shared flat B/W material: bone white, no textures, lambert shading for
  // the subtle light/dark 2-level read (dim rig lighting is enough at this
  // phase; a dedicated two-tone shader can replace it later without touching
  // call sites since every eligible mesh references this single instance).
  const schematicMaterial = useMemo(
    () =>
      new MeshLambertMaterial({
        color: VISION_CONFIG.palette.solid,
        // Deliberately flat: no specular, no emissive, no maps (SPEC 04 §3).
      }),
    [],
  );

  // Free GPU resource on unmount (dev-only scene switch recreates this).
  useEffect(() => () => schematicMaterial.dispose(), [schematicMaterial]);

  useFrame(() => {
    // NOTE: the `vision` toggle edge is consumed in the Player tick (the only
    // place the per-frame input snapshot is read — `readInput()` is stateful
    // and its edge flags are cleared by the next call, so it must be called
    // exactly once per frame). This component only mirrors the store value.
    const { visionActive } = useVisionStore.getState();

    if (visionActive === activeRef.current) return;
    activeRef.current = visionActive;

    if (visionActive) {
      // One-shot scene walk: swap every eligible mesh to the shared material.
      savedRef.current.clear();
      scene.traverse((object) => {
        const mesh = object as Mesh;
        if (!mesh.isMesh || isExcluded(mesh, scene)) return;
        savedRef.current.set(mesh, mesh.material);
        mesh.material = schematicMaterial;
      });
    } else {
      // Restore originals exactly as captured (single or array).
      for (const [mesh, material] of savedRef.current) {
        mesh.material = material;
      }
      savedRef.current.clear();
    }
  });

  return null;
}
