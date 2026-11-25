/**
 * CREDITS config (E17 part 5, issue #18 / SPEC 10 §4: each ending ends with
 * credits). Pure DATA — the scroll overlay (`ui/EndingFlowOverlay.tsx`)
 * renders the catalog keys in order (RF-109: no strings in ui/). The credit
 * LINES are production copy — every value is `[PLACEHOLDER]`-marked in the
 * catalog, exactly like the ending title cards and story beats.
 *
 * Data-driven: adding/moving a credit line is a config+catalog edit, never a
 * component change. `validateCreditsKeys` is the compile-time-ish guard the
 * config test uses to fail on a key missing from the catalog.
 */

export interface CreditsSection {
  /** i18n key of the section heading (e.g. "DIRECCIÓN"). */
  headingKey: string;
  /** i18n keys of the section's credit lines, in render order. */
  lineKeys: string[];
}

export const CREDITS_CONFIG = {
  /** Full scroll duration (CSS animation is driven by this via ui.css var). */
  scrollMs: 26000,
  /** Static hold after the scroll finishes before auto-advancing (ms). */
  holdMs: 1500,
  sections: [
    {
      headingKey: 'credits.heading.game',
      lineKeys: ['credits.line.game.1', 'credits.line.game.2'],
    },
    {
      headingKey: 'credits.heading.direction',
      lineKeys: ['credits.line.direction.1'],
    },
    {
      headingKey: 'credits.heading.design',
      lineKeys: ['credits.line.design.1', 'credits.line.design.2'],
    },
    {
      headingKey: 'credits.heading.programming',
      lineKeys: ['credits.line.programming.1', 'credits.line.programming.2'],
    },
    {
      headingKey: 'credits.heading.art',
      lineKeys: ['credits.line.art.1', 'credits.line.art.2'],
    },
    {
      headingKey: 'credits.heading.audio',
      lineKeys: ['credits.line.audio.1'],
    },
    {
      headingKey: 'credits.heading.thanks',
      lineKeys: ['credits.line.thanks.1', 'credits.line.thanks.2'],
    },
  ],
} as const;

/** All i18n keys the credits consume, flattened (guard-test input). */
export function creditsKeys(): string[] {
  return CREDITS_CONFIG.sections.flatMap((section) => [section.headingKey, ...section.lineKeys]);
}
