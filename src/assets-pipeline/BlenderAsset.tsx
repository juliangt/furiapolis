import { useEffect, useMemo } from 'react';
import { Mesh, type Object3D } from 'three';
import type { ThreeElements } from '@react-three/fiber';
import { clone as cloneSkeletonHierarchy } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { collectNamedNodes, useBlenderModel } from './loaders';
import type { NamedNodeMap } from './loaders/types';
import { NamedNodesContext } from './named-nodes-context';
import type { ModelAssetId } from './registry';
import {
  buildOrGetStaticMerge,
  collectAnimatedSubtreeStatic,
  collectStaticSplit,
} from './staticMeshMerge';

export type BlenderAssetProps = ThreeElements['group'] & {
  /** Id del manifiesto (src/assets-pipeline/registry.ts). */
  asset: ModelAssetId;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Renderiza solo el subárbol del nodo nombrado indicado, en vez del modelo completo. */
  nodeName?: string;
  /** Expone el mapa de nodos nombrados al consumidor (p. ej. para anclar entidades). */
  onNodesReady?: (nodes: NamedNodeMap) => void;
  /**
   * Static sub-mesh merging (issue #47 phase 3): named nodes listed here
   * (plus their descendants) keep their individual meshes — everything else
   * in the asset is merged into ONE mesh per (material, layout) group before
   * mount, collapsing ~30–85 draw calls per entity into a handful. The
   * merged geometries are cached per (asset id, list) and shared across all
   * instances of the asset. Use for mechanism entities whose visuals are
   * static relative to the entity root except a few animated named nodes;
   * leave undefined for assets whose sub-meshes animate arbitrarily.
   */
  mergeStaticExcept?: readonly string[];
};

/**
 * Componente genérico para instanciar .glb de Blender:
 * 1. Resuelve el asset por id vía useBlenderModel (registry + Draco + caché).
 * 2. Clona la escena (SkeletonUtils) → cada `<BlenderAsset>` es una instancia
 *    independiente; los recursos compartidos NO se destruyen al desmontar.
 * 3. Aplica sombras de forma transversal al clon.
 * 4. Publica los nodos nombrados vía contexto (useNamedNode / useNamedNodes)
 *    y callback (onNodesReady).
 *
 * El componente suspiende mientras carga: colócalo bajo un <Suspense>.
 */
export function BlenderAsset({
  asset,
  castShadow = true,
  receiveShadow = true,
  nodeName,
  onNodesReady,
  mergeStaticExcept,
  children,
  ...groupProps
}: BlenderAssetProps) {
  const model = useBlenderModel(asset);

  const instance = useMemo(() => {
    const cloned = cloneSkeletonHierarchy(model.scene) as Object3D;
    cloned.traverse((child) => {
      if ((child as { isMesh?: boolean }).isMesh) {
        child.castShadow = castShadow;
        child.receiveShadow = receiveShadow;
        // Provenance tag: lets render-perf tooling attribute every mesh to its
        // registry asset id (issue #47 phase 1); harmless to gameplay.
        child.userData.assetId = asset;
      }
    });

    // Static merge (issue #47 phase 3). Runs on the detached clone BEFORE it
    // is rendered: bake each static sub-mesh's local hierarchy transform into
    // a shared cached merged geometry (one per material+layout), remove the
    // source meshes from the clone and re-parent ONE merged mesh per group at
    // the clone root. Animated subtrees (`mergeStaticExcept`) and any
    // unmergeable stragglers keep their individual meshes, so per-entity
    // material clones and frame-driven named nodes are untouched.
    if (mergeStaticExcept && !nodeName) {
      cloned.updateMatrixWorld(true);
      const cacheKey = `${asset}|${mergeStaticExcept.join(',')}`;
      const split = collectStaticSplit(cloned, mergeStaticExcept);
      // Built at most once per (asset, list); later instances of the same
      // asset reuse the cached merged geometries (a fresh merge per clone
      // would duplicate GPU buffers and leak them).
      const { groups, mergedIndices } = buildOrGetStaticMerge(cacheKey, split.staticMeshes);
      for (const index of mergedIndices) split.staticMeshes[index].mesh.removeFromParent();
      for (const group of groups) {
        const mesh = new Mesh(group.geometry, group.material);
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
        mesh.userData.assetId = asset;
        mesh.name = `${asset}#merged-static`;
        cloned.add(mesh);
      }

      // Per-node merge: meshes INSIDE an animated subtree are static
      // relative to the animated node (a rotor spins as one rigid unit), so
      // they fold into merged meshes parented to the node — they rotate with
      // it, one draw per material instead of one per mesh.
      for (const name of mergeStaticExcept) {
        const node = cloned.getObjectByName(name);
        if (!node) continue;
        const subtree = collectAnimatedSubtreeStatic(node);
        if (subtree.length === 0) continue;
        const { groups: nodeGroups, mergedIndices } = buildOrGetStaticMerge(
          `${cacheKey}|node:${name}`,
          subtree,
        );
        for (const index of mergedIndices) subtree[index].mesh.removeFromParent();
        for (const group of nodeGroups) {
          const mesh = new Mesh(group.geometry, group.material);
          mesh.castShadow = castShadow;
          mesh.receiveShadow = receiveShadow;
          mesh.userData.assetId = asset;
          mesh.name = `${asset}#merged-static`;
          node.add(mesh);
        }
      }
    }
    return cloned;
  }, [model, asset, castShadow, receiveShadow, mergeStaticExcept, nodeName]);

  const nodes = useMemo(() => collectNamedNodes(instance), [instance]);

  useEffect(() => {
    onNodesReady?.(nodes);
  }, [nodes, onNodesReady]);

  const target: Object3D | undefined = nodeName ? nodes[nodeName] : instance;

  return (
    <group {...groupProps}>
      <NamedNodesContext.Provider value={nodes}>
        {target ? <primitive object={target} /> : null}
        {children}
      </NamedNodesContext.Provider>
    </group>
  );
}
