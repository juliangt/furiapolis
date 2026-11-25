import type { ModelAssetId } from '@/assets-pipeline/registry';
import type { Vec3 } from '@/core/config';
import type { InstancedMesh, Mesh, Object3D } from 'three';
import { Matrix4, Quaternion, Vector3 } from 'three';

/**
 * ===========================================================================
 * Kit instancing expansion (issue #47 phase 2) — pure grouping/matrix logic.
 * ===========================================================================
 *
 * Static `LevelKit` placements are position + rotY only; instead of one
 * `<BlenderAsset>` clone per placement (~1 draw call per sub-mesh each, 11.4k
 * draws in N1), every placement's visual joins ONE `InstancedMesh` per
 * `(assetId, sub-mesh geometry, material)` group. Geometry/material are read
 * from the already-cached decoded asset (`useBlenderModel` — zero extra
 * decode); matrices are composed here at mount, exactly like
 * `decorationInstances.ts` (RF-123).
 *
 * Kept PURE and three-independent for unit testing (`kitInstances.test.ts`):
 * callers feed per-asset sub-mesh descriptors and get back per-group world
 * matrices; the three.js-side scan lives in `collectKitSubmeshes` (thin).
 */

/** Minimal placement shape satisfied by `KitPiecePlacement`. */
export interface KitBatchPlacement {
  asset: ModelAssetId;
  position: Vec3;
  rotationY?: number;
}

/** One renderable sub-mesh inside a decoded kit asset. */
export interface KitSubmeshSpec {
  /** The decoded (shared, cached) source mesh — geometry + material owner. */
  mesh: Mesh;
  /**
   * Transform of the sub-mesh relative to the asset root, hierarchy baked in
   * (column-major). NOT the mesh's own local transform: Blender exports nest
   * sub-meshes under transformed parents (e.g. `valve-giant`'s handwheel
   * under `Handwheel_Spin`), and ignoring those ancestors misplaces the
   * batched instances.
   */
  relativeMatrix: number[];
}

/** One instanced batch: N placements × one sub-mesh of one asset. */
export interface KitBatchGroup {
  assetId: ModelAssetId;
  /** Index into the asset's sub-mesh list (geometry/material lookup). */
  submeshIndex: number;
  /** World matrices per instance (column-major `Array.from(matrix)`). */
  matrices: Array<number[]>;
}

// Scratch objects (module-level, mutated in place — no per-instance allocs).
const _pos = new Vector3();
const _quat = new Quaternion();
const _scale = new Vector3();
const _local = new Matrix4();
const _world = new Matrix4();
const UP = new Vector3(0, 1, 0);

/**
 * Groups placements into per-`(assetId, submeshIndex)` instance batches.
 * World matrix = placement (position + rotY, identity scale) × sub-mesh local
 * transform. Deterministic: same input → same groups/matrices (placement
 * order preserved within each group, matching the individual-render order).
 */
export function buildKitBatchGroups(
  placements: readonly KitBatchPlacement[],
  submeshes: readonly KitSubmeshSpec[],
  assetId: ModelAssetId,
): KitBatchGroup[] {
  const bySubmesh = new Map<number, number[][]>();

  for (const placement of placements) {
    _pos.set(placement.position[0], placement.position[1], placement.position[2]);
    _quat.setFromAxisAngle(UP, placement.rotationY ?? 0);
    _scale.set(1, 1, 1);
    _world.compose(_pos, _quat, _scale);

    for (let submeshIndex = 0; submeshIndex < submeshes.length; submeshIndex++) {
      const local = submeshes[submeshIndex].relativeMatrix;
      _local.fromArray(local as number[]);
      _world.multiply(_local);
      const list = bySubmesh.get(submeshIndex) ?? [];
      list.push(Array.from(_world.toArray()));
      bySubmesh.set(submeshIndex, list);
      // Restore the placement transform for the next sub-mesh multiply.
      _world.compose(_pos, _quat, _scale);
    }
  }

  return [...bySubmesh.entries()]
    .sort(([a], [b]) => a - b)
    .map(([submeshIndex, matrices]) => ({ assetId, submeshIndex, matrices }));
}

/**
 * Scans a decoded asset scene for renderable sub-meshes: `Mesh` nodes that
 * are NOT `SkinnedMesh` (a skinned mesh cannot be re-targeted by an
 * `InstancedMesh` — its placement falls back to the individual
 * `BlenderAsset` path, see `LevelKit`). Returns shared meshes (never cloned
 * or disposed — owned by the GLTF cache) plus their local transforms.
 */
export function collectKitSubmeshes(root: Object3D): KitSubmeshSpec[] {
  const submeshes: KitSubmeshSpec[] = [];
  let skinned = false;
  // Bake the full hierarchy: relative matrix = mesh world × inverse(root
  // world) — same contract as `collectStaticSplit` (staticMeshMerge.ts).
  root.updateMatrixWorld(true);
  const rootInverse = new Matrix4().copy(root.matrixWorld).invert();
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    if ((mesh as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh === true) {
      skinned = true;
      return;
    }
    submeshes.push({
      mesh,
      relativeMatrix: Array.from(
        new Matrix4().copy(mesh.matrixWorld).premultiply(rootInverse).toArray(),
      ),
    });
  });
  if (skinned) return []; // whole asset falls back — do not partially batch
  return submeshes;
}

/** Convenience for tests/consumers: total instance count across groups. */
export function countKitInstances(groups: readonly KitBatchGroup[]): number {
  return groups.reduce((total, group) => total + group.matrices.length, 0);
}

/** True when the instanced mesh ref is a live `InstancedMesh` (type guard). */
export function isInstancedMesh(value: unknown): value is InstancedMesh {
  return (value as InstancedMesh | null)?.isInstancedMesh === true;
}
