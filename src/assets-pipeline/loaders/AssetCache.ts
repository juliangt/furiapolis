import type { ModelAssetId } from '../registry';
import type { BlenderModel } from './types';

/**
 * Caché en memoria de modelos ya parseados (una entrada por asset id).
 * useGLTF ya cachea por URL; esta capa añade identidad semántica (asset id),
 * conteo para debug y punto único de invalidación (HMR, descarga de nivel).
 */
class AssetCache {
  private readonly entries = new Map<ModelAssetId, BlenderModel>();

  get(assetId: ModelAssetId): BlenderModel | undefined {
    return this.entries.get(assetId);
  }

  set(assetId: ModelAssetId, model: BlenderModel): void {
    this.entries.set(assetId, model);
  }

  has(assetId: ModelAssetId): boolean {
    return this.entries.has(assetId);
  }

  ids(): ModelAssetId[] {
    return [...this.entries.keys()];
  }

  get size(): number {
    return this.entries.size;
  }

  clear(): void {
    this.entries.clear();
  }
}

export const assetCache = new AssetCache();
