import { describe, expect, it } from 'vitest';
import {
  hopGapM,
  hopPlatformEdges,
  hopWindowS,
  TIMING_JUMP_LIMITS,
} from './timingJumps';

/**
 * PUZ-03-C lane geometry mirrored from `scene/levels/level-03/level-03.data.ts`
 * (`LEVEL_03_HOPS`): a takeoff container parked over the river (north edge
 * z −15.5) and two oscillating shuttle containers. The tests prove the SPEC 09
 * §N3 fairness constraints on the SHIPPED numbers, Balanza extremes included.
 */

/** Static takeoff: released crane container 2 (center z −14, depth 3). */
const TAKEOFF_NORTH_EDGE = hopPlatformEdges(-14, 3).northZ; // −15.5
const SHUTTLE_DEPTH = 2.6;

const SHUTTLE_1 = { nearZ: -18.2, farZ: -20.8 };
const SHUTTLE_2 = { nearZ: -23.7, farZ: -25.9 };
const QUAY_EDGE_Z = -26; // north quay inner edge

/** Cruise + Balanza `platform-cycle` extremes (SPEC 05 §4.2 matrix). */
const CRUISE = 1.4;
const SCALE_CRISTAL = 1.15;
const SCALE_HIERRO = 0.85;

function gapOverRange(minGapM: number, maxGapM: number, speed: number, dwellS: number): number {
  return hopWindowS(minGapM, maxGapM, speed, dwellS);
}

describe('timingJumps (PUZ-03-C fairness, SPEC 09 §N3)', () => {
  it('hop 1 (takeoff → shuttle 1) stays within the §10 gap band', () => {
    const south = hopPlatformEdges(SHUTTLE_1.nearZ, SHUTTLE_DEPTH).southZ;
    const gapMin = hopGapM(TAKEOFF_NORTH_EDGE, south);
    const gapMax = hopGapM(TAKEOFF_NORTH_EDGE, hopPlatformEdges(SHUTTLE_1.farZ, SHUTTLE_DEPTH).southZ);
    expect(gapMin).toBeGreaterThanOrEqual(1);
    expect(gapMin).toBeLessThanOrEqual(TIMING_JUMP_LIMITS.maxCrossableGapM);
    // At the far extreme the hop is deliberately unjumpable (timing read).
    expect(gapMax).toBeGreaterThan(TIMING_JUMP_LIMITS.maxCrossableGapM);
    // Window while the gap is ≤ 3.5 m: ≥ 0.25 s at every Balanza speed.
    for (const scale of [SCALE_HIERRO, 1, SCALE_CRISTAL]) {
      const windowS = gapOverRange(gapMin, TIMING_JUMP_LIMITS.maxCrossableGapM, CRUISE * scale, 0.6);
      expect(windowS).toBeGreaterThanOrEqual(TIMING_JUMP_LIMITS.minWindowS);
    }
  });

  it('hop 2 (shuttle 1 → shuttle 2) never overlaps and keeps a fair window', () => {
    // Worst-case interpenetration check (independent phases): shuttle 2 at its
    // near extreme must stay NORTH of shuttle 1 at its far extreme.
    const s1NorthMin = hopPlatformEdges(SHUTTLE_1.farZ, SHUTTLE_DEPTH).northZ;
    const s2SouthMax = hopPlatformEdges(SHUTTLE_2.nearZ, SHUTTLE_DEPTH).southZ;
    const worstCaseGap = hopGapM(s1NorthMin, s2SouthMax);
    expect(worstCaseGap).toBeGreaterThanOrEqual(0.2); // no overlap, small margin

    // Window band: the platforms approach each other at up to 2× cruise, so
    // the worst relative speed doubles at scale 1 (and 2×0.85/1.15 with the
    // Balanza). The dwell on BOTH shuttles pads the window; we credit one.
    const minGap = worstCaseGap;
    const s1NorthMax = hopPlatformEdges(SHUTTLE_1.nearZ, SHUTTLE_DEPTH).northZ;
    const s2SouthMin = hopPlatformEdges(SHUTTLE_2.farZ, SHUTTLE_DEPTH).southZ;
    const maxGap = hopGapM(s1NorthMax, s2SouthMin);
    expect(maxGap).toBeGreaterThan(TIMING_JUMP_LIMITS.maxCrossableGapM); // timing read exists
    for (const scale of [SCALE_HIERRO, 1, SCALE_CRISTAL]) {
      const windowS = gapOverRange(minGap, TIMING_JUMP_LIMITS.maxCrossableGapM, 2 * CRUISE * scale, 0.6);
      expect(windowS).toBeGreaterThanOrEqual(TIMING_JUMP_LIMITS.minWindowS);
    }
  });

  it('hop 3 (shuttle 2 → north quay) is a step at the far extreme', () => {
    // At shuttle 2's far extreme the deck hangs over the quay edge: the gap
    // to the landing quay is ≤ the crossable limit (a drop, not a timed read).
    const s2North = hopPlatformEdges(SHUTTLE_2.farZ, SHUTTLE_DEPTH).northZ;
    const gapFar = hopGapM(s2North, QUAY_EDGE_Z);
    expect(Math.abs(gapFar)).toBeLessThanOrEqual(TIMING_JUMP_LIMITS.maxCrossableGapM);
  });

  it('exposes the §10 / §N3 limits verbatim', () => {
    expect(TIMING_JUMP_LIMITS.maxCrossableGapM).toBe(3.5);
    expect(TIMING_JUMP_LIMITS.minWindowS).toBe(0.25);
  });
});
