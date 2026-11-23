/**
 * Manifiesto centralizado de assets.
 *
 * Todos los .glb exportados desde Blender y texturas se declaran AQUÍ.
 * El resto del código referencia assets por id (nunca por ruta suelta),
 * lo que permite mover/re-nombrar/comprimir archivos en un solo sitio.
 */

/** Definición de un modelo exportado desde Blender (.glb). */
export interface ModelAssetDefinition {
  url: string;
  /** true → el archivo fue comprimido con Draco (gltf-pipeline / Blender). */
  draco: boolean;
  /** Procedencia del asset; útil para tooling y debug. */
  source: 'blender-export' | 'generated-fixture';
}

/** Definición de una textura suelta (no embebida en el .glb). */
export interface TextureAssetDefinition {
  url: string;
  /** 'srgb' para color, 'linear' para datos (normal maps, roughness...). */
  colorSpace?: 'srgb' | 'linear';
}

/**
 * Modelos .glb. Los ids siguen la convención `dominio.nombre`.
 * Los fixtures de prueba se regeneran con `npm run assets`.
 */
export const MODEL_ASSETS = {
  'test.monolith': {
    url: '/models/test/monolith.glb',
    draco: false,
    source: 'generated-fixture',
  },
  'test.crate': {
    url: '/models/test/crate.glb',
    draco: false,
    source: 'generated-fixture',
  },
  // E06 modular kit — Blender exports (Draco level 7), see docs/blender/kit/.
  'kit.wall-brick-straight': {
    url: '/models/kit/wall-brick-straight.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.wall-brick-arch': {
    url: '/models/kit/wall-brick-arch.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.vault-tunnel': {
    url: '/models/kit/vault-tunnel.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.beam-riveted': {
    url: '/models/kit/beam-riveted.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.column-foundry': {
    url: '/models/kit/column-foundry.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.plate-floor': {
    url: '/models/kit/plate-floor.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.walkway-stairs': {
    url: '/models/kit/walkway-stairs.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.column-artdeco': {
    url: '/models/kit/column-artdeco.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.dome-copper': {
    url: '/models/kit/dome-copper.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.facade-artdeco': {
    url: '/models/kit/facade-artdeco.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.mansard-roof': {
    url: '/models/kit/mansard-roof.glb',
    draco: true,
    source: 'blender-export',
  },
  // E06 part 4 — mechanisms (KIT-10..14/16), see docs/blender/kit/.
  'kit.gear-small': {
    url: '/models/kit/gear-small.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.gear-medium': {
    url: '/models/kit/gear-medium.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.gear-large': {
    url: '/models/kit/gear-large.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.pipe-straight': {
    url: '/models/kit/pipe-straight.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.pipe-elbow': {
    url: '/models/kit/pipe-elbow.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.valve-giant': {
    url: '/models/kit/valve-giant.glb',
    draco: true,
    source: 'blender-export',
  },
  // E06 part 5 — urban (KIT-08/09/15), see docs/blender/kit/.
  'kit.railing-straight': {
    url: '/models/kit/railing-straight.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.railing-curve': {
    url: '/models/kit/railing-curve.glb',
    draco: true,
    source: 'blender-export',
  },
  'kit.lamp-monumental': {
    url: '/models/kit/lamp-monumental.glb',
    draco: true,
    source: 'blender-export',
  },
} satisfies Record<string, ModelAssetDefinition>;

export type ModelAssetId = keyof typeof MODEL_ASSETS;

/**
 * Texturas sueltas. Vacío en el scaffolding: las texturas viajan embebidas
 * en los .glb de Blender. Decláralas aquí cuando uses texturas externas.
 */
export const TEXTURE_ASSETS = {} satisfies Record<string, TextureAssetDefinition>;

export type TextureAssetId = keyof typeof TEXTURE_ASSETS;

export function getModelAsset(id: ModelAssetId): ModelAssetDefinition {
  const asset = MODEL_ASSETS[id];
  if (!asset) throw new Error(`[assets-pipeline] asset de modelo desconocido: "${String(id)}"`);
  return asset;
}

export function listModelAssets(): ModelAssetDefinition[] {
  return Object.values(MODEL_ASSETS);
}
