/**
 * Player-facing text catalog (RF-109, SPEC 11 §6, issue #40 E07e part 1).
 *
 * ONE source for every string the player reads: HUD, loading screen,
 * diegetic signs, config label tables. `core/config` label tables consume
 * this module (i18n is a leaf below config); `ui/` and `scene/` resolve
 * catalog keys via `t` at render.
 *
 * Leaf module: imports nothing but its own dictionary (dependency
 * invariant — safe for any layer to depend on it).
 */

import { ES_AR_DICTIONARY, type TranslationKey } from './es-AR';

export type { TranslationKey, ES_AR_DICTIONARY };

/** Interpolation parameter values (strings or numbers). */
export type TranslationParams = Record<string, string | number>;

/**
 * Resolve a catalog key to its es-AR text, interpolating `{param}` tokens.
 * `TranslationKey | (string & {})` keeps full autocomplete/compile checking
 * for literal keys while still accepting dynamically-built keys (level sign
 * keys from validated level data — RF-139 enforces they are catalog keys).
 * An unknown key renders the key itself (loud, visible string, never a
 * blank plate).
 */
export function t(key: TranslationKey | (string & {}), params?: TranslationParams): string {
  const template = ES_AR_DICTIONARY[key as TranslationKey] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/** Whether a (possibly dynamic) string is a known catalog key. */
export function isTranslationKey(value: string): value is TranslationKey {
  return value in ES_AR_DICTIONARY;
}
