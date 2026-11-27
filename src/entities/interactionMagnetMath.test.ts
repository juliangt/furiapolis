import { describe, expect, it } from 'vitest';
import { MAGNET_CONFIG } from '@/core/config';
import {
  magnetPositionBias,
  magnetStandOff,
  magnetTargetYaw,
  resolveMagnet,
  type MagnetPlayerState,
  type MagnetTuning,
} from './interactionMagnetMath';

/**
 * Interaction-magnet pure math coverage (issue #163): target-yaw convention,
 * stand-off geometry, capped exponential slide bias and the full suspension
 * gate matrix (grounded / movementLocked / idle-input / radius / angle).
 */

/** Default idle, grounded player at the origin facing -Z (yaw = π). */
function player(overrides: Partial<MagnetPlayerState> = {}): MagnetPlayerState {
  return {
    playerX: 0,
    playerZ: 0,
    yaw: Math.PI, // facing -Z (toward the default candidate below)
    speedMps: 0,
    moveInput: 0,
    grounded: true,
    movementLocked: false,
    ...overrides,
  };
}

/** Tuning with the production values (tests override single fields). */
const tuning: MagnetTuning = { ...MAGNET_CONFIG };

describe('magnetTargetYaw', () => {
  it('points from the player toward the target (Player atan2(vx, vz) convention)', () => {
    // Target straight ahead on -Z: yaw = atan2(0, -2) = π.
    expect(magnetTargetYaw(0, 0, 0, -2, 0)).toBeCloseTo(Math.PI, 6);
    // Target on +X: yaw = atan2(1, 0) = π/2.
    expect(magnetTargetYaw(0, 0, 1, 0, 0)).toBeCloseTo(Math.PI / 2, 6);
    // Target on +Z: yaw = 0.
    expect(magnetTargetYaw(0, 0, 0, 3, Math.PI)).toBeCloseTo(0, 6);
  });

  it('falls back to the player yaw for the degenerate same-point case', () => {
    expect(magnetTargetYaw(1, 2, 1, 2, 0.7)).toBe(0.7);
  });
});

describe('magnetStandOff', () => {
  it('places the stand-off point standOffM from the target, on the player side', () => {
    // Player 3 m in front of the target (target at -Z side of player):
    // stand-off sits 1 m from the target along the same line.
    const point = magnetStandOff(0, -3, 0, 0, 1);
    expect(point.x).toBeCloseTo(0, 6);
    expect(point.z).toBeCloseTo(-2, 6);
  });

  it('keeps the lateral direction when the approach is sideways', () => {
    // Player 2 m due east of the target → stand-off 1 m east of it.
    const point = magnetStandOff(5, 0, 7, 0, 1);
    expect(point.x).toBeCloseTo(6, 6);
    expect(point.z).toBeCloseTo(0, 6);
  });

  it('handles the degenerate coincident case', () => {
    const point = magnetStandOff(1, 1, 1, 1, 1);
    expect(point).toEqual({ x: 1, z: 1 });
  });
});

describe('magnetPositionBias', () => {
  it('is zero when already on the stand-off point', () => {
    expect(magnetPositionBias(1, 1, 1, 1, tuning)).toEqual({ biasX: 0, biasZ: 0 });
  });

  it('points toward the stand-off point with capped speed', () => {
    // 1.0 m remaining * rate 6 = 6 → capped to maxBiasMps (1.2).
    const bias = magnetPositionBias(0, 0, 0, -1, tuning);
    expect(bias.biasX).toBeCloseTo(0, 6);
    expect(bias.biasZ).toBeCloseTo(-tuning.maxBiasMps, 6);
  });

  it('scales sub-cap offsets by the exponential rate', () => {
    // 0.1 m remaining * 6 = 0.6 m/s (below the 1.2 cap).
    const bias = magnetPositionBias(0, 0, 0.1, 0, tuning);
    expect(bias.biasX).toBeCloseTo(0.6, 6);
    expect(bias.biasZ).toBeCloseTo(0, 6);
  });

  it('is zero beyond positionSnapRadiusM (out of snap range)', () => {
    const bias = magnetPositionBias(0, 0, 0, -(tuning.positionSnapRadiusM + 0.01), tuning);
    expect(bias).toEqual({ biasX: 0, biasZ: 0 });
  });
});

describe('resolveMagnet suspension gates', () => {
  const target = { x: 0, z: -1.8 };

  it('resolves yaw + bias for an idle grounded player near a candidate', () => {
    const result = resolveMagnet(player({ yaw: Math.PI - 0.4 }), target, tuning);
    expect(result).not.toBeNull();
    expect(result!.yawTarget).toBeCloseTo(Math.PI, 6); // face the object
    expect(result!.biasZ).toBeLessThanOrEqual(0); // slides toward stand-off
  });

  it('returns null when disabled', () => {
    expect(resolveMagnet(player(), target, { ...tuning, enabled: false })).toBeNull();
  });

  it('returns null without a candidate', () => {
    expect(resolveMagnet(player(), null, tuning)).toBeNull();
  });

  it('returns null while airborne', () => {
    expect(resolveMagnet(player({ grounded: false }), target, tuning)).toBeNull();
  });

  it('returns null while movementLocked (interacting / channeling pin)', () => {
    expect(resolveMagnet(player({ movementLocked: true }), target, tuning)).toBeNull();
  });

  it('returns null while the move input is above the idle threshold', () => {
    expect(
      resolveMagnet(player({ moveInput: tuning.idleInputThreshold + 0.01 }), target, tuning),
    ).toBeNull();
  });

  it('resolves while the move input is exactly at the threshold', () => {
    expect(resolveMagnet(player({ moveInput: tuning.idleInputThreshold }), target, tuning)).not.toBeNull();
  });

  it('returns null while moving faster than idleSpeedMps', () => {
    expect(resolveMagnet(player({ speedMps: tuning.idleSpeedMps + 0.01 }), target, tuning)).toBeNull();
  });

  it('returns null beyond the magnet radius', () => {
    expect(resolveMagnet(player(), { x: 0, z: -(tuning.maxRadiusM + 0.01) }, tuning)).toBeNull();
  });

  it('returns null when the candidate is misaligned beyond snapAngleDeg', () => {
    // Candidate straight BEHIND (misalignment π > 120°) and facing away.
    const behind = { x: 0, z: 1.8 };
    expect(resolveMagnet(player({ yaw: Math.PI }), behind, tuning)).toBeNull();
  });

  it('resolves a candidate within the snap angle cone', () => {
    // 90° misalignment < 120°: allowed, yaw target points at the object.
    const result = resolveMagnet(player({ yaw: 0 }), { x: 1.8, z: 0 }, tuning);
    expect(result).not.toBeNull();
    expect(result!.yawTarget).toBeCloseTo(Math.PI / 2, 6);
  });
});
