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
  /** Visión Esquemática: la niebla se representa como trama (RF-024) —
      se atenua la densidad real y se dibuja un tramado en pantalla cuya
      opacidad escala con la densidad del manifiesto. */
  vision: {
    /** Densidad residual de niebla mientras la Visión está activa. */
    densityFactor: 0.25,
    /** Opacidad del tramado (escala además con la densidad del nivel). */
    hatchOpacity: 0.4,
    /** Tramado diagonal: paso y grosor de línea en px (canvas 64×64). */
    hatchSpacingPx: 9,
    hatchThicknessPx: 2,
  },
} as const;
