import { describe, expect, it } from 'vitest';
import { resolveReticleState } from './targeting';

/**
 * Pure targeting/reticle tests — SPEC 03 §4 (RF-101) and §7 case 3.
 * Geometry helpers are tested via the re-exported pure module below.
 */
import {
  angularDistance,
  effectiveRange,
  getTargetingSnapshot,
  isInCone,
  isInRange,
  pickBestTarget,
  subscribeTargeting,
  targetingRuntime,
  updateTargetingSnapshot,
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
