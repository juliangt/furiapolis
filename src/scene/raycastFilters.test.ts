import { describe, expect, it } from 'vitest';
import { blocksSolidRay, type RayFilterCollider } from './raycastFilters';

const PLAYER_HANDLE = 7;

function fakeCollider(opts: {
  sensor?: boolean;
  parentHandle?: number | null;
}): RayFilterCollider {
  return {
    isSensor: () => opts.sensor ?? false,
    parent: () =>
      opts.parentHandle === null || opts.parentHandle === undefined
        ? null
        : { handle: opts.parentHandle },
  };
}

describe('blocksSolidRay', () => {
  it('blocks static level geometry (sensor off, orphan parent)', () => {
    expect(blocksSolidRay(fakeCollider({ parentHandle: null }), PLAYER_HANDLE)).toBe(true);
  });

  it('blocks foreign rigid bodies (walls attached to level bodies)', () => {
    expect(blocksSolidRay(fakeCollider({ parentHandle: 42 }), PLAYER_HANDLE)).toBe(true);
  });

  it('ignores the player capsule so the boom ray does not self-hit', () => {
    expect(blocksSolidRay(fakeCollider({ parentHandle: PLAYER_HANDLE }), PLAYER_HANDLE)).toBe(
      false,
    );
  });

  it('ignores sensor colliders even when attached to foreign bodies (issue #184)', () => {
    expect(
      blocksSolidRay(fakeCollider({ sensor: true, parentHandle: 42 }), PLAYER_HANDLE),
    ).toBe(false);
  });

  it('ignores player-attached sensors too (sensor check first)', () => {
    expect(
      blocksSolidRay(fakeCollider({ sensor: true, parentHandle: PLAYER_HANDLE }), PLAYER_HANDLE),
    ).toBe(false);
  });
});
