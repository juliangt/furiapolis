/**
 * Niebla Abisal: parámetros del sistema de disipación por Pulso (RF-024,
 * E08 part 3) y de su representación en Visión Esquemática. PURE data —
 * la escena (`scene/FogDissipator`) solo consume estos números.
 *
 * Baseline de densidad/color: SIEMPRE del manifiesto del nivel
 * (`levels.config.ts` → `ambience.fog`); nada se hardcodea en escena.
 */
export const FOG_PULSE_CONFIG = {
  /** Duración de la zona disipada tras `pulse:released` (RF-014/RF-024). */
  dissipateS: 8,
  /** Fracción de densidad de niebla que queda dentro de la zona disipada. */
  residualDensityFactor: 0.15,
  /** Rampe de ataque (pulso → niebla abierta) en segundos. */
  attackS: 0.35,
  /** Rampe de cierre (niebla recuperada) al terminar la ventana. */
  releaseS: 1.5,
  /** Concha local de niebla (domo esférico en el origen del pulso) que se
      disuelve: vende el "hueco" local sin coste de shaders de fog custom. */
  shell: {
    /** Opacidad inicial de la concha (0..1, color = niebla del manifiesto). */
    opacity: 0.85,
    /** Tiempo de expansión del domo hasta el radio del pulso. */
    expandS: 0.35,
  },
  /** Schematic Vision: fog is drawn as a DOT hatch (RF-024, SPEC 04 §4 —
      issue #128): the real density is attenuated while vision is active and a
      screen-space dot hatch is drawn whose opacity scales with the EFFECTIVE
      density (manifest x pulse factor), so the area opened by a pulse reads
      clean during its 8 s window. */
  vision: {
    /** Residual fog density while Vision is active. */
    densityFactor: 0.25,
    /** Hatch opacity cap (further scales with the effective density). */
    hatchOpacity: 0.4,
    /** Density that saturates the hatch: opacity = min(1, d x k) x hatchOpacity. */
    densityToOpacity: 12,
    /** Dot hatch: grid spacing and dot radius in px (64x64 canvas tile). */
    dotSpacingPx: 9,
    dotRadiusPx: 1.5,
  },
} as const;
