/**
 * Water-chamber tuning (E12 N4, issue #13 part 1 — SPEC 09 §N4).
 *
 * Defaults only: each chamber/platform instance overrides per puzzle via
 * its data config. The water NEVER damages (SPEC 09 §N4); these numbers
 * govern how fast sealed-chamber levels move and how floating decks ride.
 */
export const WATER_CONFIG = {
  /**
   * Default pump rate magnitude, m/s (fill AND drain). Kept modest so the
   * kinematic float decks move well inside the collision-safe band (the
   * per-frame deck delta at 60 Hz is 2 cm at this rate — no tunneling).
   */
  pumpRate: 1.2,
  /** Max allowed pump rate, m/s (level-data validator ceiling, DoD 1). */
  maxPumpRate: 2.5,
  /**
   * Freeboard default: how far a floating deck's TOP rides ABOVE the
   * surface, meters (walkable deck stays dry). Deck draft derives from
   * thickness minus this.
   */
  deckFreeboard: 0.12,
  /** Water plane tint (translucent graybox water). */
  surfaceColor: '#3e7f96',
  /** Water plane opacity (cheap translucent plane — no sim, no shader). */
  surfaceOpacity: 0.55,
} as const;
