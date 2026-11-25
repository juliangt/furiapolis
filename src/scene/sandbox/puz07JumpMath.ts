/**
 * PUZ-07-A/B jump-spacing math (E15 N7, issue #16 part 2).
 *
 * Pure, zero three.js / React / Rapier imports — the same discipline as
 * `gravityZones.ts` / `orbitalCameraMath.ts`: the sandbox room
 * (`Puz07Room.tsx`) mounts the platform layout DERIVED HERE and the unit
 * tests validate the SAME numbers, so level geometry and its fairness
 * guarantees cannot drift.
 *
 * Physics model (matches the controller exactly — `Player.tsx`):
 * - Effective gravity inside a 0.3× zone: `JUMP_CONFIG.gravity * scale`.
 * - Jump impulse: `jumpVelocity` = sqrt(2·g·h) with h = `JUMP_CONFIG.jumpHeight`
 *   (1.2 m apex is kept CONSTANT across gravity scales by design — the
 *   controller derives the impulse from the scaled gravity, E15 part 1).
 * - Rise time to apex: t↑ = sqrt(2h/g_eff). Full airtime (landing back at
 *   takeoff height): t = 2·t↑. Part 1's browser measurement (41 airborne
 *   frames ≈ 0.68 s at the sandbox capture rate) sampled the RISE window
 *   plus transition-lerp frames; the closed form below is the exact model
 *   the controller integrates (verified in-browser for part 2 — see the
 *   issue comment).
 * - Landing on a surface `rise` ABOVE the takeoff surface: the descent
 *   covers only (h − rise), so t = t↑ + sqrt(2·(h − rise)/g_eff).
 * - Horizontal reach = airtime · horizontal speed. Air control is NOT
 *   scaled by the zone (RF-054), so run/walk cruise speeds apply whole.
 *
 * Fairness margin: every designed hop must be makeable with ≥ 25 % spare
 * airtime at RUN cruise (6 m/s). Margins at walk speed are reported too —
 * rising hops intentionally require running (this is the acrobatics
 * schoolhouse of N7, SPEC 09 §N7); flat hops stay walk-doable.
 */

import {
  GRAVITY_ZONE_CONFIG,
  JUMP_CONFIG,
  MOVEMENT_CONFIG,
  type Vec3,
} from '@/core/config';

/** Cruise speeds (m/s) from MOVEMENT_CONFIG. */
const MOVEMENT_RUN_SPEED = MOVEMENT_CONFIG.runSpeed;
const MOVEMENT_WALK_SPEED = MOVEMENT_CONFIG.walkSpeed;

// ---------------------------------------------------------------------------
// Design constants (single source for the room layout + the tests)
// ---------------------------------------------------------------------------

/** Designed hop parameters for both PUZ-07 stretches. */
export const PUZ07_HOP = {
  /** Rise per hop in stretch A (m): 58 % of the 1.2 m apex → 0.5 m foot
      clearance over the landing surface at apex. */
  riseM: 0.7,
  /**
   * Edge-to-edge gap per hop (m). Stretch A: LONG jumps (run reach at 0.3×
   * is ~6.2 m over a 0.7 m rise; 4.2 m leaves a 49 % spare-airtime margin
   * at run cruise — and is intentionally NOT walk-reachable: this is the
   * acrobatics schoolhouse, SPEC 09 §N7). Stretch B: 3.0 m flat hops stay
   * walk-doable (the under-walkway traverse is about floaty control, not
   * run-timing).
   */
  aGapM: 4.2,
  bGapM: 3.0,
  /** Floating platform footprint (m): x/y(thickness)/z. */
  platformSize: [2.4, 0.4, 2.4] as Vec3,
  /** Stretch A: number of rising hops from the start pad to the summit. */
  aHops: 7,
  /** Stretch B: number of flat pads under the inverted walkway. */
  bHops: 5,
  /**
   * Minimum spare-airtime fraction at run cruise for a hop to be "fair".
   * 25 % means the player can be 20 % late on the stick and still land.
   */
  minRunMargin: 0.25,
  /** Low-gravity scale the course is calibrated for (SPEC 06 §1.1 min). */
  gravityScale: GRAVITY_ZONE_CONFIG.minScale,
  /** Start-pad top height (m) — the pad is a 0.5 m pedestal on the floor. */
  startTopM: 0.5,
} as const;

/** Center-to-center spacing of a stretch: platform depth + that stretch's gap. */
export const PUZ07_A_PITCH_M =
  PUZ07_HOP.platformSize[0] + PUZ07_HOP.aGapM;
export const PUZ07_B_PITCH_M =
  PUZ07_HOP.platformSize[0] + PUZ07_HOP.bGapM;

// ---------------------------------------------------------------------------
// Kinematics (pure)
// ---------------------------------------------------------------------------

/** Effective gravity magnitude (m/s²) at a zone scale. */
export function effectiveGravity(scale: number): number {
  return JUMP_CONFIG.gravity * scale;
}

/** Jump impulse (m/s) to reach `JUMP_CONFIG.jumpHeight` at `scale`. */
export function jumpImpulse(scale: number): number {
  return Math.sqrt(2 * effectiveGravity(scale) * JUMP_CONFIG.jumpHeight);
}

/** Rise time to apex (s) at `scale`. */
export function riseTimeS(scale: number): number {
  return jumpImpulse(scale) / effectiveGravity(scale);
}

/** Full airtime (s) landing back at takeoff height, at `scale`. */
export function airtimeS(scale: number): number {
  return 2 * riseTimeS(scale);
}

/**
 * Airtime (s) of a jump landing `riseM` ABOVE the takeoff surface (the
 * descent phase is shortened by the rise). Must satisfy riseM ≤ apex.
 */
export function airtimeToRiseS(riseM: number, scale: number): number {
  const g = effectiveGravity(scale);
  const drop = JUMP_CONFIG.jumpHeight - riseM;
  return riseTimeS(scale) + Math.sqrt((2 * drop) / g);
}

/** Horizontal distance (m) covered drifting at `speed` for `t` seconds. */
export function reachM(t: number, speed: number): number {
  return t * speed;
}

// ---------------------------------------------------------------------------
// Hop validation (pure — consumed by tests AND by dev diagnostics)
// ---------------------------------------------------------------------------

export interface HopSpec {
  /** Edge-to-edge horizontal gap (m). */
  gapM: number;
  /** Landing-surface rise over the takeoff surface (m; 0 = flat). */
  riseM: number;
}

export interface HopReport {
  /** Available airtime for the hop (s). */
  airtimeS: number;
  /** Airtime the gap needs at `speed` (s). */
  neededS: number;
  /** Spare-airtime fraction at run cruise (≥ 0; higher = fairer). */
  runMargin: number;
  /** Spare-airtime fraction at walk cruise. */
  walkMargin: number;
  /** Foot clearance over the landing surface at apex (m). */
  clearanceM: number;
  /** True when the run margin meets `minRunMargin` and the rise is clearable. */
  ok: boolean;
}

/** Validates one hop against the fairness budget. */
export function evaluateHop(hop: HopSpec, scale: number): HopReport {
  const airtime = airtimeToRiseS(hop.riseM, scale);
  const needed = hop.gapM / MOVEMENT_RUN_SPEED;
  const runMargin = airtime / needed - 1;
  const walkNeeded = hop.gapM / MOVEMENT_WALK_SPEED;
  const walkMargin = airtime / walkNeeded - 1;
  const clearance = JUMP_CONFIG.jumpHeight - hop.riseM;
  return {
    airtimeS: airtime,
    neededS: needed,
    runMargin,
    walkMargin,
    clearanceM: clearance,
    ok: runMargin >= PUZ07_HOP.minRunMargin && clearance >= 0.3,
  };
}

// ---------------------------------------------------------------------------
// Layout derivation (pure — the room mounts EXACTLY these transforms)
// ---------------------------------------------------------------------------

export interface PlatformPlacement {
  /** World-space center of the platform block. */
  position: Vec3;
  /** World-space Y of the walkable TOP surface (for trigger/checkpoint pads). */
  topY: number;
}

/**
 * Stretch A platforms: `aHops` rising pads along +X from the start pad
 * (start pad center at x = 0, its top at `startTopM`). Hop i lands at
 * x = i · pitch, top = startTop + i · rise.
 */
export function stretchAPlatforms(): PlatformPlacement[] {
  const tops: PlatformPlacement[] = [];
  for (let i = 1; i <= PUZ07_HOP.aHops; i++) {
    const topY = PUZ07_HOP.startTopM + i * PUZ07_HOP.riseM;
    tops.push({
      position: [i * PUZ07_A_PITCH_M, topY - PUZ07_HOP.platformSize[1] / 2, 0],
      topY,
    });
  }
  return tops;
}

/**
 * Stretch B pads: `bHops` FLAT pads continuing along +X from the stretch-A
 * summit (hop aHops), under the inverted walkway. Flat hops keep the summit
 * height — the "walk under the walkway" stretch is about floaty control,
 * not more climbing.
 */
export function stretchBPads(): PlatformPlacement[] {
  const pads: PlatformPlacement[] = [];
  const summitX = PUZ07_HOP.aHops * PUZ07_A_PITCH_M;
  const summitTop = PUZ07_HOP.startTopM + PUZ07_HOP.aHops * PUZ07_HOP.riseM;
  for (let k = 1; k <= PUZ07_HOP.bHops; k++) {
    const x = summitX + k * PUZ07_B_PITCH_M;
    pads.push({
      position: [x, summitTop - PUZ07_HOP.platformSize[1] / 2, 0],
      topY: summitTop,
    });
  }
  return pads;
}

/** X of the stretch-B landing ledge (one more pitch past the last pad). */
export function stretchBLandingX(): number {
  return (
    PUZ07_HOP.aHops * PUZ07_A_PITCH_M +
    (PUZ07_HOP.bHops + 1) * PUZ07_B_PITCH_M
  );
}

/** Top Y of the stretch-A summit (= stretch-B pad height). */
export function summitTopY(): number {
  return PUZ07_HOP.startTopM + PUZ07_HOP.aHops * PUZ07_HOP.riseM;
}
