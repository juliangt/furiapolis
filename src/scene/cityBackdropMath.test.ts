import { describe, expect, it, vi } from 'vitest';
import type { BackdropSky } from '@/core/config';
import {
  buildChevronRows,
  buildSkyGradientStops,
  buildStormCloudBands,
  buildSunburstRays,
  buildTowerTiers,
  chevronXPoints,
  computeWindowGrid,
  disposeAll,
  formatHexColor,
  isWindowLit,
  mixHexColors,
  parseHexColor,
} from './cityBackdropMath';
import type { SkylineInstance } from './backdropMath';

describe('hex color helpers', () => {
  it('parses #rrggbb into 0..1 channels', () => {
    expect(parseHexColor('#ff8000')).toEqual([1, 128 / 255, 0]);
  });

  it('parses shorthand #rgb', () => {
    expect(parseHexColor('#f00')).toEqual([1, 0, 0]);
  });

  it('formats RGB back to #rrggbb and round-trips', () => {
    expect(formatHexColor([1, 0.5, 0])).toBe('#ff8000');
    for (const hex of ['#123456', '#a0b0c0', '#000000', '#ffffff']) {
      expect(formatHexColor(parseHexColor(hex))).toBe(hex);
    }
  });

  it('mixes colors linearly and clamps t', () => {
    expect(mixHexColors('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixHexColors('#000000', '#ffffff', -1)).toBe('#000000');
    expect(mixHexColors('#000000', '#ffffff', 2)).toBe('#ffffff');
    expect(mixHexColors('#112233', '#112233', 0.7)).toBe('#112233');
  });
});

describe('buildSkyGradientStops', () => {
  const base: BackdropSky = { topColor: '#101820', horizonColor: '#48586a' };

  it('always returns exactly 4 stops in ascending order, 0..1', () => {
    const stops = buildSkyGradientStops(base);
    expect(stops).toHaveLength(4);
    for (let i = 1; i < stops.length; i++) {
      expect(stops[i].offset).toBeGreaterThan(stops[i - 1].offset);
    }
    expect(stops[0].offset).toBe(0);
    expect(stops[stops.length - 1].offset).toBe(1);
  });

  it('anchors the ends to the config horizon/zenith', () => {
    const stops = buildSkyGradientStops(base);
    expect(stops[0].color).toBe(base.horizonColor);
    expect(stops[3].color).toBe(base.topColor);
  });

  it('derives mid/haze stops when the config has none', () => {
    const stops = buildSkyGradientStops(base);
    expect(stops[1].color).toBe(mixHexColors(base.horizonColor, base.topColor, 0.22));
    expect(stops[2].color).toBe(mixHexColors(base.horizonColor, base.topColor, 0.55));
  });

  it('uses explicit config mid/haze colors when present', () => {
    const stops = buildSkyGradientStops({ ...base, midColor: '#abcdef', hazeColor: '#fedcba' });
    expect(stops[1].color).toBe('#fedcba');
    expect(stops[2].color).toBe('#abcdef');
  });
});

describe('buildStormCloudBands', () => {
  it('returns the requested count and stays in the lower dome band', () => {
    const bands = buildStormCloudBands(5, '#20242c');
    expect(bands).toHaveLength(5);
    for (const band of bands) {
      expect(band.color).toBe('#20242c');
      expect(band.offset).toBeGreaterThanOrEqual(0.08);
      expect(band.offset).toBeLessThanOrEqual(0.42 + 1e-9);
      expect(band.halfHeight).toBeGreaterThan(0);
      expect(band.opacity).toBeGreaterThanOrEqual(0.12);
      expect(band.opacity).toBeLessThanOrEqual(0.26 + 1e-9);
    }
  });

  it('is deterministic and varies between bands', () => {
    expect(buildStormCloudBands(4, '#000')).toEqual(buildStormCloudBands(4, '#000'));
    const offsets = buildStormCloudBands(6, '#000').map((b) => b.offset);
    expect(new Set(offsets).size).toBeGreaterThan(1);
  });

  it('returns no bands for count 0', () => {
    expect(buildStormCloudBands(0, '#000')).toHaveLength(0);
  });
});

const TOWER: Pick<SkylineInstance, 'height'> = { height: 60 };

describe('buildTowerTiers', () => {
  it('short towers get 3 stacked setbacks summing EXACTLY to the height', () => {
    const tiers = buildTowerTiers({ height: 40 });
    expect(tiers).toHaveLength(3);
    expect(tiers.reduce((sum, t) => sum + t.height, 0)).toBeCloseTo(40, 10);
    tiers.forEach((tier) => expect(tier.footprintScale).toBeLessThanOrEqual(1));
  });

  it('tiers stack upward without gaps or overlaps', () => {
    const tiers = buildTowerTiers(TOWER);
    expect(tiers[0].baseY).toBe(0);
    for (let i = 1; i < tiers.length; i++) {
      expect(tiers[i].baseY).toBeCloseTo(tiers[i - 1].baseY + tiers[i - 1].height, 10);
    }
    expect(tiers.at(-1)!.baseY + tiers.at(-1)!.height).toBeCloseTo(TOWER.height, 10);
  });

  it('setbacks step inward (Monotonic footprint decrease)', () => {
    const tiers = buildTowerTiers(TOWER);
    for (let i = 1; i < tiers.length; i++) {
      expect(tiers[i].footprintScale).toBeLessThan(tiers[i - 1].footprintScale);
    }
  });

  it('tall towers get a needle spire crown instead of a plain top tier', () => {
    const tiers = buildTowerTiers(TOWER, { spireMinHeight: 55 });
    expect(tiers).toHaveLength(4);
    const spire = tiers.at(-1)!;
    expect(spire.height).toBeCloseTo(TOWER.height * 0.14, 10);
    expect(spire.footprintScale).toBeLessThan(tiers[2].footprintScale);
    expect(spire.baseY + spire.height).toBeCloseTo(TOWER.height, 10);
    // Total silhouette height still matches the instance height.
    expect(tiers.reduce((sum, t) => sum + t.height, 0)).toBeCloseTo(TOWER.height, 10);
  });

  it('respects the spire threshold', () => {
    expect(buildTowerTiers({ height: 54 }, { spireMinHeight: 55 })).toHaveLength(3);
    expect(buildTowerTiers({ height: 55 }, { spireMinHeight: 55 })).toHaveLength(4);
  });
});

describe('computeWindowGrid', () => {
  it('tiles the canvas with the requested cell size', () => {
    const grid = computeWindowGrid(256, 512, 16, 32);
    expect(grid.cols).toBe(16);
    expect(grid.rows).toBe(16);
    expect(grid.pitchX).toBeCloseTo(16, 10);
    expect(grid.pitchY).toBeCloseTo(32, 10);
  });

  it('never returns 0 columns/rows for cells larger than the canvas', () => {
    const grid = computeWindowGrid(32, 32, 100, 100);
    expect(grid.cols).toBe(1);
    expect(grid.rows).toBe(1);
    expect(grid.pitchX).toBeCloseTo(32, 10);
  });

  it('windows fill the requested fraction of each cell', () => {
    const grid = computeWindowGrid(128, 128, 16, 16, 0.5);
    expect(grid.windowWidth).toBeCloseTo(8, 10);
    expect(grid.windowHeight).toBeCloseTo(8, 10);
  });
});

describe('isWindowLit', () => {
  it('is deterministic and mixed (~lit and dark windows both occur)', () => {
    const results: boolean[] = [];
    for (let col = 0; col < 20; col++) {
      for (let row = 0; row < 20; row++) {
        const lit = isWindowLit(col, row);
        expect(lit).toBe(isWindowLit(col, row));
        results.push(lit);
      }
    }
    expect(results.some(Boolean)).toBe(true);
    expect(results.some((r) => !r)).toBe(true);
  });
});

describe('buildSunburstRays', () => {
  it('spans the requested arc symmetric around straight up', () => {
    const rays = buildSunburstRays(7, 20, 60);
    expect(rays).toHaveLength(7);
    expect(rays[0].angle).toBeCloseTo(-Math.PI / 2, 10);
    expect(rays.at(-1)!.angle).toBeCloseTo(Math.PI / 2, 10);
    expect(rays[3].angle).toBeCloseTo(0, 10);
    for (const ray of rays) {
      expect(ray.innerRadius).toBe(20);
      expect(ray.outerRadius).toBe(60);
    }
  });

  it('supports a partial span and single ray', () => {
    const rays = buildSunburstRays(1, 0, 10, Math.PI / 2);
    expect(rays).toHaveLength(1);
    expect(rays[0].angle).toBe(0);
  });
});

describe('buildChevronRows / chevronXPoints', () => {
  it('stacks rows evenly between top and bottom', () => {
    const rows = buildChevronRows(3, 10, 50);
    expect(rows.map((r) => r.y)).toEqual([10, 30, 50]);
    for (const row of rows) {
      expect(row.amplitude).toBeGreaterThan(0);
      expect(row.period).toBeGreaterThan(0);
    }
  });

  it('returns a single centered row for count 1 and none for count 0', () => {
    expect(buildChevronRows(1, 10, 50).map((r) => r.y)).toEqual([10]);
    expect(buildChevronRows(0, 10, 50)).toHaveLength(0);
  });

  it('chevron X points zig-zag across the full width', () => {
    const points = chevronXPoints(64, 32);
    expect(points[0]).toBe(0);
    expect(points.at(-1)).toBe(64);
    // Period 32 → half-period 16 steps, alternating up/down at each step.
    expect(points).toEqual([0, 16, 32, 48, 64]);
  });
});

describe('disposeAll', () => {
  it('disposes every non-null resource exactly once', () => {
    const a = { dispose: vi.fn() };
    const b = { dispose: vi.fn() };
    expect(disposeAll([a, null, undefined, b])).toBe(2);
    expect(a.dispose).toHaveBeenCalledTimes(1);
    expect(b.dispose).toHaveBeenCalledTimes(1);
  });

  it('is idempotent — already-disposed resources are skipped', () => {
    const a = { dispose: vi.fn() };
    disposeAll([a]);
    disposeAll([a, a]);
    expect(a.dispose).toHaveBeenCalledTimes(1);
  });

  it('tolerates an empty list', () => {
    expect(disposeAll([])).toBe(0);
  });
});
