import { useGLTF } from '@react-three/drei';
import { ASSETS_CONFIG } from '@/core/config';
import { getModelAsset } from '../registry';
import type { ModelAssetId } from '../registry';

/**
 * Precarga UN CONJUNTO EXPLÍCITO de assets del manifiesto (E07e parte 4,
 * issue #40): el nivel actual declara sus ids (scene/levels) y solo esos
 * archivos entran en la cola de DefaultLoadingManager — que es exactamente
 * lo que `useProgress` (pantalla de carga) refleja. Llamado desde el entry
 * (nivel de arranque) y desde la escena de campaña antes de avanzar de nivel.
 *
 * Duplicados se ignoran (useGLTF ya cachea por URL); ids desconocidos lanzan
 * igual que en consumo (el registry es compile-checked, así que esto solo
 * dispara ante datos corruptos).
 */
export function preloadAssets(ids: readonly ModelAssetId[]): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const asset = getModelAsset(id);
    useGLTF.preload(asset.url, asset.draco ? ASSETS_CONFIG.dracoDecoderPath : false, true);
  }
}
