import { describe, expect, it } from 'vitest';
import { fallTriggerShouldEmit, isInsideBox } from './killVolumeMath';

describe('isInsideBox', () => {
  const center = { x: 0, y: -10, z: 0 };
  const extents = { width: 40, height: 6, depth: 40 };

  it('contains the center point', () => {
    expect(isInsideBox(center, center, extents)).toBe(true);
  });

  it('contains points within the extents on every axis', () => {
    expect(isInsideBox({ x: 19, y: -12, z: 19 }, center, extents)).toBe(true);
  });

  it('boundary counts as inside (resting player is caught)', () => {
    expect(isInsideBox({ x: 20, y: -13, z: 20 }, center, extents)).toBe(true);
  });

  it('rejects points outside any axis', () => {
    expect(isInsideBox({ x: 21, y: -10, z: 0 }, center, extents)).toBe(false);
    expect(isInsideBox({ x: 0, y: -3, z: 0 }, center, extents)).toBe(false);
    expect(isInsideBox({ x: 0, y: -10, z: -20.1 }, center, extents)).toBe(false);
  });

  it('handles non-centered volumes', () => {
    const c = { x: 5, y: 2, z: -3 };
    expect(isInsideBox({ x: 5.9, y: 2.4, z: -3.4 }, c, { width: 2, height: 1, depth: 1 })).toBe(true);
    expect(isInsideBox({ x: 6.1, y: 2, z: -3 }, c, { width: 2, height: 1, depth: 1 })).toBe(false);
  });
});

describe('fallTriggerShouldEmit (edge trigger)', () => {
  it('emits only on the low→high transition (entering)', () => {
    expect(fallTriggerShouldEmit(true, false)).toBe(true);
  });

  it('does not emit while inside (no per-frame spam)', () => {
    expect(fallTriggerShouldEmit(true, true)).toBe(false);
  });

  it('does not emit while outside, and re-arms after leaving', () => {
    expect(fallTriggerShouldEmit(false, true)).toBe(false);
    // Full enter → exit → enter cycle emits again.
    const first = fallTriggerShouldEmit(true, false);
    const stay = fallTriggerShouldEmit(true, true);
    const exit = fallTriggerShouldEmit(false, true);
    const reenter = fallTriggerShouldEmit(true, false);
    expect([first, stay, exit, reenter]).toEqual([true, false, false, true]);
  });
});
