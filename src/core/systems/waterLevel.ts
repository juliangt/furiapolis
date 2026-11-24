/**
 * Pure water-chamber math (E12 N4, issue #13 part 1 — SPEC 09 §N4 water
 * rule): sealed-chamber water level animated by pump commands, plus the
 * floatation mapping that raises/lowers floating platforms.
 *
 * Zero three.js / React / Rapier imports: deterministic, fully unit-testable
 * rules only, state held by the caller — same pattern as `carrier.ts` /
 * `harmony.ts`. The scene-side family (`scene/WaterChamber.tsx`) composes
 * this with a translucent water plane and floating platforms; nothing here
 * knows about rendering or physics.
 *
 * Model: a pump command −1 (drain) / 0 (hold) / +1 (fill) moves the water
 * SURFACE level at a rate-limited speed (m/s), clamped to the chamber's
 * `[minLevel, maxLevel]` band. Puzzle wiring drives the command from a
 * pump receiver's `currentEffect` (injected direction: phase +1 fills,
 * phase −1 drains, no effect = hold — the same receiver-effect path every
 * puzzle uses, SPEC 03). The level NEVER jumps: identical (state, config,
 * dt, pump) sequences always produce identical motion, which is what the
 * collision-tunneling guarantee rests on (rate-capped kinematic motion,
 * SPEC 13 §5 carry contract).
 *
 * Water rule (SPEC 09 §N4): water NEVER damages; Kael never swims — deep
 * tanks are unreachable (geometry), sheets ≤ 0.5 m are wadeable at 60 %
 * speed. The constants below are the single source of truth for that rule;
 * the movement side reads them via `probeWadeDepth` + `wadeSpeedScale`
 * (live sheet registration in `core/systems/wadeRegistry.ts`).
 */

// ---------------------------------------------------------------------------
// Constants (SPEC 09 §N4 water rule)
// ---------------------------------------------------------------------------

/** Deepest wadeable sheet, meters. Deeper water is never entered. */
export const WADE_MAX_DEPTH_M = 0.5;
/** Movement speed multiplier while wading (SPEC 09 §N4: 60 %). */
export const WADE_SPEED_SCALE = 0.6;

// ---------------------------------------------------------------------------
// Wade probe (player-movement side of the water rule)
// ---------------------------------------------------------------------------

/** Static XZ footprint + floor of a wadeable sheet (level data). */
export interface WadeSheet {
  /** Sheet center, world XZ (m). */
  centerX: number;
  centerZ: number;
  /** Sheet half-extents, meters. */
  halfX: number;
  halfZ: number;
  /** Ground level under the sheet (chamber floor), world Y (m). */
  floorY: number;
}

/**
 * How deep the player's FEET are submerged in a sheet, meters (0 = dry).
 *
 * Wading applies when the feet are inside the sheet's XZ footprint and below
 * the surface. The depth is measured from the FEET (surface − feet Y), not
 * from the floor: stepping off a ledge into the sheet reads the actual
 * submersion at the feet. A positive depth ≤ `WADE_MAX_DEPTH_M` is a legal
 * wade (60 % speed, jump allowed); deeper sheets must be unreachable by
 * level geometry (rejas/barandillas — level-data responsibility, SPEC 09
 * §N4), so the movement rule simply scales any positive depth.
 */
export function probeWadeDepth(
  sheet: WadeSheet,
  surfaceY: number,
  feetX: number,
  feetY: number,
  feetZ: number,
): number {
  const insideXZ =
    Math.abs(feetX - sheet.centerX) <= sheet.halfX &&
    Math.abs(feetZ - sheet.centerZ) <= sheet.halfZ;
  if (!insideXZ) return 0;
  return Math.max(0, surfaceY - feetY);
}

/**
 * Speed scale for a wade depth (meters): `WADE_SPEED_SCALE` (60 %) while
 * actually submerged, 1 when dry. Jumping is never restricted by this rule.
 */
export function wadeSpeedScale(depth: number): number {
  return depth > 0 ? WADE_SPEED_SCALE : 1;
}

// ---------------------------------------------------------------------------
// Water level cycle
// ---------------------------------------------------------------------------

/** Water chamber configuration (units: meters, seconds). */
export interface WaterChamberConfig {
  /** Water surface Y when fully drained (chamber floor level). */
  minLevel: number;
  /** Water surface Y when completely full. */
  maxLevel: number;
  /**
   * Pump rate magnitude, m/s — the rate limit for BOTH filling and
   * draining (collision safety: kinematic floats never move faster than
   * this, so per-frame deck deltas stay far below any tunneling threshold).
   */
  rate: number;
}

/**
 * Mutable water-level state, owned by the scene (frame code mutates refs;
 * never React state — AGENTS.md rule 1). `tickWaterLevel` advances it in
 * place.
 */
export interface WaterLevelState {
  /** Current water SURFACE level, world Y (m). */
  level: number;
  /** Instantaneous surface velocity, m/s (0 = holding or at a clamp). */
  velocity: number;
  /** Current pump sense: +1 filling, −1 draining, 0 holding. */
  direction: -1 | 0 | 1;
}

/**
 * Creates the initial water-level state (resting at `startLevel`, holding).
 * `startLevel` is clamped into the chamber band.
 */
export function createWaterLevel(
  config: WaterChamberConfig,
  startLevel: number,
): WaterLevelState {
  return {
    level: clampLevel(config, startLevel),
    velocity: 0,
    direction: 0,
  };
}

/**
 * Advances the water level by `dt` seconds in place (and returns it).
 *
 * Pump command −1/0/+1 sets the sense; the surface moves at `config.rate`
 * (capped at the clamp it is heading into — velocity reads 0 there) and 0
 * while holding. Non-positive dt (paused frame, RF-137) is ignored. The
 * level changes CONTINUOUSLY: rate-limited steps are the tunneling safety
 * property, so this function never applies instantaneous offsets.
 */
export function tickWaterLevel(
  state: WaterLevelState,
  config: WaterChamberConfig,
  dt: number,
  pump: -1 | 0 | 1,
): WaterLevelState {
  const direction = pump === 0 ? 0 : pump;
  state.direction = direction;

  if (dt <= 0 || direction === 0 || config.rate <= 0) {
    state.velocity = 0;
    return state;
  }

  const step = config.rate * dt;
  const next = state.level + direction * step;
  if (direction === 1) {
    if (next >= config.maxLevel) {
      state.level = config.maxLevel;
      state.velocity = 0;
      return state;
    }
  } else if (next <= config.minLevel) {
    state.level = config.minLevel;
    state.velocity = 0;
    return state;
  }
  state.level = next;
  state.velocity = config.rate;
  return state;
}

/** Clamp helper used at creation so a bad start never escapes the band. */
function clampLevel(config: WaterChamberConfig, level: number): number {
  return Math.min(config.maxLevel, Math.max(config.minLevel, level));
}

// ---------------------------------------------------------------------------
// Floatation mapping
// ---------------------------------------------------------------------------

/**
 * World Y of a floating deck CENTER given the current water surface:
 * the deck rides `draft` meters below the surface (a rigid, kinematic
 * buoy — no physics sim, SPEC 09 §N4: the water level moves platforms).
 * Positive draft = more submerged; the mapping is exact so platform tops
 * stay a fixed freeboard above the water at all times.
 */
export function floatDeckCenterY(waterLevel: number, draft: number): number {
  return waterLevel - draft;
}
