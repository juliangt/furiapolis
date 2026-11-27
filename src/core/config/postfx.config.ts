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
  /** Portuario (SPEC 09 N3): foggy exterior port — softer bloom than the
      Abisal interiors (open air diffuses the sodium lamps), open vignette. */
  portuario: {
    bloom: { intensityScale: 1.15, luminanceThreshold: 0.62, luminanceSmoothing: 0.24 },
    vignette: { offset: 0.26, darkness: 0.88 },
  },
  /** Cívico (SPEC 09 N5/N6): monumental open avenue + warm auditorium —
      brass/gold accents bleed a bit more than portuario (sodium façades and
      the Colón stage machinery); chiaroscuro tightened for the Art Déco
      "lit vs shadow" readability (the reflector mechanic depends on it). */
  civico: {
    bloom: { intensityScale: 1.2, luminanceThreshold: 0.6, luminanceSmoothing: 0.24 },
    vignette: { offset: 0.28, darkness: 0.9 },
  },
  /** Celeste (SPEC 09 N7/N8): storm-sky heights — the blinding white-gold
      key means only the very brightest emissives enter the bloom (high
      threshold); the frame stays open for vertigo vistas over the cloud sea. */
  celeste: {
    bloom: { intensityScale: 1.25, luminanceThreshold: 0.7, luminanceSmoothing: 0.18 },
    vignette: { offset: 0.24, darkness: 0.82 },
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
