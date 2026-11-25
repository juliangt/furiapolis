import { useEffect, useMemo } from 'react';
import type { Object3D } from 'three';
import type { ThreeElements } from '@react-three/fiber';
import { clone as cloneSkeletonHierarchy } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { collectNamedNodes, useBlenderModel } from './loaders';
import type { NamedNodeMap } from './loaders/types';
import { NamedNodesContext } from './named-nodes-context';
import type { ModelAssetId } from './registry';

export type BlenderAssetProps = ThreeElements['group'] & {
  /** Id del manifiesto (src/assets-pipeline/registry.ts). */
  asset: ModelAssetId;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Renderiza solo el subárbol del nodo nombrado indicado, en vez del modelo completo. */
  nodeName?: string;
  /** Expone el mapa de nodos nombrados al consumidor (p. ej. para anclar entidades). */
  onNodesReady?: (nodes: NamedNodeMap) => void;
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
    return cloned;
  }, [model, asset, castShadow, receiveShadow]);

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
