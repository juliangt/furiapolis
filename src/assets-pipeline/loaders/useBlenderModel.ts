import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import type { Object3D } from 'three';
import { ASSETS_CONFIG } from '@/core/config';
import { gameEvents } from '@/core/events';
import { assetCache } from './AssetCache';
import { getModelAsset } from '../registry';
import type { ModelAssetId } from '../registry';
import type { BlenderModel, NamedNodeMap } from './types';

/** Índice nombre→nodo de una jerarquía exportada desde Blender. */
export function collectNamedNodes(root: Object3D): NamedNodeMap {
  const map: NamedNodeMap = {};
  root.traverse((child) => {
    if (!child.name) return;
    if (map[child.name] !== undefined) {
      console.warn(
        `[assets-pipeline] nombre de nodo duplicado "${child.name}"; se conserva la primera aparición`,
      );
      return;
    }
    map[child.name] = child;
  });
  return map;
}

/**
 * Wrapper tipado sobre useGLTF:
 * - Resuelve la URL desde el manifiesto (registry) — nunca rutas sueltas.
 * - Activa Draco solo cuando el asset lo declara.
 * - Normaliza el resultado a `BlenderModel` (escena + nodos + materiales).
 * - Cachea por asset id y emite `asset:loaded` una única vez.
 */
export function useBlenderModel(assetId: ModelAssetId): BlenderModel {
  const asset = getModelAsset(assetId);
  const gltf = useGLTF(asset.url, asset.draco ? ASSETS_CONFIG.dracoDecoderPath : false, true);

  return useMemo(() => {
    const model: BlenderModel = {
      scene: gltf.scene,
      nodes: collectNamedNodes(gltf.scene),
      materials: gltf.materials,
      animations: gltf.animations,
    };
    if (!assetCache.has(assetId)) {
      assetCache.set(assetId, model);
      gameEvents.emit('asset:loaded', { assetId });
    }
    return model;
  }, [assetId, gltf]);
}
