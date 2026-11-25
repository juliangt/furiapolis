/**
 * Constantes globales y tipos compartidos del núcleo.
 * Este módulo NO depende de Three.js ni de React (núcleo puro).
 */

import { t } from '@/core/i18n';

/** Tupla numérica base usada por configs y entidades (independiente de Three.js). */
export type Vec3 = [number, number, number];

export const GAME_CONFIG = {
  title: t('game.title'),
  tagline: t('game.tagline'),
  version: '0.1.0',
} as const;

/** Fases de alto nivel del bucle de la aplicación (sin mecánicas de juego). */
export type GamePhase = 'loading' | 'menu' | 'playing' | 'paused';

/**
 * Copy del overlay de fin de demo (E07e part 3): la capa UI escucha
 * `level:completed` y muestra el panel SOLO cuando no hay nivel siguiente
 * (fin de la demo — con la campaña v0, terminar N1). E08/E19 lo sustituyen
 * por la pantalla real de válvula/balance. Las cadenas viven en el catálogo
 * (`campaign.demoEnd.*`, RF-109) y se resuelven en el propio overlay.
 */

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
 * to the targeted emitter's Hz (language-independent unit).
 */
export const RETICLE_HZ_CONFIG = {
  /** Unit label, e.g. `42 Hz`. */
  unit: 'Hz',
} as const;

/**
 * Player-facing interaction strings (RF-007 / RF-102, E07b phase 5):
 * prompts shown by `ui/InteractionPrompt`. Values resolve from the i18n
 * catalog (RF-109); interactables reference these at registration.
 */
export const INTERACTION_STRINGS = {
  /** Calibration Station display name + action verb (SPEC 05 §2). */
  calibration: { name: t('interaction.calibration.name'), action: t('interaction.calibration.action') },
  /** Balance Valve display name + action verb (SPEC 05 §4.1, E08 part 4). */
  balance: { name: t('interaction.balance.name'), action: t('interaction.balance.action') },
  /** E15 part 4 (issue #16): PUZ-07-D relay lever (Varga's lab). */
  labLever: { name: t('interaction.labLever.name'), action: t('interaction.labLever.action') },
  // Action glyphs are NOT stored here anymore: `core/input` resolves them
  // per last-used device (SPEC 11 §6, issue #40 E07e part 2).
} as const;

/** Clases de entidad para registro/debug; sin semántica de género. */
export type EntityKind = 'actor' | 'prop' | 'interactive' | 'scenery' | 'frequency';
