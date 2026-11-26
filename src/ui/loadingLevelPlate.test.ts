/**
 * Tests for the loading-screen level plate (RF-085, issue #122).
 *
 * The pure resolution (`loadingLevelPlate`) is unit-tested directly: the
 * catalog-driven kicker, the manifest name/cota and the defensive unknown-id
 * path. Rendering is thin React wiring in `LoadingScreen.tsx` (vitest runs
 * in a node environment — no DOM), so its catalog-only-strings discipline is
 * covered with the same documented source-scan heuristic as
 * `hudChromeGuard.test.ts` / `catalog.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadingLevelPlate } from './loadingLevelPlate';
import { LEVELS } from '@/core/config';
import { t } from '@/core/i18n';

const read = (rel: string): string => readFileSync(join(__dirname, rel), 'utf8');

describe('loadingLevelPlate (issue #122, RF-085)', () => {
  it('returns the level name and cota for every manifest level', () => {
    LEVELS.forEach((level, index) => {
      const plate = loadingLevelPlate(level.id);
      expect(plate).not.toBeNull();
      expect(plate?.name).toBe(level.name);
      expect(plate?.cota).toBe(level.cota);
      expect(plate?.name.length).toBeGreaterThan(0);
      expect(plate?.cota.length).toBeGreaterThan(0);
      void index;
    });
  });

  it('builds the campaign-position kicker from the catalog', () => {
    const plate = loadingLevelPlate(LEVELS[0].id);
    expect(plate?.kicker).toBe(t('loading.level.kicker', { index: 1, total: LEVELS.length }));
    expect(plate?.kicker).toContain('1');
    expect(plate?.kicker).toContain(String(LEVELS.length));
  });

  it('uses 1-based indexing (level 2 → index 2)', () => {
    const plate = loadingLevelPlate(LEVELS[1].id);
    expect(plate?.kicker).toBe(t('loading.level.kicker', { index: 2, total: LEVELS.length }));
  });

  it('yields null for an unknown level id (never crashes the loader)', () => {
    expect(loadingLevelPlate('level-99')).toBeNull();
    expect(loadingLevelPlate('')).toBeNull();
  });

  it('LoadingScreen renders the plate via the helper, classes included', () => {
    const source = read('./LoadingScreen.tsx');
    expect(source).toContain('loadingLevelPlate');
    expect(source).toContain('loading-screen__level-name');
    expect(source).toContain('loading-screen__level-cota');
    expect(source).toContain('plate.kicker');
    expect(source).toContain('plate.name');
    expect(source).toContain('plate.cota');
    // No hardcoded plate text: the plate strings only flow through the helper.
    expect(source).not.toMatch(/COTA|Nivel \d/);
  });

  it('kicker key exists in the es-AR catalog', () => {
    const dictionary = read('../core/i18n/es-AR.ts');
    expect(dictionary).toContain("'loading.level.kicker'");
  });
});
