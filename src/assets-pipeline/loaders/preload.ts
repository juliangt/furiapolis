import { useGLTF } from '@react-three/drei';
import { ASSETS_CONFIG } from '@/core/config';
import { listModelAssets } from '../registry';

/**
 * Precarga todo el manifiesto lo antes posible: las descarras se registran en
 * DefaultLoadingManager y por tanto alimentan useProgress (pantalla de carga).
 * Llamado desde main.tsx antes de montar React.
 */
export function preloadRegistry(): void {
  for (const asset of listModelAssets()) {
    useGLTF.preload(asset.url, asset.draco ? ASSETS_CONFIG.dracoDecoderPath : false, true);
  }
}
