import { describe, expect, it } from 'vitest';
import { JUMP_CONFIG, MOVEMENT_CONFIG } from '@/core/config';
import {
  PUZ07_A_PITCH_M,
  PUZ07_B_PITCH_M,
  PUZ07_HOP,
  airtimeS,
  airtimeToRiseS,
  effectiveGravity,
  evaluateHop,
  jumpImpulse,
  reachM,
  stretchAPlatforms,
  stretchBLandingX,
  stretchBPads,
  summitTopY,
} from './puz07JumpMath';

const SCALE = PUZ07_HOP.gravityScale; // 0.3

describe('PUZ-07 jump kinematics (issue #16 part 2)', () => {
  it('effective gravity is JUMP_CONFIG.gravity × scale', () => {
    expect(effectiveGravity(0.3)).toBeCloseTo(6, 10);
  });

  it('keeps the SPEC apex height constant across gravity scales', () => {
    // The controller derives the impulse so apex == jumpHeight at ANY scale
    // (E15 part 1). Verify the impulse/kinematics agree at both extremes.
    for (const scale of [0.3, 1, 2]) {
      const g = effectiveGravity(scale);
      const v0 = jumpImpulse(scale);
      // Apex from the impulse: v0² / 2g must equal the configured height.
      expect(v0 ** 2 / (2 * g)).toBeCloseTo(JUMP_CONFIG.jumpHeight, 10);
    }
  });

  it('full airtime at 0.3× matches the closed form 2·sqrt(2h/g)', () => {
    const expected = 2 * Math.sqrt((2 * JUMP_CONFIG.jumpHeight) / effectiveGravity(SCALE));
    expect(airtimeS(SCALE)).toBeCloseTo(expected, 10);
    // ~1.26 s: almost 2× the 1-g airtime (0.69 s) — the floaty feel.
    expect(airtimeS(SCALE)).toBeGreaterThan(1.8 * airtimeS(1));
  });

  it('rising hops shorten only the descent phase', () => {
    const t = airtimeToRiseS(PUZ07_HOP.riseM, SCALE);
    const descent = t - Math.sqrt((2 * JUMP_CONFIG.jumpHeight) / effectiveGravity(SCALE));
    // Descent covers (apex − rise) metres.
    expect(descent).toBeCloseTo(
      Math.sqrt((2 * (JUMP_CONFIG.jumpHeight - PUZ07_HOP.riseM)) / effectiveGravity(SCALE)),
      10,
    );
  });

  it('reach is airtime × speed (air control unscaled, RF-054)', () => {
    expect(reachM(1.2, 5)).toBeCloseTo(6, 10);
  });
});

describe('PUZ-07 hop fairness (part 2 design guarantees)', () => {
  const risingA = { gapM: PUZ07_HOP.aGapM, riseM: PUZ07_HOP.riseM };
  const flatB = { gapM: PUZ07_HOP.bGapM, riseM: 0 };

  it('every designed stretch-A rising hop meets the run-margin + clearance budget', () => {
    const report = evaluateHop(risingA, SCALE);
    expect(report.ok).toBe(true);
    expect(report.runMargin).toBeGreaterThanOrEqual(PUZ07_HOP.minRunMargin);
    expect(report.clearanceM).toBeGreaterThanOrEqual(0.3);
  });

  it('stretch-A hops are LONG: not walk-reachable, comfortably run-reachable', () => {
    const report = evaluateHop(risingA, SCALE);
    // Run cruise leaves ≥ 25 % spare airtime...
    expect(report.runMargin).toBeGreaterThanOrEqual(PUZ07_HOP.minRunMargin);
    // ...but walking cannot cover the gap (the acrobatics schoolhouse bar).
    expect(report.walkMargin).toBeLessThan(0);
    // The gap is most of the run reach (a LONG jump, not a stroll).
    expect(PUZ07_HOP.aGapM).toBeGreaterThan(
      0.6 * reachM(airtimeToRiseS(PUZ07_HOP.riseM, SCALE), MOVEMENT_CONFIG.runSpeed),
    );
  });

  it('flat stretch-B hops clear the budget and stay walk-doable', () => {
    const report = evaluateHop(flatB, SCALE);
    expect(report.ok).toBe(true);
    expect(report.walkMargin).toBeGreaterThanOrEqual(0.2);
    // Flat airtime is strictly longer than rising airtime.
    expect(report.airtimeS).toBeGreaterThan(evaluateHop(risingA, SCALE).airtimeS);
  });

  it('the designed gaps leave ≥ 25 % spare time at run cruise', () => {
    const airtime = airtimeToRiseS(PUZ07_HOP.riseM, SCALE);
    const neededA = PUZ07_HOP.aGapM / MOVEMENT_CONFIG.runSpeed;
    const neededB = PUZ07_HOP.bGapM / MOVEMENT_CONFIG.runSpeed;
    expect(airtime / neededA - 1).toBeGreaterThanOrEqual(PUZ07_HOP.minRunMargin);
    expect(airtimeS(SCALE) / neededB - 1).toBeGreaterThanOrEqual(PUZ07_HOP.minRunMargin);
  });
});

describe('PUZ-07 layout derivation (the room mounts exactly this)', () => {
  it('pitches are platform depth + the stretch gap', () => {
    expect(PUZ07_A_PITCH_M).toBe(PUZ07_HOP.platformSize[0] + PUZ07_HOP.aGapM);
    expect(PUZ07_B_PITCH_M).toBe(PUZ07_HOP.platformSize[0] + PUZ07_HOP.bGapM);
  });

  it('stretch A: aHops platforms, each one pitch further and one rise higher', () => {
    const pads = stretchAPlatforms();
    expect(pads).toHaveLength(PUZ07_HOP.aHops);
    pads.forEach((pad, i) => {
      expect(pad.position[0]).toBeCloseTo((i + 1) * PUZ07_A_PITCH_M, 10);
      expect(pad.topY).toBeCloseTo(PUZ07_HOP.startTopM + (i + 1) * PUZ07_HOP.riseM, 10);
      // Block center sits half-thickness below the walkable top.
      expect(pad.position[1]).toBeCloseTo(pad.topY - PUZ07_HOP.platformSize[1] / 2, 10);
    });
  });

  it('stretch B: flat pads continuing from the summit at summit height', () => {
    const pads = stretchBPads();
    expect(pads).toHaveLength(PUZ07_HOP.bHops);
    const summitX = PUZ07_HOP.aHops * PUZ07_A_PITCH_M;
    pads.forEach((pad, k) => {
      expect(pad.topY).toBeCloseTo(summitTopY(), 10);
      expect(pad.position[0]).toBeCloseTo(summitX + (k + 1) * PUZ07_B_PITCH_M, 10);
    });
    // The landing ledge sits one more B pitch past the last pad.
    expect(stretchBLandingX()).toBeCloseTo(
      summitX + (PUZ07_HOP.bHops + 1) * PUZ07_B_PITCH_M,
      10,
    );
  });

  it('the gap onto the stretch-B landing ledge is a validated flat hop', () => {
    // The LAST hop of B lands on the ledge (bHops+1 in pitch terms); make
    // sure the flat-hop validation covers it, not only the pads.
    const report = evaluateHop({ gapM: PUZ07_HOP.bGapM, riseM: 0 }, SCALE);
    expect(report.ok).toBe(true);
  });
});
