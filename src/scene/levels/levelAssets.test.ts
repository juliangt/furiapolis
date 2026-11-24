import { describe, expect, it } from 'vitest';
import { MODEL_ASSETS, type ModelAssetId } from '@/assets-pipeline/registry';
import { LEVEL_01_KIT } from './level-01/level-01.data';
import { levelAssetIds } from './index';

describe('levelAssetIds (E07e part 4 — per-level preloading)', () => {
  it('includes the player assets mounted in every level', () => {
    const ids = levelAssetIds([]);
    expect(ids).toContain('char.kael');
    expect(ids).toContain('tool.diapason');
  });

  it('includes every distinct kit asset placed by N1', () => {
    const ids = levelAssetIds(LEVEL_01_KIT);
    for (const piece of LEVEL_01_KIT) {
      expect(ids).toContain(piece.asset);
    }
    // Deduplicated: at most one entry per distinct id.
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only contains ids registered in the manifest (rule 3)', () => {
    const known = new Set(Object.keys(MODEL_ASSETS));
    for (const id of levelAssetIds(LEVEL_01_KIT)) {
      expect(known.has(id as ModelAssetId)).toBe(true);
    }
  });

  it('stays strictly smaller than the registry (nothing unused is preloaded)', () => {
    const ids = levelAssetIds(LEVEL_01_KIT);
    expect(ids.length).toBeLessThan(Object.keys(MODEL_ASSETS).length);
    expect(ids).not.toContain('test.monolith');
    expect(ids).not.toContain('test.crate');
  });
});
