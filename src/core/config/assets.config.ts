export const ASSETS_CONFIG = {
  /** Prefijo público de todos los assets (cámbialo si sirves desde CDN). */
  baseUrl: '/',

  /**
   * Ruta del decodificador Draco para GLBs comprimidos.
   * Para producción, self-hospeda los binarios (p. ej. copiados de
   * `node_modules/three/examples/jsm/libs/draco/`) y apunta aquí.
   */
  dracoDecoderPath: 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/',
} as const;
