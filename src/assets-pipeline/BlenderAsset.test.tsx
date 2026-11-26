import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';

const useGLTFMock = vi.fn();
vi.mock('@react-three/drei', () => ({ useGLTF: (...args: unknown[]) => useGLTFMock(...args) }));

import { BlenderAsset } from './BlenderAsset';
import { useNamedNodes } from './named-nodes-context';
import { assetCache } from './loaders/AssetCache';
import type { NamedNodeMap } from './loaders/types';

/**
 * Model scene shaped like the staticMeshMerge fixtures: three sibling static
 * meshes (two sharing one material + layout) plus one named animated node
 * holding a mesh of its own.
 */
function mergeableScene(): Group {
  const scene = new Group();
  scene.name = 'Root';
  const matA = new MeshBasicMaterial();
  const matB = new MeshBasicMaterial();
  const static1 = new Mesh(new BoxGeometry(1, 1, 1), matA);
  static1.name = 'Static.A';
  const static2 = new Mesh(new BoxGeometry(1, 1, 1), matA);
  static2.name = 'Static.B';
  static2.position.set(2, 0, 0);
  const other = new Mesh(new BoxGeometry(1, 1, 1), matB);
  other.name = 'Static.C';
  const rotor = new Mesh(new BoxGeometry(1, 1, 1), matB);
  rotor.name = 'RotorMesh';
  const animated = new Group();
  animated.name = 'Rotor';
  animated.add(rotor);
  scene.add(static1, static2, other, animated);
  return scene;
}

/** Renders a BlenderAsset and captures its NamedNodesContext from a child. */
function renderWithNodes(props: {
  asset: 'test.monolith' | 'test.crate';
  nodeName?: string;
  mergeStaticExcept?: string[];
}): NamedNodeMap {
  useGLTFMock.mockReturnValue({ scene: mergeableScene(), materials: {}, animations: [] });
  let captured: NamedNodeMap = {};
  const Spy = () => {
    captured = useNamedNodes();
    return null;
  };
  renderToStaticMarkup(createElement(BlenderAsset, props, createElement(Spy)));
  return captured;
}

beforeEach(() => {
  useGLTFMock.mockReset();
  assetCache.clear();
});

describe('BlenderAsset (SSR render of the component body)', () => {
  it('renders the cloned full scene and publishes every named node', () => {
    const nodes = renderWithNodes({ asset: 'test.monolith' });
    expect(nodes.Root).toBeDefined();
    expect(nodes['Static.A']).toBeDefined();
    expect(nodes.Rotor).toBeDefined();
  });

  it('nodeName resolves in the node map (subtree targeting)', () => {
    const nodes = renderWithNodes({ asset: 'test.monolith', nodeName: 'Rotor' });
    expect(nodes.Rotor).toBeDefined();
  });

  it('merges static sub-meshes when mergeStaticExcept is set (one merged mesh per group)', () => {
    const nodes = renderWithNodes({
      asset: 'test.crate',
      mergeStaticExcept: ['Rotor'],
    });
    const names = Object.keys(nodes);
    // Merged meshes replace the two same-layout static meshes. Both share the
    // `${asset}#merged-static` name, so the node map keeps the first (the
    // duplicate-name guard) — one entry for the root group plus one inside
    // the animated subtree.
    expect(names.filter((n) => n === 'test.crate#merged-static').length).toBe(1);
    expect(names).not.toContain('Static.A');
    expect(names).not.toContain('Static.B');
    // Unmergeable straggler keeps its individual mesh.
    expect(names).toContain('Static.C');
  });

  it('skips the static-merge path entirely when nodeName targets a subtree', () => {
    const nodes = renderWithNodes({
      asset: 'test.monolith',
      nodeName: 'Rotor',
      mergeStaticExcept: ['Rotor'],
    });
    // No merged mesh was created: the merge only runs for full-scene
    // instances (subtree renders have no root to re-parent onto).
    expect(Object.keys(nodes).some((n) => n.includes('#merged-static'))).toBe(false);
    expect(nodes['Static.A']).toBeDefined();
  });

  it('re-uses cached merged geometries across instances of the same (asset, list)', () => {
    renderWithNodes({ asset: 'test.crate', mergeStaticExcept: ['Rotor'] });
    // Second mount must not throw on cache reuse (issue #47 phase 3
    // contract: one merge per (asset id, list), shared across instances).
    expect(() => renderWithNodes({ asset: 'test.crate', mergeStaticExcept: ['Rotor'] })).not.toThrow();
  });

  it('handles assets whose scene has no mergeable meshes at all', () => {
    useGLTFMock.mockImplementation(() => {
      const scene = new Group();
      scene.name = 'Solo';
      return { scene, materials: {}, animations: [] };
    });
    let captured: NamedNodeMap = {};
    const Spy = () => {
      captured = useNamedNodes();
      return null;
    };
    expect(() =>
      renderToStaticMarkup(
        createElement(
          BlenderAsset,
          { asset: 'test.crate', mergeStaticExcept: [] },
          createElement(Spy),
        ),
      ),
    ).not.toThrow();
    expect(captured.Solo).toBeDefined();
  });

  it('renders an empty wrapper for an unknown nodeName', () => {
    useGLTFMock.mockReturnValue({ scene: mergeableScene(), materials: {}, animations: [] });
    const markup = renderToStaticMarkup(
      createElement(BlenderAsset, { asset: 'test.monolith', nodeName: 'Nope' }),
    );
    // The children stay empty: `target` is undefined → the primitive is skipped.
    expect(markup).toBe('<group></group>');
  });
});
