import { describe, expect, it } from 'vitest';
import { MODEL_ASSETS } from '@/assets-pipeline/registry';
import { isTranslationKey } from '@/core/i18n';
import { LEVELS } from './levels.config';
import { LEVEL_BACKDROPS } from './backdrops.config';

/**
 * FogExp2 fades to ~10% at depth ≈ 1.52/density — the "read band" edge.
 * Backdrop enclosure must sit inside (walls) or just beyond it (skyline
 * reads as a fading silhouette, not a hard object).
 */
const fogReadBand = (density: number) => 1.52 / density;

/**
 * Backdrop config integrity (issue #170): mural text is always a catalog
 * key (AGENTS rule 4 — player-facing Spanish never hardcoded in scene) and
 * landmark silhouettes reference registered model assets (AGENTS rule 3).
 */
describe('backdrops.config integrity (issue #170)', () => {
  it('every mural textKey is an i18n catalog key', () => {
    for (const config of Object.values(LEVEL_BACKDROPS)) {
      for (const mural of config.murals ?? []) {
        expect(isTranslationKey(mural.textKey), mural.textKey).toBe(true);
      }
    }
  });

  it('every backdrop landmark references a registered model asset', () => {
    for (const config of Object.values(LEVEL_BACKDROPS)) {
      for (const landmark of config.landmarks ?? []) {
        expect(MODEL_ASSETS[landmark.asset as keyof typeof MODEL_ASSETS], landmark.asset).toBeDefined();
      }
    }
  });

  it('walled interiors and open exteriors follow the stratum split (N1-N8)', () => {
    const enclosure = (id: string) => LEVEL_BACKDROPS[id]!.enclosure;
    expect(enclosure('level-01')).toBe('walled');
    expect(enclosure('level-02')).toBe('walled');
    expect(enclosure('level-03')).toBe('open');
    expect(enclosure('level-04')).toBe('walled');
    expect(enclosure('level-05')).toBe('open');
    expect(enclosure('level-06')).toBe('walled');
    expect(enclosure('level-07')).toBe('walled');
    expect(enclosure('level-08')).toBe('open');
  });

  it('no backdrop declares physics (backdrop is outside the physics world)', () => {
    // Structural guard: BackdropConfig carries no collider data at all —
    // asserted by absence of any collider-like keys in the config shape.
    for (const config of Object.values(LEVEL_BACKDROPS)) {
      expect(JSON.stringify(config)).not.toMatch(/collider/i);
    }
  });
});

describe('backdrop/fog pairing (issue #170 fog retune)', () => {
  const levelById = new Map(LEVELS.map((level) => [level.id, level]));

  it('every level: fog density thinned enough for its enclosure to read', () => {
    for (const [id, config] of Object.entries(LEVEL_BACKDROPS)) {
      const level = levelById.get(id);
      expect(level, id).toBeDefined();
      const density = level!.ambience.fog.density;
      const band = fogReadBand(density);
      if (config.walls) {
        // Walls must be clearly readable (well inside the band).
        expect(config.walls.radius, id).toBeLessThan(band);
      }
      if (config.skyline) {
        // Skyline may sit at/beyond the band edge — silhouette read only.
        expect(config.skyline.radius, id).toBeLessThan(band * 2.2);
      }
    }
  });
});
