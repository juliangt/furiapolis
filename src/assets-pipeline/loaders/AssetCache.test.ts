import { describe, expect, it } from 'vitest';
import type { Group } from 'three';
import { assetCache } from './AssetCache';
import type { BlenderModel } from './types';

function fakeModel(id: string): BlenderModel {
  return {
    scene: { name: id } as unknown as Group,
    nodes: {},
    materials: {},
    animations: [],
  };
}

describe('AssetCache', () => {
  it('starts empty and reports misses for unknown ids', () => {
    assetCache.clear();
    expect(assetCache.size).toBe(0);
    expect(assetCache.get('test.monolith')).toBeUndefined();
    expect(assetCache.has('test.monolith')).toBe(false);
    expect(assetCache.ids()).toEqual([]);
  });

  it('stores and retrieves one entry per asset id', () => {
    assetCache.clear();
    const model = fakeModel('monolith');
    assetCache.set('test.monolith', model);
    expect(assetCache.has('test.monolith')).toBe(true);
    expect(assetCache.get('test.monolith')).toBe(model);
    expect(assetCache.size).toBe(1);
    expect(assetCache.ids()).toEqual(['test.monolith']);
  });

  it('overwrites an id with the latest model (identity layer, not append)', () => {
    assetCache.clear();
    const first = fakeModel('a');
    const second = fakeModel('b');
    assetCache.set('test.crate', first);
    assetCache.set('test.crate', second);
    expect(assetCache.get('test.crate')).toBe(second);
    expect(assetCache.size).toBe(1);
  });

  it('clear() removes every entry', () => {
    assetCache.set('test.monolith', fakeModel('a'));
    assetCache.set('test.crate', fakeModel('b'));
    expect(assetCache.size).toBe(2);
    assetCache.clear();
    expect(assetCache.size).toBe(0);
    expect(assetCache.has('test.monolith')).toBe(false);
  });
});
