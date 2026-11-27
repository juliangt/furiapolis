import type { Vec3 } from './game.config';

/**
 * Decoración instanciada (RF-123, E08 part 2). Presets de PIEZA — geometría y
 * material de cada tipo de decoración — como PURE data; el colocado por nivel
 * vive en los datos del nivel (`level-NN.data.ts`) como "runs" (tramos con
 * origen, dirección, paso y conteo) que `scene/levels/decorationInstances.ts`
 * expande a matrices deterministas.
 *
 * Presupuesto: cada preset activo = UN `InstancedMesh` (o dos si tiene cabeza
 * separada) → un nivel completo queda en ~5 draw calls de decoración, muy
 * por debajo del límite de 50 (RF-123). Los emisivos + niebla sustituyen a
 * las luces (regla E08: máx. una luz dinámica con sombra por vista).
 */

/** Material parameters for one instanced decoration preset. */
export interface DecorMaterialConfig {
  color: string;
  roughness: number;
  metalness: number;
  /** Emissive (lamp heads, light shafts): color + intensity feed bloom. */
  emissive?: string;
  emissiveIntensity?: number;
  /** Additive blending + no depth write (light shafts) — excluded from vision. */
  additive?: boolean;
  /** Flat fragment opacity for additive volumes (default 1 for solid ones). */
  opacity?: number;
  /**
   * Soft volumetric shader (issue #194): Fresnel rim + vertical end fade
   * instead of a flat, hard-edged surface. Params come from
   * `scene/volumetricBeamMath` (`SHAFT_BEAM`).
   */
  softVolumetric?: boolean;
}

/** Box (beams) or cylinder (rivets, posts, shafts) primitive dims. */
export interface DecorPrimitiveConfig {
  shape: 'box' | 'cylinder';
  /** box: full extents · cylinder: [radiusTop, radiusBottom, height] */
  size: Vec3;
  /** Radial segments for cylinders (cheap silhouette). */
  segments?: number;
  /** Open-ended cylinder (light shafts: no hard end caps — issue #194). */
  openEnded?: boolean;
}

export interface DecorPresetConfig {
  /** Static id used by level data runs (stable, data-only). */
  id: DecorPresetId;
  primitive: DecorPrimitiveConfig;
  material: DecorMaterialConfig;
  /** Per-instance Y rotation jitter seed base (Art Déco rivet rows are uniform;
   *  beams may flip — deterministic per index). */
  /** Scale jitter (deterministic, per index): [min, max] multiplicative. */
  scaleJitter?: [number, number];
  /** Vision category exclusion tag (SPEC 04 §3: shafts are 'particles'). */
  visionExcludeCategory?: string;
}

export type DecorPresetId = 'rivet' | 'beam' | 'lamp-post' | 'lamp-head' | 'light-shaft';

/**
 * Presets del estrato Abisal (bronze remaches, vigas remachadas, farolas con
 * cabeza emisiva ámbar y conos de luz aditivos — el "volumétrico barato" del
 * art pass: spotlights del manifiesto + niebla + conos, sin luces reales).
 */
export const DECORATION_PRESETS: Record<DecorPresetId, DecorPresetConfig> = {
  rivet: {
    id: 'rivet',
    primitive: { shape: 'cylinder', size: [0.045, 0.045, 0.06], segments: 8 },
    material: { color: '#4a3a28', roughness: 0.45, metalness: 0.85 },
    scaleJitter: [0.85, 1.15],
  },
  beam: {
    id: 'beam',
    primitive: { shape: 'box', size: [0.28, 0.28, 3.9] },
    material: { color: '#2e2620', roughness: 0.6, metalness: 0.7 },
    scaleJitter: [1, 1.05],
  },
  'lamp-post': {
    id: 'lamp-post',
    primitive: { shape: 'cylinder', size: [0.06, 0.09, 3.2], segments: 8 },
    material: { color: '#1f232e', roughness: 0.5, metalness: 0.75 },
  },
  'lamp-head': {
    id: 'lamp-head',
    primitive: { shape: 'cylinder', size: [0.14, 0.2, 0.22], segments: 10 },
    material: {
      color: '#ffb15e',
      emissive: '#ff9a3d',
      emissiveIntensity: 2.4,
      roughness: 0.3,
      metalness: 0.2,
    },
  },
  'light-shaft': {
    id: 'light-shaft',
    // Issue #194: open-ended (no hard circular caps), soft Fresnel + end
    // fade shader — edges and mouths dissolve instead of cutting off.
    primitive: { shape: 'cylinder', size: [0.55, 1.05, 7], segments: 10, openEnded: true },
    material: {
      color: '#ffcf9a',
      emissive: '#ffcf9a',
      emissiveIntensity: 0.35,
      roughness: 1,
      metalness: 0,
      additive: true,
      opacity: 0.22,
      softVolumetric: true,
    },
    visionExcludeCategory: 'sky',
  },
};
