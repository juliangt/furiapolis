import { describe, expect, it } from 'vitest';
import {
  buildOrGetStaticMerge,
  collectStaticSplit,
  mergedStaticCacheSize,
  mergeStaticByMaterial,
  type StaticMeshSpec,
} from './staticMeshMerge';
import {
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
} from 'three';

/**
 * Static sub-mesh merge tests (issue #47 phase 3). Real three.js geometries
 * and materials (tiny boxes) so `mergeGeometries` runs for real; no GLTF or
 * renderer involved.
 */

function staticMesh(
  name: string,
  material: MeshBasicMaterial | MeshStandardMaterial,
  x = 0,
): { mesh: Mesh; spec: StaticMeshSpec } {
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), material);
  mesh.name = name;
  mesh.updateMatrix();
  const m = new Matrix4().makeTranslation(x, 0, 0);
  return {
    mesh,
    spec: {
      geometry: mesh.geometry,
      material,
      matrix: Array.from(m.elements),
      mesh,
    },
  };
}

describe('collectStaticSplit (issue #47 phase 3)', () => {
  const mat = new MeshBasicMaterial();

  function scene(): { root: Group; staticA: Mesh; staticB: Mesh; wheel: Mesh; wheelChild: Mesh } {
    const root = new Group();
    const staticA = new Mesh(new BoxGeometry(1, 1, 1), mat);
    staticA.name = 'Base';
    const staticB = new Mesh(new BoxGeometry(1, 1, 1), mat);
    staticB.position.setX(3);
    const spinner = new Group();
    spinner.name = 'WheelSpin';
    const wheel = new Mesh(new BoxGeometry(1, 1, 1), mat);
    const wheelChild = new Mesh(new BoxGeometry(1, 1, 1), mat);
    wheelChild.position.setY(2);
    spinner.add(wheel, wheelChild);
    root.add(staticA, staticB, spinner);
    root.updateMatrixWorld(true);
    return { root, staticA, staticB, wheel, wheelChild };
  }

  it('keeps the animated node and its descendants individual', () => {
    const s = scene();
    const split = collectStaticSplit(s.root, ['WheelSpin']);
    expect(split.animatedMeshes).toEqual([s.wheel, s.wheelChild]);
  });

  it('collects the remaining meshes with their transform relative to the root', () => {
    const s = scene();
    const split = collectStaticSplit(s.root, ['WheelSpin']);
    expect(split.staticMeshes).toHaveLength(2);
    const b = split.staticMeshes.find((spec) => spec.mesh === s.staticB);
    expect(b?.matrix[12]).toBeCloseTo(3); // column-major translation X
    const a = split.staticMeshes.find((spec) => spec.mesh === s.staticA);
    expect(a?.matrix[12]).toBeCloseTo(0);
  });

  it('merges everything when the animated list is empty', () => {
    const s = scene();
    const split = collectStaticSplit(s.root, []);
    expect(split.animatedMeshes).toHaveLength(0);
    expect(split.staticMeshes).toHaveLength(4);
  });

  it('tolerates missing animated names (node not in the asset)', () => {
    const s = scene();
    const split = collectStaticSplit(s.root, ['DoesNotExist']);
    expect(split.animatedMeshes).toHaveLength(0);
    expect(split.staticMeshes).toHaveLength(4);
  });
});

describe('mergeStaticByMaterial (issue #47 phase 3)', () => {
  it('merges same-material static meshes into one group with transforms baked', () => {
    const mat = new MeshBasicMaterial();
    const { spec: a } = staticMesh('a', mat, 0);
    const { spec: b } = staticMesh('b', mat, 5);
    const { groups, unmergeable } = mergeStaticByMaterial([a, b]);
    expect(unmergeable).toHaveLength(0);
    expect(groups).toHaveLength(1);
    // Merged box pair: 2 × 24 vertices (indexed BoxGeometry), second box
    // centered at x 5.
    const pos = groups[0].geometry.getAttribute('position');
    expect(pos.count).toBe(48);
    let maxX = -Infinity;
    for (let i = 0; i < pos.count; i++) maxX = Math.max(maxX, pos.getX(i));
    expect(maxX).toBeCloseTo(5.5);
  });

  it('splits groups per material', () => {
    const matA = new MeshBasicMaterial();
    const matB = new MeshStandardMaterial();
    const { spec: a } = staticMesh('a', matA);
    const { spec: b } = staticMesh('b', matB);
    const { groups, unmergeable } = mergeStaticByMaterial([a, b]);
    expect(groups).toHaveLength(0); // singletons are not merged
    expect(unmergeable).toHaveLength(2);
  });

  it('keeps single-mesh groups unmerged (no gain from a clone+bake)', () => {
    const mat = new MeshBasicMaterial();
    const { spec: a } = staticMesh('a', mat);
    const { groups, unmergeable } = mergeStaticByMaterial([a]);
    expect(groups).toHaveLength(0);
    expect(unmergeable).toEqual([a]);
  });

  it('does not mutate the source geometries', () => {
    const mat = new MeshBasicMaterial();
    const { spec: a } = staticMesh('a', mat, 7);
    const before = a.geometry.getAttribute('position').clone();
    mergeStaticByMaterial([a, staticMesh('b', mat, 0).spec]);
    const after = a.geometry.getAttribute('position');
    expect(after.array).toEqual(before.array);
  });
});

describe('buildOrGetStaticMerge cache (issue #47 phase 3)', () => {
  it('builds once per key and returns the same groups and merged specs', () => {
    const mat = new MeshBasicMaterial();
    const { spec: a } = staticMesh('a', mat, 0);
    const { spec: b } = staticMesh('b', mat, 5);
    const key = `test-asset|WheelSpin#${mergedStaticCacheSize()}`;
    const first = buildOrGetStaticMerge(key, [a, b]);
    expect(first.groups).toHaveLength(1);
    expect(first.mergedIndices).toEqual([0, 1]);
    const second = buildOrGetStaticMerge(key, [a, b]);
    expect(second.groups).toBe(first.groups);
    expect(second.mergedIndices).toBe(first.mergedIndices);
  });
});
