export const ASSETS_CONFIG = {
  /** Prefijo público de todos los assets (cámbialo si sirves desde CDN). */
  baseUrl: '/',

  /**
   * Path of the self-hosted Draco decoder for compressed GLBs (issue #21,
   * part 4). The binaries in `public/draco/` are vendored (committed) from
   * `node_modules/three/examples/jsm/libs/draco/gltf/` — no CDN fetch at
   * runtime. Update them there if the three.js version changes.
   */
  dracoDecoderPath: '/draco/',
} as const;
