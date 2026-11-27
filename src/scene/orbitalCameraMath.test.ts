import { describe, expect, it } from 'vitest';
import { PLAYER_CAMERA_CONFIG } from '../core/config';
import {
  invertedPivotLift,
  approachBoomDistance,
  approachYaw,
  boomDistance,
  boomOffset,
  cameraRightXZ,
  clamp,
  clampPitch,
  integrateAngle,
  movementYaw,
  smoothingAlpha,
  smoothDistance,
  wrapAnglePi,
} from './orbitalCameraMath';

const CAM = PLAYER_CAMERA_CONFIG;

describe('clampPitch', () => {
  it('keeps in-range pitch untouched', () => {
    expect(clampPitch(0.3, CAM.pitch.min, CAM.pitch.max)).toBeCloseTo(0.3, 10);
  });

  it('clamps below the SPEC minimum (-65°)', () => {
    expect(clampPitch(-2, CAM.pitch.min, CAM.pitch.max)).toBeCloseTo(CAM.pitch.min, 10);
  });

  it('clamps above the SPEC maximum (+55°)', () => {
    expect(clampPitch(1.5, CAM.pitch.min, CAM.pitch.max)).toBeCloseTo(CAM.pitch.max, 10);
  });
});

describe('integrateAngle', () => {
  it('accumulates deltas linearly', () => {
    let yaw = 0;
    yaw = integrateAngle(yaw, 0.5);
    yaw = integrateAngle(yaw, 0.25);
    expect(yaw).toBeCloseTo(0.75, 10);
  });

  it('wraps past +π', () => {
    expect(integrateAngle(Math.PI - 0.05, 0.1)).toBeCloseTo(-Math.PI + 0.05, 10);
  });

  it('wraps past -π', () => {
    expect(integrateAngle(-Math.PI + 0.05, -0.1)).toBeCloseTo(Math.PI - 0.05, 10);
  });

  it('maps a full turn back to the same angle', () => {
    const yaw = 0.7;
    expect(integrateAngle(yaw, Math.PI * 2)).toBeCloseTo(yaw, 10);
  });
});

describe('boomDistance', () => {
  it('returns the clamped desired distance when the ray is clear', () => {
    expect(boomDistance(null, CAM.distance, CAM.minDistance, CAM.maxDistance, 0.2)).toBe(CAM.distance);
  });

  it('pulls in to hit distance minus margin on collision', () => {
    expect(boomDistance(3.4, CAM.distance, CAM.minDistance, CAM.maxDistance, 0.2)).toBeCloseTo(3.2, 10);
  });

  it('clamps to minDistance when the wall is right at the pivot', () => {
    expect(boomDistance(0.1, CAM.distance, CAM.minDistance, CAM.maxDistance, 0.2)).toBe(CAM.minDistance);
  });

  it('never exceeds maxDistance', () => {
    expect(boomDistance(null, 9, CAM.minDistance, CAM.maxDistance, 0.2)).toBe(CAM.maxDistance);
  });

  it('relaxes back to desired when the hit is farther than the boom', () => {
    expect(boomDistance(5.9, CAM.distance, CAM.minDistance, CAM.maxDistance, 0.2)).toBe(CAM.distance);
  });
});

describe('smoothDistance', () => {
  it('moves toward the target by alpha proportion', () => {
    expect(smoothDistance(4, 2, 0.5)).toBeCloseTo(3, 10);
  });

  it('does not move for alpha 0', () => {
    expect(smoothDistance(4, 2, 0)).toBe(4);
  });

  it('converges for alpha 1', () => {
    expect(smoothDistance(4, 2, 1)).toBe(2);
  });

  it('smoothingAlpha is framerate-independent (rate * dt = const)', () => {
    // 12/s over one 60 Hz frame vs 1/5 s at 2.4/s: same accumulated factor.
    expect(smoothingAlpha(12, 1 / 60)).toBeCloseTo(smoothingAlpha(2.4, 1 / 12), 10);
  });

  it('smoothingAlpha tends to 1 for large dt', () => {
    expect(smoothingAlpha(12, 10)).toBeGreaterThan(0.999999);
  });
});

describe('approachBoomDistance', () => {
  it('pull-in uses the fast rate: nearly snaps to the target in one frame', () => {
    // target < current → occlusion pull-in at 45/s: 1/60 s frame covers ~53%.
    const next = approachBoomDistance(4.5, 2.5, 1 / 60, 45, 12);
    expect(next).toBeCloseTo(4.5 + (2.5 - 4.5) * (1 - Math.exp(-45 / 60)), 10);
    expect(next).toBeLessThan(3.5);
  });

  it('pull-out uses the gentle rate', () => {
    const next = approachBoomDistance(2.5, 4.5, 1 / 60, 45, 12);
    expect(next).toBeCloseTo(2.5 + (4.5 - 2.5) * (1 - Math.exp(-12 / 60)), 10);
    expect(next).toBeLessThan(3);
  });

  it('is monotonic and never overshoots the target', () => {
    let d = 4.5;
    for (let i = 0; i < 60; i++) {
      const next = approachBoomDistance(d, 2.5, 1 / 60, 45, 12);
      expect(next).toBeGreaterThanOrEqual(2.5);
      expect(next).toBeLessThanOrEqual(d);
      d = next;
    }
    expect(d).toBeCloseTo(2.5, 2);
  });

  it('pull-out is monotonic upward and converges', () => {
    let d = 1;
    for (let i = 0; i < 120; i++) {
      const next = approachBoomDistance(d, 4.5, 1 / 60, 45, 12);
      expect(next).toBeGreaterThanOrEqual(d);
      d = next;
    }
    expect(d).toBeCloseTo(4.5, 2);
  });

  it('is framerate-independent for equal rate·dt products', () => {
    const a = approachBoomDistance(4.5, 2.5, 1 / 60, 45, 12);
    const b = approachBoomDistance(4.5, 2.5, 1 / 30, 45 / 2, 12 / 2);
    expect(a).toBeCloseTo(b, 10);
  });

  it('holds still at dt = 0', () => {
    expect(approachBoomDistance(4.5, 2.5, 0, 45, 12)).toBe(4.5);
  });

  it('equal rates degenerate to symmetric smoothing', () => {
    const r = 12;
    expect(approachBoomDistance(4, 2, 1 / 60, r, r)).toBeCloseTo(
      smoothDistance(4, 2, smoothingAlpha(r, 1 / 60)),
      10,
    );
  });
});

describe('boomOffset / cameraRightXZ', () => {
  it('yaw 0 sits behind the player on +Z', () => {
    const off = boomOffset(0, 0, CAM.distance);
    expect(off.x).toBeCloseTo(0, 10);
    expect(off.y).toBeCloseTo(0, 10);
    expect(off.z).toBeCloseTo(CAM.distance, 10);
  });

  it('positive pitch raises the camera above the pivot', () => {
    const off = boomOffset(0, 0.5, CAM.distance);
    expect(off.y).toBeGreaterThan(0);
    expect(Math.hypot(off.x, off.y, off.z)).toBeCloseTo(CAM.distance, 10);
  });

  it('offset magnitude equals distance for any orbit state', () => {
    const off = boomOffset(1.2, -0.4, 3.1);
    expect(Math.hypot(off.x, off.y, off.z)).toBeCloseTo(3.1, 10);
  });

  it('right vector is +X at yaw 0 and perpendicular to the view forward', () => {
    const right = cameraRightXZ(0);
    expect(right.x).toBeCloseTo(1, 10);
    expect(right.z).toBeCloseTo(0, 10);
    const yaw = 0.9;
    const r = cameraRightXZ(yaw);
    const forward = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    expect(r.x * forward.x + r.z * forward.z).toBeCloseTo(0, 10);
  });
});

describe('clamp', () => {
  it('clamps to bounds', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
  });
});

describe('wrapAnglePi', () => {
  it('leaves in-range angles untouched', () => {
    expect(wrapAnglePi(0.7)).toBeCloseTo(0.7, 10);
    expect(wrapAnglePi(-2.5)).toBeCloseTo(-2.5, 10);
  });

  it('wraps angles beyond ±π into [-π, π)', () => {
    expect(wrapAnglePi(Math.PI + 0.1)).toBeCloseTo(-Math.PI + 0.1, 10);
    expect(wrapAnglePi(-Math.PI - 0.1)).toBeCloseTo(Math.PI - 0.1, 10);
    // Odd multiples of π land on the wrapped -π representation (same angle).
    expect(wrapAnglePi(3 * Math.PI)).toBeCloseTo(-Math.PI, 10);
    expect(wrapAnglePi(-3 * Math.PI)).toBeCloseTo(-Math.PI, 10);
  });
});

describe('approachYaw', () => {
  it('approaches the target by the alpha proportion (shortest arc)', () => {
    // 0 → π/2 with α 0.5 lands at π/4.
    expect(approachYaw(0, Math.PI / 2, 0.5)).toBeCloseTo(Math.PI / 4, 10);
  });

  it('takes the shortest arc across the ±π seam', () => {
    // From +3 to −3: shortest arc is +0.28 through π, not −6 around.
    const next = approachYaw(3, -3, 0.5);
    const delta = wrapAnglePi(next - 3);
    expect(delta).toBeGreaterThan(0);
    expect(Math.abs(delta)).toBeLessThan(Math.PI);
  });

  it('never overshoots the target', () => {
    let yaw = 2.9;
    const target = -2.9;
    for (let i = 0; i < 200; i++) {
      const prev = yaw;
      yaw = approachYaw(yaw, target, 0.2);
      // Signed remaining distance shrinks monotonically and stays on-side.
      const before = wrapAnglePi(target - prev);
      const after = wrapAnglePi(target - yaw);
      expect(Math.abs(after)).toBeLessThanOrEqual(Math.abs(before) + 1e-12);
      if (before !== 0) expect(Math.sign(after)).toBe(Math.sign(before));
    }
    expect(Math.abs(wrapAnglePi(target - yaw))).toBeLessThan(1e-6);
  });

  it('is stable at zero delta (already at target)', () => {
    expect(approachYaw(1.234, 1.234, 0.5)).toBeCloseTo(1.234, 10);
    // π and −π are the same angle; the result stays put (as −π, the wrapped
    // representation in (-π, π] used by integrateAngle).
    expect(Math.abs(wrapAnglePi(approachYaw(Math.PI, -Math.PI, 0.5)))).toBeCloseTo(Math.PI, 10);
  });

  it('does nothing for alpha 0 and snaps for alpha 1', () => {
    expect(approachYaw(0.5, 2, 0)).toBeCloseTo(0.5, 10);
    expect(approachYaw(0.5, 2, 1)).toBeCloseTo(2, 10);
  });
});

describe('movementYaw', () => {
  it('yaw 0 for movement toward -Z (camera default behind)', () => {
    expect(movementYaw(0, -3)).toBeCloseTo(0, 10);
  });

  it('camera boom opposes the movement direction', () => {
    const vx = 1.5;
    const vz = -2;
    const yaw = movementYaw(vx, vz);
    const off = boomOffset(yaw, 0, 1);
    // Boom direction (pivot → camera) must be opposite to the move direction.
    const dot = off.x * vx + off.z * vz;
    expect(dot).toBeLessThan(0);
    expect(Math.hypot(off.x, off.z)).toBeCloseTo(1, 10);
  });

  it('returns a wrapped angle for any direction', () => {
    const yaw = movementYaw(-0.3, 0.9);
    expect(yaw).toBeGreaterThan(-Math.PI);
    expect(yaw).toBeLessThanOrEqual(Math.PI);
    const off = boomOffset(yaw, 0, 1);
    expect(off.x * -0.3 + off.z * 0.9).toBeLessThan(0);
  });
});

describe('invertedPivotLift (issue #132 — inverted-gravity camera)', () => {
  it('is the plain lift when upright', () => {
    expect(invertedPivotLift(0.7, 0.45, 0)).toBe(0.7);
  });

  it('mirrors the lift and sinks the drop when fully inverted', () => {
    expect(invertedPivotLift(0.7, 0.45, 1)).toBeCloseTo(-1.15, 10);
  });

  it('interpolates linearly through the pose ramp', () => {
    expect(invertedPivotLift(0.7, 0.45, 0.5)).toBeCloseTo(-0.225, 10);
  });

  it('clamps out-of-range factors', () => {
    expect(invertedPivotLift(0.7, 0.45, -1)).toBe(0.7);
    expect(invertedPivotLift(0.7, 0.45, 2)).toBeCloseTo(-1.15, 10);
  });

  it('handles a zero drop (mirror-only handling)', () => {
    expect(invertedPivotLift(0.7, 0, 1)).toBe(-0.7);
  });
});
