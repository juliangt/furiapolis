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
}

export const POST_PRESETS: Record<string, PostPresetConfig> = {
  /** Scaffold global (azul-acero, WORLD_PALETTE). */
  neutral: {
    bloom: { intensityScale: 1, luminanceThreshold: 0.75, luminanceSmoothing: 0.2 },
    vignette: { offset: 0.22, darkness: 0.85 },
  },
  /** Abisal (SPEC 09 N1): ámbar/naranja denso, chiaroscuro pronunciado —
      los emisivos dorados sangran más y el viñeta cierra más el marco. */
  abisal: {
    bloom: { intensityScale: 1.35, luminanceThreshold: 0.55, luminanceSmoothing: 0.28 },
    vignette: { offset: 0.3, darkness: 0.95 },
  },
};

/** Resolve a manifest `postPreset` reference (unknown ids fall back neutral). */
export function getPostPreset(id: string): PostPresetConfig {
  return POST_PRESETS[id] ?? POST_PRESETS.neutral;
}
