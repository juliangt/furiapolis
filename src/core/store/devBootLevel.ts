import { LEVELS } from '../config';

/**
 * Dev-only boot-level override (`?level=level-02`, E10 part 1): read the
 * query string in development builds so the campaign boots straight into a
 * manifest level for traversal verification. Statically dev-gated —
 * production builds always return `null` and never read the query string.
 * Unknown ids are ignored (fail-safe).
 *
 * Shared by the app entry (boot override) and `menuStore.startNewGame`
 * (so "Nueva partida" from the menu honors the same override instead of
 * rewinding to level 1 and silently discarding it).
 */
export const readDevBootLevelId = (): string | null => {
  // `typeof window` guard: store unit tests run in a plain Node environment
  // where there is no location to read (the override is meaningless there).
  if (!import.meta.env.DEV || typeof window === 'undefined') return null;
  const id = new URLSearchParams(window.location.search).get('level');
  return id !== null && LEVELS.some((entry) => entry.id === id) ? id : null;
};
