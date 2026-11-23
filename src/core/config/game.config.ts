/**
 * Constantes globales y tipos compartidos del núcleo.
 * Este módulo NO depende de Three.js ni de React (núcleo puro).
 */

/** Tupla numérica base usada por configs y entidades (independiente de Three.js). */
export type Vec3 = [number, number, number];

export const GAME_CONFIG = {
  title: 'FURIAPOLIS',
  tagline: 'Una metrópolis soñada por máquinas',
  version: '0.1.0',
} as const;

/** Fases de alto nivel del bucle de la aplicación (sin mecánicas de juego). */
export type GamePhase = 'loading' | 'menu' | 'playing' | 'paused';

/**
 * Copy del overlay PLACEHOLDER de fin de nivel (E07 part 6): la capa UI
 * escucha `level:completed` y muestra este panel. E08/E19 lo sustituyen por
 * la pantalla real de válvula/balance. Cadena centralizada aquí (regla
 * interim i18n: sin strings nuevos hardcodeados fuera de core/config).
 */
export const LEVEL_COMPLETE_CONFIG = {
  title: 'NIVEL 01 COMPLETADO',
  detail: 'El funicular avanza hacia el puerto. Fin del nivel — demo E07.',
} as const;

/**
 * Game clock (RF-137, E07b phase 1): one simulation delta per frame, owned
 * by `core/time/gameClock`. The raw render delta is replaced by the clamped
 * value below, forced to 0 while paused or with a hidden tab, so no gameplay
 * system advances outside of play.
 */
export const GAME_CLOCK_CONFIG = {
  /**
   * Simulation delta ceiling in seconds (SPEC 13 §11): after a stall or a
   * background tab, no integration step exceeds 0.1 s, so physics, timers
   * and channels can never "teleport" across the gap.
   */
  maxDeltaS: 0.1,
} as const;

/**
 * Reticle frequency readout (RF-007, E07b phase 4): unit label rendered next
 * to the targeted emitter's Hz. Centralized here (interim i18n rule).
 */
export const RETICLE_HZ_CONFIG = {
  /** Unit label, e.g. `42 Hz`. */
  unit: 'Hz',
} as const;

/**
 * Player-facing interaction strings (RF-007 / RF-102, E07b phase 5):
 * prompts shown by `ui/InteractionPrompt`. Centralized here per the interim
 * i18n rule (AGENTS.md rule 4 — no new hardcoded player-facing strings
 * outside core/config). Interactables reference these at registration.
 */
export const INTERACTION_STRINGS = {
  /** Calibration Station display name + action verb (SPEC 05 §2). */
  calibration: { name: 'Estación de Calibración', action: 'Calibrar' },
  /** Key glyph shown while the last input device is keyboard/mouse (SPEC 11 §4). */
  keyGlyph: 'E',
  /** Gamepad glyph shown while the last input device is gamepad (SPEC 11 §4, X). */
  padGlyph: 'X',
} as const;

/** Clases de entidad para registro/debug; sin semántica de género. */
export type EntityKind = 'actor' | 'prop' | 'interactive' | 'scenery' | 'frequency';
