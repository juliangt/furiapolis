import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial } from 'three';
import { buildKitBatchGroups, collectKitSubmeshes, countKitInstances, type KitSubmeshSpec } from './kitInstances';

/**
 * Pure grouping/matrix tests for the kit instancing expansion (issue #47
 * phase 2). `KitSubmeshSpec.mesh` is only a three.js handle consumed by the
 * component — the grouping math never touches it, so stubs suffice here.
 */
function spec(relativeMatrix: number[]): KitSubmeshSpec {
  return { mesh: {} as KitSubmeshSpec['mesh'], relativeMatrix };
}

describe('buildKitBatchGroups (issue #47 kit instancing)', () => {
  const IDENTITY = spec([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

  it('groups placements by sub-mesh, one group per sub-mesh of the asset', () => {
    const groups = buildKitBatchGroups(
      [
        { asset: 'kit.plate-floor', position: [0, 0, 0] },
        { asset: 'kit.plate-floor', position: [2, 0, 0] },
        { asset: 'kit.plate-floor', position: [4, 0, 0] },
      ],
      [IDENTITY, spec([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0])],
      'kit.plate-floor',
    );
    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.submeshIndex)).toEqual([0, 1]);
    expect(groups.every((g) => g.assetId === 'kit.plate-floor')).toBe(true);
    expect(countKitInstances(groups)).toBe(6);
  });

  it('composes placement position + rotY into world matrices (column-major)', () => {
    const groups = buildKitBatchGroups(
      [{ asset: 'kit.vault-tunnel', position: [6, 4, -2.25], rotationY: Math.PI / 2 }],
      [IDENTITY],
      'kit.vault-tunnel',
    );
    const m = groups[0].matrices[0];
    // Translation lives in elements 12..14 (column-major).
    expect(m[12]).toBeCloseTo(6);
    expect(m[13]).toBeCloseTo(4);
    expect(m[14]).toBeCloseTo(-2.25);
    // 90° yaw: +X axis maps to −Z (element [8] = world X·local Z... row 0 col 2).
    expect(m[0]).toBeCloseTo(Math.cos(Math.PI / 2));
    expect(m[2]).toBeCloseTo(-Math.sin(Math.PI / 2));
    expect(m[5]).toBeCloseTo(1); // no scale
  });

  it('multiplies the sub-mesh LOCAL transform after the placement transform', () => {
    // Sub-mesh offset 1 unit along local X, 2 along local Z.
    const groups = buildKitBatchGroups(
      [{ asset: 'kit.wall-brick-straight', position: [10, 0, 0], rotationY: Math.PI / 2 }],
      [spec([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 2, 1])],
      'kit.wall-brick-straight',
    );
    const m = groups[0].matrices[0];
    // Local offset (1, 0, 2) rotated 90° about Y → world (2, 0, -1); + placement (10, 0, 0).
    expect(m[12]).toBeCloseTo(12);
    expect(m[13]).toBeCloseTo(0);
    expect(m[14]).toBeCloseTo(-1);
  });

  it('defaults rotationY to 0 and preserves placement order within groups', () => {
    const groups = buildKitBatchGroups(
      [
        { asset: 'kit.railing-straight', position: [4, 0.1, -8.5], rotationY: Math.PI / 2 },
        { asset: 'kit.railing-straight', position: [7, 0.1, 0] },
        { asset: 'kit.railing-straight', position: [4, 0.1, 8.5], rotationY: Math.PI / 2 },
      ],
      [IDENTITY],
      'kit.railing-straight',
    );
    expect(groups[0].matrices).toHaveLength(3);
    expect(groups[0].matrices[0][12]).toBeCloseTo(4);
    expect(groups[0].matrices[1][12]).toBeCloseTo(7);
    expect(groups[0].matrices[2][14]).toBeCloseTo(8.5);
  });

  it('is deterministic: same placements → identical groups/matrices', () => {
    const placements = [
      { asset: 'kit.plate-floor' as const, position: [-15, 0, -1] as [number, number, number] },
      { asset: 'kit.plate-floor' as const, position: [-13, 0, -1] as [number, number, number] },
    ];
    const a = buildKitBatchGroups(placements, [IDENTITY], 'kit.plate-floor');
    const b = buildKitBatchGroups(placements, [IDENTITY], 'kit.plate-floor');
    expect(a).toEqual(b);
  });
});

describe('collectKitSubmeshes (issue #47 review fix)', () => {
  it('bakes transformed ancestors into the relative matrix (valve-giant handwheel case)', () => {
    // Real Blender-export shape: meshes nested under a transformed parent
    // (Handwheel_Spin carries a translation). The relative matrix must include
    // it, not just the mesh's own local transform.
    const material = new MeshBasicMaterial();
    const root = new Group();
    const spinner = new Group();
    spinner.name = 'Handwheel_Spin';
    spinner.position.set(0.9, 1, 0);
    const wheel = new Mesh(new BoxGeometry(1, 1, 1), material);
    wheel.name = 'Handwheel_Rim';
    spinner.add(wheel);
    root.add(spinner);

    const specs = collectKitSubmeshes(root);
    expect(specs).toHaveLength(1);
    const m = new Matrix4().fromArray(specs[0].relativeMatrix);
    // Translation includes the parent's (0.9, 1, 0).
    expect(m.elements[12]).toBeCloseTo(0.9);
    expect(m.elements[13]).toBeCloseTo(1);
    expect(m.elements[14]).toBeCloseTo(0);
  });

  it('returns no sub-meshes when the asset contains a SkinnedMesh (fallback path)', () => {
    const root = new Group();
    const skinned = new Mesh(new BoxGeometry(1, 1, 1));
    (skinned as unknown as { isSkinnedMesh: boolean }).isSkinnedMesh = true;
    root.add(skinned);
    expect(collectKitSubmeshes(root)).toHaveLength(0);
  });
});
