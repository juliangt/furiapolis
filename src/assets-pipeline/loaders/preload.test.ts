import { beforeEach, describe, expect, it, vi } from 'vitest';

const preloadMock = vi.fn();
vi.mock('@react-three/drei', () => ({
  useGLTF: { preload: (...args: unknown[]) => preloadMock(...args) },
}));

import { preloadAssets } from './preload';

beforeEach(() => {
  preloadMock.mockClear();
});

describe('preloadAssets', () => {
  it('preloads every requested asset via useGLTF.preload with manifest URL', () => {
    preloadAssets(['test.monolith', 'test.crate']);
    expect(preloadMock).toHaveBeenCalledTimes(2);
    expect(preloadMock.mock.calls[0][0]).toBe('/models/test/monolith.glb');
    expect(preloadMock.mock.calls[1][0]).toBe('/models/test/crate.glb');
    // Last arg is `true` (uniform material sharing) in both calls.
    expect(preloadMock.mock.calls[0][2]).toBe(true);
    expect(preloadMock.mock.calls[1][2]).toBe(true);
  });

  it('ignores duplicated ids (useGLTF already caches by URL)', () => {
    preloadAssets(['test.monolith', 'test.monolith', 'test.crate', 'test.monolith']);
    expect(preloadMock).toHaveBeenCalledTimes(2);
  });

  it('throws on unknown ids, same contract as consumption', () => {
    expect(() => preloadAssets(['not.an.asset' as never])).toThrow(/desconocido/);
    expect(preloadMock).not.toHaveBeenCalled();
  });

  it('accepts an empty set without touching the loader', () => {
    preloadAssets([]);
    expect(preloadMock).not.toHaveBeenCalled();
  });
});
