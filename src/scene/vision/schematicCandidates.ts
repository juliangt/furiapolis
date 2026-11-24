/**
 * Pure mesh-selection helper for the Schematic Vision re-scan (E07b phase 7).
 *
 * While schematic vision is active, entities/props may mount AFTER the
 * one-shot activation walk. This module provides the "which meshes still need
 * swapping" logic as a pure, dependency-light function over a minimal
 * mesh-like interface ({ isMesh, material, userData, children }) so it can be
 * unit-tested in node without importing three.js.
 *
 * Exclusion semantics mirror `isExcluded` in `SchematicVision.tsx`: a mesh is
 * excluded when it (or any ancestor) carries one of the config tags
 * (`excludeVision`, `visionExclude`, `revealLayer`). During the traversal an
 * excluded subtree is skipped entirely, which is equivalent to the
 * ancestor-walk check and cheaper.
 *
 * Treatment semantics (E07d phase 6): the `visionTreatment` tag is INHERITED
 * down the subtree — a mesh returns the nearest own-or-ancestor treatment id,
 * so tagging the player root covers its skinned meshes and mounted tools. The
 * caller decides what each treatment id means for materials.
 */

/**
 * Minimal structural type satisfied by three.js `Object3D`/`Mesh`/`Scene`
 * (the original `material` is read by the caller, not by this module).
 */
export interface VisionNodeLike {
  /** True for meshes (three.js `Mesh.isMesh`); absent on groups/scene. */
  isMesh?: boolean;
  /** Tag bag read for exclusion flags. */
  userData: Record<string, unknown>;
  /** Child nodes. */
  children: readonly VisionNodeLike[];
}

/** Exclusion/treatment tag names, as stored in `VISION_CONFIG`. */
export interface VisionTagNames {
  exclude: string;
  category: string;
  reveal: string;
  /** `visionTreatment` — inherited per-subtree material treatment id. */
  treatment: string;
}

/** A candidate mesh plus the (inherited) vision treatment id, if tagged. */
export interface SchematicCandidate {
  node: VisionNodeLike;
  /** Treatment id from the nearest own-or-ancestor `treatment` tag, if any. */
  treatment?: string;
}

/**
 * Whether a single node's own `userData` flags it (and thus its subtree)
 * as excluded from the schematic material swap.
 */
export function isNodeExcluded(userData: Record<string, unknown>, tags: VisionTagNames): boolean {
  if (userData[tags.exclude] === true) return true;
  if (typeof userData[tags.category] === 'string') return true;
  if (typeof userData[tags.reveal] === 'string') return true;
  return false;
}

/**
 * Collects meshes under `root` that still need the schematic swap: eligible
 * (not excluded by their own or an ancestor's tags) and not yet in `known`.
 * Each candidate carries the treatment id inherited from the nearest
 * own-or-ancestor `treatment` tag (undefined = default bone-white fill).
 *
 * Pure: returns a new array (or appends into `out`), never mutates nodes.
 * Order is depth-first, matching the original `scene.traverse` walk.
 */
export function collectSchematicCandidates(
  root: VisionNodeLike,
  known: ReadonlySet<unknown>,
  tags: VisionTagNames,
  out: SchematicCandidate[] = [],
  inheritedTreatment?: string,
): SchematicCandidate[] {
  if (isNodeExcluded(root.userData, tags)) return out;
  const treatment =
    typeof root.userData[tags.treatment] === 'string'
      ? (root.userData[tags.treatment] as string)
      : inheritedTreatment;
  if (root.isMesh && !known.has(root)) out.push({ node: root, treatment });
  for (const child of root.children) collectSchematicCandidates(child, known, tags, out, treatment);
  return out;
}
