import { describe, expect, it } from 'vitest';
import { LEVELS, getNextLevelId, resolveBootLevelId } from './levels.config';

describe('getNextLevelId (campaign order, SPEC 02 §2.5)', () => {
  it('returns the following manifest id for every level but the last', () => {
    for (let i = 0; i < LEVELS.length - 1; i++) {
      expect(getNextLevelId(LEVELS[i].id)).toBe(LEVELS[i + 1].id);
    }
  });

  it('returns null for the last level (end of campaign / demo)', () => {
    expect(getNextLevelId(LEVELS[LEVELS.length - 1].id)).toBeNull();
  });

  it('returns null for unknown ids', () => {
    expect(getNextLevelId('level-99')).toBeNull();
  });
});

describe('resolveBootLevelId (campaign boot, E07e part 3)', () => {
  it('boots the saved level when the save carries a manifest id', () => {
    expect(resolveBootLevelId(LEVELS[0].id)).toBe(LEVELS[0].id);
  });

  it('boots N1 on a new game (no save)', () => {
    expect(resolveBootLevelId(null)).toBe(LEVELS[0].id);
    expect(resolveBootLevelId(undefined)).toBe(LEVELS[0].id);
    expect(resolveBootLevelId('')).toBe(LEVELS[0].id);
  });

  it('falls back to N1 for stale saved ids (level removed from the manifest)', () => {
    expect(resolveBootLevelId('level-gone')).toBe(LEVELS[0].id);
  });
});
