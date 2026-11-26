import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Group, Mesh, MeshBasicMaterial, BoxGeometry } from 'three';

const useGLTFMock = vi.fn();
vi.mock('@react-three/drei', () => ({ useGLTF: (...args: unknown[]) => useGLTFMock(...args) }));

import { gameEvents } from '@/core/events';
import { assetCache } from './AssetCache';
import type { BlenderModel } from './types';
import { collectNamedNodes, useBlenderModel } from './useBlenderModel';

/** Minimal Blender-like gltf result: a scene with two named meshes. */
function fakeGltf(): {
  scene: Group;
  materials: Record<string, MeshBasicMaterial>;
  animations: never[];
} {
  const scene = new Group();
  scene.name = 'Root';
  const material = new MeshBasicMaterial();
  const a = new Mesh(new BoxGeometry(), material);
  a.name = 'Spire';
  const b = new Mesh(new BoxGeometry(), material);
  b.name = 'Base';
  scene.add(a, b);
  return { scene, materials: { Mat: material }, animations: [] };
}

beforeEach(() => {
  useGLTFMock.mockReset();
  assetCache.clear();
});

describe('collectNamedNodes', () => {
  it('indexes every named node by name (depth-first)', () => {
    const gltf = fakeGltf();
    const nodes = collectNamedNodes(gltf.scene);
    expect(nodes.Root).toBe(gltf.scene);
    expect(nodes.Spire).toBeDefined();
    expect(nodes.Base).toBeDefined();
  });

  it('skips unnamed nodes', () => {
    const gltf = fakeGltf();
    const anonymous = new Group();
    gltf.scene.add(anonymous);
    const nodes = collectNamedNodes(gltf.scene);
    expect(Object.keys(nodes).sort()).toEqual(['Base', 'Root', 'Spire']);
  });

  it('warns and keeps the FIRST occurrence on duplicated names', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const first = new Group();
      first.name = 'Dup';
      const second = new Group();
      second.name = 'Dup';
      const root = new Group();
      root.add(first, second);
      const nodes = collectNamedNodes(root);
      expect(nodes.Dup).toBe(first);
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('duplicado "Dup"'));
    } finally {
      warnSpy.mockRestore();
    }
  });
});

/** Runs the hook inside a real React component (hooks need a renderer). */
function runHook(assetId: Parameters<typeof useBlenderModel>[0]): BlenderModel {
  let captured: BlenderModel | undefined;
  const Probe = () => {
    captured = useBlenderModel(assetId);
    return null;
  };
  renderToStaticMarkup(createElement(Probe));
  return captured as BlenderModel;
}

describe('useBlenderModel', () => {
  it('resolves the manifest URL and normalizes the gltf to a BlenderModel', () => {
    const gltf = fakeGltf();
    useGLTFMock.mockReturnValue(gltf);
    const model = runHook('test.monolith');
    expect(useGLTFMock).toHaveBeenCalledWith('/models/test/monolith.glb', false, true);
    expect(model.scene).toBe(gltf.scene);
    expect(model.nodes.Spire).toBeDefined();
    expect(model.materials.Mat).toBe(gltf.materials.Mat);
    expect(model.animations).toEqual([]);
  });

  it('activates the Draco decoder path only for draco assets', () => {
    useGLTFMock.mockReturnValue(fakeGltf());
    runHook('kit.wall-brick-straight');
    expect(useGLTFMock.mock.calls[0][1]).not.toBe(false);
  });

  it('caches by asset id and emits asset:loaded exactly once', () => {
    useGLTFMock.mockReturnValue(fakeGltf());
    const emitSpy = vi.spyOn(gameEvents, 'emit');
    try {
      runHook('test.monolith');
      runHook('test.monolith');
      expect(emitSpy).toHaveBeenCalledTimes(1);
      expect(emitSpy).toHaveBeenCalledWith('asset:loaded', { assetId: 'test.monolith' });
      expect(assetCache.has('test.monolith')).toBe(true);
    } finally {
      emitSpy.mockRestore();
    }
  });

  it('does not re-emit when the model was already in the cache', () => {
    assetCache.set('test.crate', {
      scene: new Group(),
      nodes: {},
      materials: {},
      animations: [],
    });
    useGLTFMock.mockReturnValue(fakeGltf());
    const emitSpy = vi.spyOn(gameEvents, 'emit');
    try {
      runHook('test.crate');
      expect(emitSpy).not.toHaveBeenCalled();
    } finally {
      emitSpy.mockRestore();
    }
  });

  it('exposes collected named nodes to the consumer', () => {
    useGLTFMock.mockReturnValue(fakeGltf());
    expect(runHook('test.monolith').nodes.Spire).toBeDefined();
  });
});
