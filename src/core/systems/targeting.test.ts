import { describe, expect, it } from 'vitest';
import { AIM_OFFSET_CONFIG } from '../config';
import { resolveReticleState } from './targeting';

/**
 * Pure targeting/reticle tests — SPEC 03 §4 (RF-101) and §7 case 3.
 * Geometry helpers are tested via the re-exported pure module below.
 */
import {
  aimOffsetRadToScreenPercent,
  angularDistance,
  applyAimPitchOffset,
  clampAimOffsetRad,
  effectiveRange,
  getReticleMagnetSnapshot,
  getTargetingSnapshot,
  isInCone,
  isInRange,
  pickBestTarget,
  reticleMagnetRuntime,
  subscribeReticleMagnet,
  subscribeTargeting,
  targetingRuntime,
  updateReticleMagnetSnapshot,
  updateTargetingSnapshot,
  type ReticleMagnetSnapshot,
  type TargetingNode,
  type TargetingSnapshot,
} from './targeting';

const ORIGIN: [number, number, number] = [0, 0, 0];
const FORWARD: [number, number, number] = [0, 0, -1];

function node(
  id: string,
  position: [number, number, number],
  kind: 'emitter' | 'receiver' = 'emitter',
): TargetingNode {
  return { id, kind, position, range: undefined, active: true, busy: false };
}

describe('angularDistance', () => {
  it('is 0 when the node sits exactly on the aim ray', () => {
    expect(angularDistance(ORIGIN, FORWARD, [0, 0, -10])).toBe(0);
  });

  it('grows with lateral offset and matches the geometric angle', () => {
    // Node 10 m ahead, 10 m to the right → 45°.
    expect(angularDistance(ORIGIN, FORWARD, [10, 0, -10])).toBeCloseTo(Math.PI / 4, 10);
  });

  it('is symmetric in camera position (offset camera still measures the angle)', () => {
    const cam: [number, number, number] = [1, 2, 3];
    const aim: [number, number, number] = [0, 0, -1];
    expect(angularDistance(cam, aim, [1, 2, -7])).toBe(0);
  });

  it('returns Infinity for degenerate inputs (never in cone)', () => {
    expect(angularDistance(ORIGIN, [0, 0, 0], [0, 0, -10])).toBe(Infinity);
    expect(angularDistance(ORIGIN, FORWARD, ORIGIN)).toBe(Infinity);
  });

  it('is clamped to [0, π] even with floating-point overshoot', () => {
    expect(angularDistance(ORIGIN, FORWARD, [0, 0, 10])).toBeCloseTo(Math.PI, 10);
  });
});

describe('isInCone', () => {
  it('accepts distances within the tolerance', () => {
    expect(isInCone(0, 6)).toBe(true);
    expect(isInCone((6 * Math.PI) / 180, 6)).toBe(true);
  });

  it('rejects distances beyond the tolerance (boundary excluded)', () => {
    expect(isInCone((6.0001 * Math.PI) / 180, 6)).toBe(false);
    expect(isInCone(Math.PI / 2, 6)).toBe(false);
  });
});

describe('isInRange', () => {
  it('accepts within range and rejects beyond (boundary included)', () => {
    expect(isInRange(11.9, 12)).toBe(true);
    expect(isInRange(12, 12)).toBe(true);
    expect(isInRange(12.1, 12)).toBe(false);
  });
});

describe('effectiveRange', () => {
  it('prefers the node override over the config default', () => {
    expect(effectiveRange({ ...node('a', ORIGIN), range: 8 })).toBe(8);
  });

  it('falls back to the config absorb range (SPEC 03 §3.1: 12 m)', () => {
    expect(effectiveRange(node('a', ORIGIN))).toBe(12);
  });
});

describe('pickBestTarget — SPEC 03 §7 case 3 (overlapped emitters)', () => {
  it('returns null when no node is inside the cone', () => {
    const nodes = [node('side', [10, 0, -1])];
    expect(pickBestTarget(nodes, ORIGIN, FORWARD, 6).pick).toBeNull();
  });

  it('picks the only candidate inside the cone', () => {
    const nodes = [node('center', [0, 0, -10]), node('side', [10, 0, -1])];
    expect(pickBestTarget(nodes, ORIGIN, FORWARD, 6).pick?.node.id).toBe('center');
  });

  it('two overlapped emitters: smallest angular distance wins', () => {
    // Both inside the 6° cone; `a` is 1° off-center, `b` is 3°.
    const a = node('a', [Math.tan((1 * Math.PI) / 180) * 10, 0, -10]);
    const b = node('b', [Math.tan((3 * Math.PI) / 180) * 10, 0, -10]);
    expect(pickBestTarget([a, b], ORIGIN, FORWARD, 6).pick?.node.id).toBe('a');
    expect(pickBestTarget([b, a], ORIGIN, FORWARD, 6).pick?.node.id).toBe('a');
  });

  it('excludes off-cone nodes even when they are closer in meters', () => {
    const near = node('near', [5, 0, -0.5]); // ~3 m away, far off the ray
    const far = node('far', [0, 0, -11]);
    expect(pickBestTarget([near, far], ORIGIN, FORWARD, 6).pick?.node.id).toBe('far');
  });

  it('reports the angular distance of the winner', () => {
    const { pick } = pickBestTarget([node('a', [0, 0, -10])], ORIGIN, FORWARD, 6);
    expect(pick?.angularDistance).toBe(0);
  });
});

describe('pickBestTarget — RF-057 range from Kael (E07b phase 4)', () => {
  it('measures range from the player position, not the camera', () => {
    // Node 1 m from the camera but 30 m from Kael (behind the camera): out
    // of range even though the camera is right next to it.
    const cam: [number, number, number] = [0, 2, 0];
    const player: [number, number, number] = [0, 1, 30];
    const near = node('near', [0, 2, -1]);
    const far = node('far', [0, 2, -20]); // ~50 m from the player: also out
    const { pick } = pickBestTarget([near, far], cam, FORWARD, 6, { playerPos: player });
    // Both out of range — the WINNER must still be reported; the range test
    // happens outside the pure picker, so assert the measured distance
    // origin instead: the near node reports the PLAYER→node distance.
    expect(pick?.node.id).toBe('near');
    expect(pick?.distanceM).toBeCloseTo(Math.hypot(0, 1, 31), 6);
    // And that distance fails the config range test (default 12 m): the
    // scene-level isInRange check rejects it — no acting from the camera.
    expect(isInRange(pick?.distanceM ?? 0, effectiveRange(pick!.node))).toBe(false);
  });

  it('falls back to camera distance when no player position is given', () => {
    const { pick } = pickBestTarget([node('a', [0, 0, -10])], ORIGIN, FORWARD, 6);
    expect(pick?.distanceM).toBe(10);
  });
});

describe('pickBestTarget — line of sight injection (RF-057, E07b phase 4)', () => {
  it('excludes LOS-blocked candidates: reports blocked instead of a pick', () => {
    const nodes = [node('walled', [0, 0, -10])];
    const result = pickBestTarget(nodes, ORIGIN, FORWARD, 6, {
      hasLineOfSight: () => false,
    });
    expect(result.pick).toBeNull();
    expect(result.losBlocked).toBe(true);
  });

  it('a node behind a wall is never selected even when angularly best', () => {
    const best = node('walled', [0, 0, -10]); // dead center
    const second = node('visible', [Math.tan((4 * Math.PI) / 180) * 10, 0, -10]);
    const result = pickBestTarget([best, second], ORIGIN, FORWARD, 6, {
      // Only the off-center node is visible.
      hasLineOfSight: (_from, to) => to[0] !== 0,
    });
    expect(result.pick?.node.id).toBe('visible');
    expect(result.losBlocked).toBe(false);
  });

  it('idle (not blocked) when the cone is empty, with or without LOS', () => {
    const nodes = [node('side', [10, 0, -1])];
    const blind = pickBestTarget(nodes, ORIGIN, FORWARD, 6, { hasLineOfSight: () => false });
    expect(blind.pick).toBeNull();
    expect(blind.losBlocked).toBe(false);
  });

  it('passes the range origin as the LOS ray origin', () => {
    const player: [number, number, number] = [5, 0, 0];
    const froms: Array<[number, number, number]> = [];
    pickBestTarget([node('a', [0, 0, -10])], ORIGIN, FORWARD, 6, {
      playerPos: player,
      hasLineOfSight: (from) => {
        froms.push(from);
        return true;
      },
    });
    expect(froms).toEqual([player]);
  });
});

describe('resolveReticleState — RF-101', () => {
  const ok = { ok: true } as const;

  it('idle when there is no target in the cone', () => {
    expect(resolveReticleState({ hasTarget: false, inRange: false, validation: ok, channeling: false })).toEqual({
      state: 'idle',
      reason: null,
    });
  });

  it('hovering when a valid target is in range', () => {
    expect(resolveReticleState({ hasTarget: true, inRange: true, validation: ok, channeling: false })).toEqual({
      state: 'hovering',
      reason: null,
    });
  });

  it('locked-in-range while the mode action is channeling on that target', () => {
    expect(resolveReticleState({ hasTarget: true, inRange: true, validation: ok, channeling: true })).toEqual({
      state: 'locked-in-range',
      reason: null,
    });
  });

  it('rejected with out-of-range when the target is beyond its range', () => {
    expect(
      resolveReticleState({
        hasTarget: true,
        inRange: false,
        validation: { ok: false, reason: 'out-of-range' },
        channeling: false,
      }),
    ).toEqual({ state: 'rejected', reason: 'out-of-range' });
  });

  it('rejected with the validation reason (band mismatch, busy, …)', () => {
    expect(
      resolveReticleState({
        hasTarget: true,
        inRange: true,
        validation: { ok: false, reason: 'band-mismatch' },
        channeling: false,
      }),
    ).toEqual({ state: 'rejected', reason: 'band-mismatch' });
    expect(
      resolveReticleState({
        hasTarget: true,
        inRange: true,
        validation: { ok: false, reason: 'busy' },
        channeling: false,
      }),
    ).toEqual({ state: 'rejected', reason: 'busy' });
    expect(
      resolveReticleState({
        hasTarget: true,
        inRange: true,
        validation: { ok: false, reason: 'locked-diapason' },
        channeling: false,
      }),
    ).toEqual({ state: 'rejected', reason: 'locked-diapason' });
  });
});

describe('targeting snapshot runtime', () => {
  it('mutates in place and reports whether anything changed', () => {
    const changed = updateTargetingSnapshot('em.1', 'hovering', null, '#E8A33D', 42);
    expect(changed).toBe(true);
    expect(targetingRuntime.targetId).toBe('em.1');
    expect(targetingRuntime.bandColorHex).toBe('#E8A33D');
    expect(targetingRuntime.hz).toBe(42);
    expect(updateTargetingSnapshot('em.1', 'hovering', null, '#E8A33D', 42)).toBe(false);
    updateTargetingSnapshot(null, 'idle', null, null, null);
  });

  it('carries the targeted emitter Hz and clears it on idle', () => {
    updateTargetingSnapshot('em.1', 'hovering', null, '#E8A33D', 42);
    expect(getTargetingSnapshot().hz).toBe(42);
    updateTargetingSnapshot('em.1', 'hovering', null, '#E8A33D', 57);
    expect(getTargetingSnapshot().hz).toBe(57);
    updateTargetingSnapshot(null, 'idle', null, null, null);
    expect(getTargetingSnapshot().hz).toBeNull();
  });

  it('carries the target kind and clears it on idle (issue #185)', () => {
    updateTargetingSnapshot('em.1', 'hovering', null, '#E8A33D', 42, 'emitter');
    expect(getTargetingSnapshot().targetKind).toBe('emitter');
    // Kind change alone counts as a change (defaults to null otherwise).
    expect(updateTargetingSnapshot('rc.1', 'hovering', null, '#E8A33D', null, 'receiver')).toBe(
      true,
    );
    expect(getTargetingSnapshot().targetKind).toBe('receiver');
    updateTargetingSnapshot(null, 'idle', null, null, null);
    expect(getTargetingSnapshot().targetKind).toBeNull();
  });

  it('notifies subscribers only on change, with a fresh copy', () => {
    const seen: TargetingSnapshot[] = [];
    const unsubscribe = subscribeTargeting((snapshot) => seen.push(snapshot));
    updateTargetingSnapshot('em.1', 'hovering', null, '#E8A33D', 42);
    updateTargetingSnapshot('em.1', 'hovering', null, '#E8A33D', 42); // no change → no notify
    updateTargetingSnapshot(null, 'idle', null, null, null);
    unsubscribe();
    updateTargetingSnapshot('em.2', 'hovering', null, '#45C8D8', 57); // unsubscribed → no notify
    expect(seen).toHaveLength(2);
    expect(seen[0]).not.toBe(targetingRuntime); // copies, never the live object
    expect(seen[0].hz).toBe(42);
    updateTargetingSnapshot(null, 'idle', null, null, null);
  });
});

// ---------------------------------------------------------------------------
// Aim pitch offset (issue #178)
// ---------------------------------------------------------------------------

describe('clampAimOffsetRad', () => {
  it('clamps to ±maxAbsRad', () => {
    const max = 0.5;
    expect(clampAimOffsetRad(0.7, max)).toBe(max);
    expect(clampAimOffsetRad(-0.7, max)).toBe(-max);
    expect(clampAimOffsetRad(0.2, max)).toBe(0.2);
  });
});

describe('applyAimPitchOffset', () => {
  it('rotates a level ray downward (positive pitch = down)', () => {
    // Forward -Z, 10° down: y must become negative, z magnitude shrinks.
    const out = applyAimPitchOffset([0, 0, -1], Math.PI / 18);
    expect(out[1]).toBeLessThan(0);
    expect(out[2]).toBeLessThan(0);
    expect(Math.hypot(out[0], out[1], out[2])).toBeCloseTo(1, 12);
    expect(Math.asin(-out[1])).toBeCloseTo(Math.PI / 18, 10);
  });

  it('negative pitch rotates upward', () => {
    expect(applyAimPitchOffset([0, 0, -1], -0.1)[1]).toBeGreaterThan(0);
  });

  it('normalizes non-unit inputs', () => {
    const out = applyAimPitchOffset([0, 0, -5], Math.PI / 18);
    expect(Math.hypot(out[0], out[1], out[2])).toBeCloseTo(1, 12);
  });

  it('handles degenerate vertical and zero-length directions', () => {
    // Straight down: implied right axis collapses → +X fallback keeps it defined.
    const down = applyAimPitchOffset([0, -1, 0], 0.2);
    expect(Math.hypot(down[0], down[1], down[2])).toBeCloseTo(1, 12);
    expect(applyAimPitchOffset([0, 0, 0], 0.2)).toEqual([0, 0, 0]);
  });

  it('writes into the provided out vector without allocating', () => {
    const out: [number, number, number] = [1, 1, 1];
    const result = applyAimPitchOffset([0, 0, -1], 0.1, out);
    expect(result).toBe(out);
    expect(result[0]).not.toBe(1);
  });
});

describe('aimOffsetRadToScreenPercent', () => {
  it('maps 0 to the screen center', () => {
    expect(aimOffsetRadToScreenPercent(0, Math.PI / 3)).toBe(0);
  });

  it('positive offset lands below center and matches the pinhole projection', () => {
    const fov = (60 * Math.PI) / 180;
    const offset = (4 * Math.PI) / 180;
    const percent = aimOffsetRadToScreenPercent(offset, fov);
    expect(percent).toBeGreaterThan(0);
    // tan(offset) / (2·tan(fov/2)) of the viewport height.
    expect(percent).toBeCloseTo(
      (Math.tan(offset) / (2 * Math.tan(fov / 2))) * 100,
      10,
    );
    // A 60° fov: 4° down ≈ 6 % of the viewport height.
    expect(percent).toBeGreaterThan(4);
    expect(percent).toBeLessThan(8);
  });

  it('falls back to 0 for degenerate fovs', () => {
    expect(aimOffsetRadToScreenPercent(0.1, 0)).toBe(0);
    expect(aimOffsetRadToScreenPercent(0.1, Math.PI)).toBe(0);
  });
});

describe('pickBestTarget with a downward aim offset (issue #178 regression)', () => {
  it('a downward-offset ray reaches a low node the raw camera-forward ray misses', () => {
    // Camera level at eye height (pitch 0 with mouse disabled); node 6 m away,
    // ≈ 0.75 m BELOW the camera (≈ 7.7° below the forward ray) — outside the
    // 6° cone on the raw forward ray, inside it once the default downward
    // offset rotates the ray down.
    const camPos: [number, number, number] = [0, 1.6, 0];
    const aim: [number, number, number] = [0, 0, -1];
    const lowNode = node('em.low', [0, 0.85, -6]);
    const toleranceDeg = 6;
    expect(isInCone(angularDistance(camPos, aim, lowNode.position), toleranceDeg)).toBe(false);

    const offset = applyAimPitchOffset(aim, AIM_OFFSET_CONFIG.defaultDownRad);
    expect(isInCone(angularDistance(camPos, offset, lowNode.position), toleranceDeg)).toBe(true);

    const { pick } = pickBestTarget([lowNode], camPos, offset, toleranceDeg);
    expect(pick?.node.id).toBe('em.low');
  });

  it('is deterministic with no pointer input: the ray depends only on the resting bias (deliverable 4 revert)', () => {
    // The pointer-driven accumulation was reverted: consecutive frames with
    // no input must produce byte-identical rays/picks (no hidden module
    // state left to accumulate deltas).
    const camPos: [number, number, number] = [0, 1.6, 0];
    const aim: [number, number, number] = [0, 0, -1];
    const lowNode = node('em.low', [0, 0.85, -6]);
    const offset = applyAimPitchOffset(aim, AIM_OFFSET_CONFIG.defaultDownRad);
    const first = pickBestTarget([lowNode], camPos, offset, 6);
    const second = pickBestTarget([lowNode], camPos, offset, 6);
    expect(first.pick?.node.id).toBe('em.low');
    expect(second.pick).toEqual(first.pick);
    expect(second.pick?.angularDistance).toBe(first.pick?.angularDistance);
  });
});

describe('reticle magnet snapshot (issue #178 deliverable 4)', () => {
  it('is change-only with fresh copies, mirroring the targeting snapshot pattern', () => {
    const seen: ReticleMagnetSnapshot[] = [];
    const unsubscribe = subscribeReticleMagnet((snapshot) => seen.push(snapshot));
    expect(updateReticleMagnetSnapshot(1.5, 3.4, 0.8)).toBe(true);
    expect(updateReticleMagnetSnapshot(1.5, 3.4, 0.8)).toBe(false); // no change → no notify
    updateReticleMagnetSnapshot(0, 0, 0);
    unsubscribe();
    updateReticleMagnetSnapshot(1.5, 3.4, 0.8); // unsubscribed → no notify
    expect(seen).toHaveLength(2);
    expect(seen[0]).not.toBe(reticleMagnetRuntime);
    expect(seen[0]).toEqual({ offsetXPercent: 1.5, offsetYPercent: 3.4, strength: 0.8 });
    expect(getReticleMagnetSnapshot()).toEqual({
      offsetXPercent: 1.5,
      offsetYPercent: 3.4,
      strength: 0.8,
    });
    updateReticleMagnetSnapshot(0, 0, 0);
  });
});
