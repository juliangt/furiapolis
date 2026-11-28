/**
 * Presets de post-procesado por estrato (E08 part 2). El manifiesto de nivel
 * (`levels.config.ts` → `ambience.postPreset`) REFERENCIA una entrada de esta
 * tabla; `scene/PostFX` la resuelve para el nivel activo. PURE data.
 *
 * Los presets de CALIDAD (low/medium/high en `quality.config.ts`) siguen
 * decidiendo SI el pipeline corre y su coste (multisampling, DPR); el preset
 * de ESTRATO decide el look (bloom, viñeta base) dentro de ese presupuesto.
 */
export interface PostPresetConfig {
  bloom: {
    /** Multiplicadores aplicados sobre el presupuesto del preset de calidad. */
    intensityScale: number;
    /** Umbral de luminancia absoluto (0..1): qué entra en el bloom. */
    luminanceThreshold: number;
    luminanceSmoothing: number;
  };
  /** Viñeta base (chiaroscuro del estrato); la feedback de Armonía la anima. */
  vignette: { offset: number; darkness: number };
  /**
   * Per-stratum color grading (issue #196): applied as static
   * `BrightnessContrast` + `HueSaturation` effects after the Bloom pass.
   * `hue` is in RADIANS (the postprocessing `HueSaturationEffect` unit),
   * the rest are the effect's native -1..1 ranges (clamped by tests).
   */
  grading: {
    brightness: number;
    contrast: number;
    hue: number;
    saturation: number;
  };
  /**
   * 1927-celluloid film grain (issue #196): subtle animated `Noise` effect.
   * Base opacity in the 0.025–0.04 band; runtime gating (accessibility
   * `reduceFlicker`, Schematic Vision) lives in `postfxSettings.grainOpacity`.
   */
  grain: { opacity: number };
}

/**
 * Film grain design band (issue #196): enough to read as celluloid, never
 * enough to dirty the image. The config tests clamp every preset to it.
 */
export const FILM_GRAIN_OPACITY_RANGE = { min: 0.025, max: 0.04 } as const;

export const POST_PRESETS: Record<string, PostPresetConfig> = {
  /** Scaffold global (azul-acero, WORLD_PALETTE). */
  // Issue #221: every preset rebalanced for readability. The previous values
  // stacked brightness loss across five layers (near-black ambient + saturated
  // fog + high contrast/negative grading + low-threshold bloom + ACES) and
  // crushed the frame to black. New baselines: brightness ≥ 0 (never crush),
  // contrast ≤ 0.1, saturation ≤ 0.05, softer/tighter-banded bloom, and an
  // opened vignette. Stratum IDENTITY is preserved (relative ordering kept).
  neutral: {
    bloom: { intensityScale: 1, luminanceThreshold: 0.75, luminanceSmoothing: 0.2 },
    vignette: { offset: 0.22, darkness: 0.78 },
    grading: { brightness: 0.02, contrast: 0.06, hue: 0.0, saturation: -0.05 },
    grain: { opacity: 0.03 },
  },
  /** Abisal (SPEC 09 N1): ámbar/naranja denso, chiaroscuro pronunciado —
      still the densest look of all strata, but no longer crushing: the fog
      and scene lights carry the mood, post only frames it (issue #221). */
  abisal: {
    bloom: { intensityScale: 1.15, luminanceThreshold: 0.62, luminanceSmoothing: 0.24 },
    vignette: { offset: 0.26, darkness: 0.84 },
    grading: { brightness: 0.03, contrast: 0.08, hue: 0.03, saturation: 0.0 },
    grain: { opacity: 0.035 },
  },
  /** Portuario (SPEC 09 N3): foggy exterior port — softer bloom than the
      Abisal interiors (open air diffuses the sodium lamps), open vignette. */
  portuario: {
    bloom: { intensityScale: 1.05, luminanceThreshold: 0.66, luminanceSmoothing: 0.22 },
    vignette: { offset: 0.25, darkness: 0.8 },
    grading: { brightness: 0.02, contrast: 0.08, hue: -0.04, saturation: -0.1 },
    grain: { opacity: 0.03 },
  },
  /** Cívico (SPEC 09 N5/N6): monumental open avenue + warm auditorium —
      brass/gold accents bleed a bit more than portuario (sodium façades and
      the Colón stage machinery); chiaroscuro tightened for the Art Déco
      "lit vs shadow" readability (the reflector mechanic depends on it). */
  civico: {
    bloom: { intensityScale: 1.1, luminanceThreshold: 0.64, luminanceSmoothing: 0.22 },
    vignette: { offset: 0.27, darkness: 0.82 },
    grading: { brightness: 0.02, contrast: 0.1, hue: 0.02, saturation: 0.02 },
    grain: { opacity: 0.03 },
  },
  /** Celeste (SPEC 09 N7/N8): storm-sky heights — the blinding white-gold
      key means only the very brightest emissives enter the bloom (high
      threshold); the frame stays open for vertigo vistas over the cloud sea. */
  celeste: {
    bloom: { intensityScale: 1.15, luminanceThreshold: 0.72, luminanceSmoothing: 0.18 },
    vignette: { offset: 0.22, darkness: 0.76 },
    grading: { brightness: 0.05, contrast: 0.08, hue: 0.03, saturation: 0.05 },
    grain: { opacity: 0.025 },
  },
};

/**
 * Resolve a manifest `postPreset` reference. Unknown ids THROW in DEV (a typo
 * in `levels.config.ts` must fail loudly, not silently drift to neutral) and
 * fall back to `neutral` in production builds to keep the game playable.
 */
export function getPostPreset(id: string): PostPresetConfig {
  const preset = POST_PRESETS[id];
  if (!preset) {
    if (import.meta.env.DEV) {
      throw new Error(`[postfx] Unknown postPreset id "${id}" — add it to POST_PRESETS.`);
    }
    return POST_PRESETS.neutral;
  }
  return preset;
}
