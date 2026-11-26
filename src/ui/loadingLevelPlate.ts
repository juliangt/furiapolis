import { LEVELS, getLevelConfig } from '@/core/config';
import { t } from '@/core/i18n';

/** Diegetic level plate shown on the loading screen (RF-085, issue #122). */
export interface LoadingLevelPlate {
  /** Campaign position label, e.g. "Nivel 3 de 8" (i18n catalog). */
  kicker: string;
  /** Player-facing level name (i18n catalog, `level-0N.name`). */
  name: string;
  /** Vertical cota plate, e.g. "COTA 0 m — PUERTO" (`level-0N.sign.cota`). */
  cota: string;
}

/**
 * Resolve the loading-screen plate for a campaign level. All strings come
 * from the i18n catalog (RF-109) via the level manifest.
 *
 * Defensive: a save resurrecting an unknown level id must never crash the
 * loading screen — unknown ids yield `null` (no plate rendered).
 */
export function loadingLevelPlate(levelId: string): LoadingLevelPlate | null {
  const index = LEVELS.findIndex((entry) => entry.id === levelId);
  if (index === -1) return null;
  const level = getLevelConfig(levelId);
  return {
    kicker: t('loading.level.kicker', { index: index + 1, total: LEVELS.length }),
    name: level.name,
    cota: level.cota,
  };
}
