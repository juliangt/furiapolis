import { describe, expect, it } from 'vitest';
import {
  areWatchersBlinded,
  lightReflector,
  stepReflectorFlares,
} from './bossReflectors';

describe('stepReflectorFlares', () => {
  it('decays every flare by deltaS', () => {
    expect(stepReflectorFlares([16, 8], 2)).toEqual([14, 6]);
  });

  it('clamps burned-out flares at 0 without going negative', () => {
    expect(stepReflectorFlares([1, 0], 4)).toEqual([0, 0]);
  });

  it('keeps 0 flares stable', () => {
    expect(stepReflectorFlares([0, 0], 0.016)).toEqual([0, 0]);
  });

  it('does not mutate the input array', () => {
    const flares = [10, 0];
    stepReflectorFlares(flares, 3);
    expect(flares).toEqual([10, 0]);
  });
});

describe('lightReflector', () => {
  it('arms the targeted reflector to the full duration', () => {
    expect(lightReflector([0, 0], 1, 16)).toEqual([0, 16]);
  });

  it('refreshes an already-lit reflector instead of stacking', () => {
    expect(lightReflector([16, 3], 0, 16)).toEqual([16, 3]);
  });

  it('throws on an out-of-range index (config/mount error)', () => {
    expect(() => lightReflector([0, 0], 2, 16)).toThrow('Unknown reflector index: 2');
    expect(() => lightReflector([0, 0], -1, 16)).toThrow('Unknown reflector index: -1');
  });
});

describe('areWatchersBlinded', () => {
  const REQUIRED = 2;

  it('is false with no flares', () => {
    expect(areWatchersBlinded([0, 0], REQUIRED)).toBe(false);
  });

  it('is false when only one reflector flares', () => {
    expect(areWatchersBlinded([16, 0], REQUIRED)).toBe(false);
  });

  it('is true while every required reflector flares', () => {
    expect(areWatchersBlinded([9, 0.5], REQUIRED)).toBe(true);
  });

  it('drops back to false the moment one flare burns out', () => {
    expect(areWatchersBlinded([1, 5], REQUIRED)).toBe(true);
    expect(areWatchersBlinded(stepReflectorFlares([1, 5], 1), REQUIRED)).toBe(false);
  });
});
