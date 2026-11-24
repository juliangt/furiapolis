/**
 * Subtitle timing configuration (RF-093, SPEC 10 §6, issue #41 part 3).
 * Pure constants plus the line-duration rule; no three.js / React / DOM
 * dependencies (core/config is a leaf of the dependency invariant).
 */

/** RF-093 subtitle timing parameters. */
export const SUBTITLE_CONFIG = {
  /** Minimum display time per line, in ms. */
  minLineMs: 2000,
  /** Extra ms granted per full 15-character chunk of the resolved text. */
  msPer15Chars: 1000,
  /** Chunk size the extra time is metered on. */
  charsPerChunk: 15,
} as const;

/**
 * RF-093 rule: a subtitle line stays on screen for at least 2 s, plus 1 s
 * for every 15 characters (any partial chunk counts as a full one, so
 * longer lines are always fully readable). The duration is computed from
 * the RESOLVED text (catalog string after `t()`), never from the raw key.
 */
export function subtitleLineDurationMs(text: string): number {
  const chars = [...text.trim()].length;
  const chunks = Math.ceil(chars / SUBTITLE_CONFIG.charsPerChunk);
  return SUBTITLE_CONFIG.minLineMs + chunks * SUBTITLE_CONFIG.msPer15Chars;
}
