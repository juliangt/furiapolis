import { Suspense } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The pipeline barrel is mocked: this suite covers the level loader/preload
// wiring (chunk resolution, fail-safe fallbacks, preload sets), not asset
// downloading.
const preloadAssetsMock = vi.fn();
vi.mock('@/assets-pipeline', () => ({
  preloadAssets: (...args: unknown[]) => preloadAssetsMock(...args),
}));

// Every level chunk is mocked so the loader bodies run without pulling the
// three.js/R3F scene components into a node-environment test.
vi.mock('./level-01/Level01', () => ({ Level01: () => null }));
vi.mock('./level-01/level-01.data', () => ({ LEVEL_01_KIT: [{ asset: 'prop.n1.wagon' }] }));
vi.mock('./level-02/Level02', () => ({ Level02: () => null }));
vi.mock('./level-02/level-02.data', () => ({ LEVEL_02_KIT: [{ asset: 'prop.n2.boiler' }] }));
vi.mock('./level-03/Level03', () => ({ Level03: () => null }));
vi.mock('./level-03/level-03.data', () => ({ LEVEL_03_KIT: [] }));
vi.mock('./level-04/Level04', () => ({ Level04: () => null }));
vi.mock('./level-04/level-04.data', () => ({ LEVEL_04_KIT: [] }));
vi.mock('./level-05/Level05', () => ({ Level05: () => null }));
vi.mock('./level-05/level-05.data', () => ({ LEVEL_05_KIT: [] }));
vi.mock('./level-06/Level06', () => ({ Level06: () => null }));
vi.mock('./level-06/level-06.data', () => ({ LEVEL_06_KIT: [] }));
vi.mock('./level-07/Level07', () => ({ Level07: () => null }));
vi.mock('./level-08/Level08', () => ({ Level08: () => null }));

import { LEVELS } from '@/core/config';
import {
  LEVEL_COMPONENTS,
  isPenultimateCheckpoint,
  levelAssetIds,
  loadLevelModule,
  preloadLevelAssets,
  preloadNextLevel,
} from './index';

const LEVEL_IDS = LEVELS.map((level) => level.id);

beforeEach(() => {
  preloadAssetsMock.mockClear();
});

describe('loadLevelModule (per-level chunk loaders, issue #21 part 2)', () => {
  it('resolves the component + kit for every manifest level id', async () => {
    for (const levelId of LEVEL_IDS) {
      const mod = await loadLevelModule(levelId);
      expect(typeof mod.component, levelId).toBe('function');
      expect(Array.isArray(mod.kit), levelId).toBe(true);
    }
  });

  it('falls back to the first level on unknown ids (fail-safe)', async () => {
    const fallback = await loadLevelModule('level-01');
    const unknown = await loadLevelModule('level-99');
    expect(unknown.component).toBe(fallback.component);
    expect(unknown.kit).toEqual(fallback.kit);
  });

  it('memoizes the module promise (one dynamic import per level)', async () => {
    const first = loadLevelModule('level-02');
    const second = loadLevelModule('level-02');
    expect(second).toBe(first);
    await Promise.all([first, second]);
  });
});

describe('levelAssetIds (preload set computation)', () => {
  it('includes player assets plus kit and mechanism assets, deduplicated', () => {
    const ids = levelAssetIds([{ asset: 'prop.n1.wagon' }, { asset: 'prop.n1.wagon' }], [
      'game.calibration-station',
      'char.juan', // duplicate of the always-present player asset
    ]);
    expect(ids).toContain('char.juan');
    expect(ids).toContain('tool.diapason');
    expect(ids).toContain('prop.n1.wagon');
    expect(ids).toContain('game.calibration-station');
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('preloadLevelAssets (E07e part 4)', () => {
  it('preloads the level chunk assets plus its mechanism props', async () => {
    await preloadLevelAssets('level-01');
    const ids = preloadAssetsMock.mock.calls[0][0] as string[];
    expect(ids).toContain('char.juan');
    expect(ids).toContain('tool.diapason');
    expect(ids).toContain('prop.n1.wagon'); // from the level's kit chunk
    expect(ids).toContain('game.calibration-station'); // mechanism prop
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('preloads mechanism-only assets for kit-less levels (N7/N8)', async () => {
    await preloadLevelAssets('level-07');
    const ids = preloadAssetsMock.mock.calls[0][0] as string[];
    expect(ids).toContain('char.varga');
    expect(ids).toContain('game.calibration-station');
    expect(ids).not.toContain('prop.n1.wagon');

    await preloadLevelAssets('level-08');
    const bossIds = preloadAssetsMock.mock.calls[1][0] as string[];
    expect(bossIds).toContain('boss.moloch.core');
  });

  it('is a fail-safe no-op set for unknown ids (falls back to N1, no mechanisms)', async () => {
    await preloadLevelAssets('level-99');
    const ids = preloadAssetsMock.mock.calls[0][0] as string[];
    expect(ids).toContain('char.juan');
    expect(ids).not.toContain('game.calibration-station');
  });
});

describe('preloadNextLevel (RF-084 next-level warm start)', () => {
  it('warm-starts the next level (chunk + assets)', async () => {
    preloadNextLevel('level-01');
    // Fire-and-forget: let the async preload settle before asserting.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(preloadAssetsMock).toHaveBeenCalled();
    const ids = preloadAssetsMock.mock.calls.at(-1)![0] as string[];
    expect(ids).toContain('prop.n2.piston'); // N2 mechanism asset
  });

  it('is idempotent — repeated calls start no new preloads', () => {
    preloadNextLevel('level-01');
    expect(preloadAssetsMock).not.toHaveBeenCalled();
  });

  it('is a no-op on the last level and unknown ids', () => {
    preloadNextLevel('level-08');
    preloadNextLevel('level-99');
    expect(preloadAssetsMock).not.toHaveBeenCalled();
  });
});

describe('isPenultimateCheckpoint (RF-084 preload trigger)', () => {
  it('flags only the penultimate station of the level', () => {
    expect(isPenultimateCheckpoint('level-01', 'st-n1-01')).toBe(true);
    expect(isPenultimateCheckpoint('level-01', 'st-n1-02')).toBe(false);
    expect(isPenultimateCheckpoint('level-01', null)).toBe(false);
    expect(isPenultimateCheckpoint('level-99', 'st-n1-01')).toBe(false);
  });
});

describe('LEVEL_COMPONENTS (lazy chunk registry)', () => {
  it('stays total against the manifest', () => {
    for (const levelId of LEVEL_IDS) {
      expect(LEVEL_COMPONENTS[levelId], levelId).toBeDefined();
    }
  });

  it('lazy factories resolve the level component through loadLevelModule', async () => {
    // Rendering inside Suspense triggers each lazy factory (which maps the
    // loaded module's `component` to the lazy `default`).
    for (const levelId of LEVEL_IDS) {
      const Lazy = LEVEL_COMPONENTS[levelId];
      expect(() => renderToStaticMarkup(<Suspense fallback={null}><Lazy /></Suspense>), levelId).not.toThrow();
    }
    // After triggering every factory, the underlying loaders all resolve.
    for (const levelId of LEVEL_IDS) {
      await loadLevelModule(levelId);
    }
  });
});
