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

/** Clases de entidad para registro/debug; sin semántica de género. */
export type EntityKind = 'actor' | 'prop' | 'interactive' | 'scenery' | 'frequency';
