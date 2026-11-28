import { describe, expect, it } from 'vitest';
import { LEVELS, getLevelConfig, getNextLevelId, resolveBootLevelId } from './levels.config';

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

describe('getLevelConfig (manifest lookup)', () => {
  it('returns the manifest entry for every campaign id', () => {
    for (const level of LEVELS) {
      expect(getLevelConfig(level.id), level.id).toBe(level);
    }
  });

  it('throws on unknown ids (config is compile-checked)', () => {
    expect(() => getLevelConfig('level-99')).toThrowError(/\[levels\.config\] unknown level id: level-99/);
    expect(() => getLevelConfig('')).toThrowError(/\[levels\.config\] unknown level id/);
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

describe('Celeste stratum lighting (GDD §2, issue #137 decision B)', () => {
  // "Luz dorada y blanca cegadora, cielo tormentoso en el horizonte":
  // the rig must be a warm golden-white blinding key over a storm-gray sky.
  const celesteLevels = LEVELS.filter((level) => level.stratum === 'celeste');

  function channels(hex: string): [number, number, number] {
    return [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16),
    ];
  }

  it('covers exactly N7 and N8', () => {
    expect(celesteLevels.map((level) => level.id)).toEqual(['level-07', 'level-08']);
  });

  it('ships a golden-white blinding key (warm-dominant, high intensity)', () => {
    for (const level of celesteLevels) {
      const { key } = level.ambience.lighting!;
      const [r, g, b] = channels(key.color);
      // Golden/white: warm channels dominate blue.
      expect(r, `${level.id} key ${key.color}`).toBeGreaterThan(b);
      expect(g, `${level.id} key ${key.color}`).toBeGreaterThan(b);
      // "Cegadora": noticeably brighter than the pre-#137 1.8 rigs.
      expect(key.intensity, level.id).toBeGreaterThanOrEqual(2.4);
    }
  });

  it('reads a storm sky at the horizon (fog present, cool-gray tint)', () => {
    for (const level of celesteLevels) {
      const { color, density } = level.ambience.fog;
      const [r, g, b] = channels(color);
      // Storm gray: desaturated (channels within a narrow band) with a cool
      // lean (blue ≥ red), far from the old dark navy void.
      expect(Math.max(r, g, b) - Math.min(r, g, b), `${level.id} fog ${color}`).toBeLessThanOrEqual(28);
      expect(b, `${level.id} fog ${color}`).toBeGreaterThanOrEqual(r);
      expect(Math.min(r, g, b), `${level.id} fog ${color}`).toBeGreaterThanOrEqual(35);
      // Vertigo fog / storm haze still occludes.
      expect(density, level.id).toBeGreaterThan(0);
    }
  });

  it('keeps a warm ambient floor (no cold-navy ambience)', () => {
    for (const level of celesteLevels) {
      const { ambient, hemisphere } = level.ambience.lighting!;
      const [ar, ab] = channels(ambient.color);
      expect(ar, `${level.id} ambient ${ambient.color}`).toBeGreaterThan(ab);
      const [hr, hb] = channels(hemisphere.sky);
      expect(hr, `${level.id} hemisphere sky ${hemisphere.sky}`).toBeGreaterThan(hb);
      expect(ambient.intensity, level.id).toBeGreaterThanOrEqual(0.5);
    }
  });

  it('does not regress to the pre-#137 navy-void fog (regression guard)', () => {
    const preRelightFog = ['#0e1526', '#1a2234'];
    for (const level of celesteLevels) {
      expect(preRelightFog, level.id).not.toContain(level.ambience.fog.color);
    }
  });
});

// Issue #221 regression: scene lighting + fog used to stack with the postfx
// grading into an unreadable near-black, oversaturated frame. Every level
// must keep a minimum ambient/fill floor and a fog density inside the
// gameplay readability band (the old N1 value replaced 30–60% of surface
// color with saturated fog inside 0–40 m).
describe('readability baseline (issue #221)', () => {
  it('keeps every level ambient/fill above the crush floor', () => {
    for (const level of LEVELS) {
      const lighting = level.ambience.lighting;
      expect(lighting, `${level.id} has a manifest light rig`).toBeDefined();
      expect(lighting!.ambient.intensity, `${level.id} ambient`).toBeGreaterThanOrEqual(0.6);
      expect(lighting!.fill.intensity, `${level.id} fill`).toBeGreaterThanOrEqual(0.6);
    }
  });

  it('keeps fog density inside the gameplay readability band', () => {
    for (const level of LEVELS) {
      // 0.02 ≈ 76 m FogExp2 visibility; the 0–40 m gameplay band must keep
      // most of its surface color (issue #170 backdrop pairing still holds).
      expect(level.ambience.fog.density, `${level.id} fog density`).toBeLessThanOrEqual(0.018);
    }
  });

  it('lights the N1/N3 spawn platforms with a dedicated spot pool', () => {
    const spawnSpots: Array<[string, [number, number]]> = [
      ['level-01', [-34, 0]],
      ['level-03', [-28, 32]],
    ];
    for (const [id, [x, z]] of spawnSpots) {
      const level = getLevelConfig(id);
      const covered = level.ambience.lighting!.spots.some(
        (spot) => Math.hypot(spot.target[0] - x, spot.target[2] - z) < 2,
      );
      expect(covered, `${id} spawn (${x}, ${z}) spot coverage`).toBe(true);
    }
  });
});
