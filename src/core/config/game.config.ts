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

/** Clases de entidad para registro/debug; sin semántica de género. */
export type EntityKind = 'actor' | 'prop' | 'interactive' | 'scenery' | 'frequency';
