import type { BufferGeometry, Material, Mesh, Object3D } from 'three';
import { Matrix4 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * ===========================================================================
 * Static sub-mesh merging for mechanism entities (issue #47 phase 3).
 * ===========================================================================
 *
 * Mechanism assets (`game.*`: coil, turbine, calibration altar, balance
 * valve, floodgate) mount ONE clone per entity whose sub-meshes are mostly
 * STATIC relative to the entity root — only a few named nodes animate
 * (`WheelSpin`, `DialNeedle`, `Chimes`, `BalanceNeedle`, wheels/gates).
 * Rendering the decoded asset naively costs one draw call per sub-mesh
 * (~34–85 per entity, ~700 draws in N1). This helper splits a cloned asset
 * scene into:
 *
 *   - ANIMATED subtrees (the named nodes an entity drives + descendants) —
 *     those meshes stay in the clone untouched (per-instance material clones,
 *     frame-driven transforms keep working).
 *   - STATIC meshes — collected with their transform relative to the clone
 *     root and merged into ONE geometry per (material, attribute-layout)
 *     group. The caller removes them from the clone and renders one `Mesh`
 *     per merged group instead.
 *
 * Merged results are cached per registry asset id (the decoded GLTF scene is
 * cached too): every entity instance of the same asset reuses the SAME
 * merged geometries, so the bake runs once per asset per session and clones
 * never duplicate GPU buffers. Cache lifetime matches the GLTF cache (app
 * lifetime) — nothing here disposes cached resources.
 *
 * The grouping math is pure (plain descriptors in/out) for unit testing;
 * the thin three.js-side scan is `collectStaticSplit`.
 */

/** A static mesh descriptor: cached geometry + material + local transform. */
export interface StaticMeshSpec {
  geometry: BufferGeometry;
  material: Material;
  /** Transform relative to the clone root (column-major). */
  matrix: number[];
  /** The source mesh in the clone (so the caller can detach it after merge). */
  mesh: Mesh;
}

/** One merged batch: one draw call for every static mesh in the group. */
export interface MergedStaticGroup {
  material: Material;
  geometry: BufferGeometry;
}

/** Result of splitting a clone: what to merge vs what stays individual. */
export interface StaticSplit {
  staticMeshes: StaticMeshSpec[];
  /** Meshes inside an animated subtree (kept in the clone, never merged). */
  animatedMeshes: Mesh[];
}

/** Scratch (module-level, mutated in place — no per-mesh allocation). */
const _m = new Matrix4();

/**
 * Walks a cloned asset scene and splits its meshes into static descriptors
 * (transform relative to `root`) and animated-subtree meshes.
 *
 * `animatedNames`: named nodes whose subtree animates per frame — the node
 * itself and ALL its descendants keep their individual meshes. Callers must
 * call `root.updateMatrixWorld(true)` first (the clone is detached; this
 * bakes the hierarchy transforms into `matrixWorld`, and the root's identity
 * makes `matrixWorld` the relative transform).
 */
export function collectStaticSplit(
  root: Object3D,
  animatedNames: readonly string[],
): StaticSplit {
  // Mark every object belonging to an animated subtree (node + descendants).
  const animated = new Set<Object3D>();
  for (const name of animatedNames) {
    const node = root.getObjectByName(name);
    if (!node) continue;
    node.traverse((child) => animated.add(child));
  }

  const staticMeshes: StaticMeshSpec[] = [];
  const animatedMeshes: Mesh[] = [];
  // Relative matrix = mesh world × inverse(root world): correct for a root
  // at identity (the clone) AND for animated sub-roots (see
  // `collectAnimatedSubtreeStatic`).
  const rootInverse = new Matrix4().copy(root.matrixWorld).invert();
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    if (animated.has(mesh)) {
      animatedMeshes.push(mesh);
      return;
    }
    _m.copy(mesh.matrixWorld).premultiply(rootInverse);
    staticMeshes.push({
      geometry: mesh.geometry,
      material: mesh.material as Material,
      matrix: Array.from(_m.elements),
      mesh,
    });
  });
  return { staticMeshes, animatedMeshes };
}

/**
 * Convenience for the per-node merge (issue #47 phase 3): every mesh inside
 * an ANIMATED node's subtree is static relative to THAT node (a `WheelSpin`
 * rotor spins as one rigid unit), so its children fold into merged meshes
 * parented to the node itself — they rotate with it, at one draw per
 * material instead of one per mesh. Returns the split of the node's subtree
 * (all its meshes, since nothing inside is separately animated) with
 * transforms relative to the node.
 */
export function collectAnimatedSubtreeStatic(node: Object3D): StaticMeshSpec[] {
  return collectStaticSplit(node, []).staticMeshes;
}

/**
 * Attribute-layout signature of a geometry: `mergeGeometries` requires
 * IDENTICAL attribute sets and index state across inputs, so batches are
 * also keyed by it (defensive — Blender exports are usually uniform, but a
 * stray vertex-color mesh must not break the whole material batch).
 */
function layoutKey(geometry: BufferGeometry): string {
  const names = Object.keys(geometry.attributes).sort().join(',');
  return `${geometry.index ? 'i' : 'n'}:${names}`;
}

/**
 * Groups static mesh descriptors and merges each group into one geometry
 * (transforms baked in). Groups failing to merge (null from
 * `mergeGeometries`) degrade gracefully: their source specs are returned in
 * `unmergeable` so the caller can keep those meshes individual instead of
 * losing them. Pure — never mutates inputs (source geometries are cloned
 * before the transform bake; the cached originals are never touched).
 */
export function mergeStaticByMaterial(
  specs: readonly StaticMeshSpec[],
): { groups: MergedStaticGroup[]; unmergeable: StaticMeshSpec[] } {
  const buckets = new Map<string, { material: Material; specs: StaticMeshSpec[] }>();
  for (const spec of specs) {
    const key = `${layoutKey(spec.geometry)}|${spec.material.uuid}`;
    const bucket = buckets.get(key) ?? { material: spec.material, specs: [] };
    bucket.specs.push(spec);
    buckets.set(key, bucket);
  }

  const groups: MergedStaticGroup[] = [];
  const unmergeable: StaticMeshSpec[] = [];
  for (const bucket of buckets.values()) {
    if (bucket.specs.length === 1) {
      // A single-mesh group gains nothing from a clone+bake; keep it as is.
      unmergeable.push(...bucket.specs);
      continue;
    }
    const baked = bucket.specs.map((spec) => {
      _m.fromArray(spec.matrix as number[]);
      const copy = spec.geometry.clone();
      copy.applyMatrix4(_m);
      return copy;
    });
    const merged = mergeGeometries(baked, false);
    if (!merged) {
      unmergeable.push(...bucket.specs);
      for (const copy of baked) copy.dispose();
      continue;
    }
    for (const copy of baked) copy.dispose();
    groups.push({ material: bucket.material, geometry: merged });
  }
  return { groups, unmergeable };
}

/**
 * Cache-aware entry point for `BlenderAsset`: returns the merged groups AND
 * the exact static specs that ended up merged, built at most once per cache
 * key (registry asset id + animated-node list — they co-define the split).
 * Later instances of the same asset reuse the cached geometries AND the same
 * merged-spec decision (deterministic for a given decoded asset), so the
 * caller can detach exactly the right source meshes on every clone without
 * re-running the (allocation-heavy) merge.
 */
export interface StaticMergeResult {
  groups: MergedStaticGroup[];
  /**
   * Indices into the caller's `staticMeshes` array whose meshes were folded
   * into `groups`. Indices, not mesh references: the decision is cached
   * across ALL instances of the asset, and each instance's clone has its own
   * mesh objects (traverse order is deterministic, so indices match).
   */
  mergedIndices: number[];
}

const mergedCache = new Map<string, StaticMergeResult>();

export function buildOrGetStaticMerge(
  cacheKey: string,
  staticMeshes: readonly StaticMeshSpec[],
): StaticMergeResult {
  const hit = mergedCache.get(cacheKey);
  if (hit) return hit;
  const { groups, unmergeable } = mergeStaticByMaterial(staticMeshes);
  const unmergeableSet = new Set(unmergeable);
  const result: StaticMergeResult = {
    groups,
    mergedIndices: staticMeshes.flatMap((spec, index) =>
      unmergeableSet.has(spec) ? [] : [index],
    ),
  };
  mergedCache.set(cacheKey, result);
  return result;
}

/** Test/observability hook: current merged-cache size (per cache key). */
export function mergedStaticCacheSize(): number {
  return mergedCache.size;
}
