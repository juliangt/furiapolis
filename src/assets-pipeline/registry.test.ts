import { describe, expect, it } from 'vitest';
import { MODEL_ASSETS, getColliderPreset, getModelAsset, listModelAssets, type ColliderShape, type ModelAssetId } from './registry';

/** True if a local point is inside a proxy shape (rotY-aware for boxes). */
function pointInShape(px: number, py: number, pz: number, shape: ColliderShape): boolean {
  const [ox, oy, oz] = shape.offset ?? [0, 0, 0];
  if (shape.type === 'box') {
    const c = Math.cos(shape.rotY ?? 0);
    const s = Math.sin(shape.rotY ?? 0);
    const dx = px - ox;
    const dz = pz - oz;
    const [hx, hy, hz] = shape.halfExtents;
    return (
      Math.abs(dx * c - dz * s) <= hx &&
      Math.abs(py - oy) <= hy &&
      Math.abs(dx * s + dz * c) <= hz
    );
  }
  const dx = px - ox;
  const dz = pz - oz;
  return dx * dx + dz * dz <= shape.radius ** 2 && Math.abs(py - oy) <= shape.halfHeight;
}

describe('kit collider presets (RF-131 / SPEC 13 §2.1)', () => {
  it('every kit.* asset declares a collider preset (solid or none)', () => {
    const kitIds = Object.keys(MODEL_ASSETS).filter((id) => id.startsWith('kit.'));
    expect(kitIds.length).toBeGreaterThan(15);
    for (const id of kitIds) {
      expect(getColliderPreset(id as ModelAssetId), id).toBeDefined();
    }
  });

  it('solid presets only use finite, positive shape dimensions', () => {
    for (const id of Object.keys(MODEL_ASSETS)) {
      const preset = getColliderPreset(id as ModelAssetId);
      if (preset?.kind !== 'solid') continue;
      expect(preset.shapes.length, id).toBeGreaterThan(0);
      for (const shape of preset.shapes) {
        if (shape.type === 'box') {
          for (const he of shape.halfExtents) {
            expect(he, id).toBeGreaterThan(0);
            expect(Number.isFinite(he), id).toBe(true);
          }
        } else {
          expect(shape.radius, id).toBeGreaterThan(0);
          expect(shape.halfHeight, id).toBeGreaterThan(0);
        }
        if (shape.offset) {
          for (const o of shape.offset) expect(Number.isFinite(o), id).toBe(true);
        }
        if (shape.type === 'box' && shape.rotY !== undefined) {
          expect(Number.isFinite(shape.rotY), id).toBe(true);
        }
      }
    }
  });

  it('KIT-01 straight wall: solid 4 x 4 base-centered box', () => {
    const preset = getColliderPreset('kit.wall-brick-straight');
    expect(preset?.kind).toBe('solid');
    if (preset?.kind !== 'solid') return;
    expect(preset.verify).toBe('fit');
    expect(preset.shapes).toHaveLength(1);
    const box = preset.shapes[0];
    expect(box.type).toBe('box');
    if (box.type !== 'box') return;
    expect(box.halfExtents[0]).toBe(2);
    expect(box.halfExtents[1]).toBe(2);
    // Exactly the normative 0.5 m wall thickness (core; relief is thinner).
    expect(box.halfExtents[2]).toBe(0.25);
  });

  it('KIT-02 arch wall: the 1.6 m opening stays passable', () => {
    const preset = getColliderPreset('kit.wall-brick-arch');
    expect(preset?.kind).toBe('solid');
    if (preset?.kind !== 'solid') return;
    // Walk-height points inside the opening and the arch crown must be free.
    const openingPoints: Array<[number, number, number]> = [
      [-0.7, 1.2, 0],
      [0, 1.2, 0],
      [0.7, 1.2, 0],
      [0, 2.3, 0],
    ];
    for (const p of openingPoints) {
      for (const shape of preset.shapes) {
        expect(pointInShape(...p, shape), `point ${p}`).toBe(false);
      }
    }
    // But the wall body beside the opening IS solid.
    expect(preset.shapes.some((s) => pointInShape(1.5, 1.2, 0, s))).toBe(true);
    // And the crown above the arch is solid (camera arm guard).
    expect(preset.shapes.some((s) => pointInShape(0, 3.7, 0, s))).toBe(true);
  });

  it('KIT-06 foundry column: r 0.3 cylinder, 4 m tall, base origin', () => {
    const preset = getColliderPreset('kit.column-foundry');
    expect(preset?.kind).toBe('solid');
    if (preset?.kind !== 'solid') return;
    const cyl = preset.shapes[0];
    expect(cyl.type).toBe('cylinder');
    if (cyl.type !== 'cylinder') return;
    expect(cyl.radius).toBeCloseTo(0.3);
    expect(cyl.halfHeight).toBe(2);
    expect(cyl.offset?.[1] ?? 0).toBe(2);
  });

  it('KIT-08 straight railing: 1.05 m tall solid box, jumpable', () => {
    const preset = getColliderPreset('kit.railing-straight');
    if (preset?.kind !== 'solid') throw new Error('missing preset');
    const box = preset.shapes[0];
    if (box.type !== 'box') throw new Error('expected box');
    expect(box.halfExtents[1]).toBeCloseTo(0.53);
    expect((box.offset?.[1] ?? 0) + box.halfExtents[1]).toBeCloseTo(1.06);
    expect(box.halfExtents[0]).toBeCloseTo(1.06);
  });

  it('KIT-09 curved railing: three tangent boxes cover the 90 deg arc', () => {
    const preset = getColliderPreset('kit.railing-curve');
    if (preset?.kind !== 'solid') throw new Error('missing preset');
    expect(preset.shapes).toHaveLength(3);
    // Sample points along the arc (R 1.5, chest height) must be blocked. The
    // 0/90 deg ends butt against adjacent straight railings, so sample inside.
    for (let deg = 5; deg <= 85; deg += 5) {
      const a = (deg * Math.PI) / 180;
      const p: [number, number, number] = [1.5 * Math.cos(a), 0.8, -1.5 * Math.sin(a)];
      expect(
        preset.shapes.some((s) => pointInShape(...p, s)),
        `arc sample at ${deg} deg`,
      ).toBe(true);
    }
  });

  it('background/dressing pieces have no proxy (SPEC 13 §2.1)', () => {
    for (const id of [
      'kit.dome-copper',
      'kit.mansard-roof',
      'kit.plate-floor',
      'kit.gear-small',
      'kit.gear-medium',
      'kit.gear-large',
      'kit.pipe-straight',
      'kit.pipe-elbow',
    ]) {
      expect(getColliderPreset(id as ModelAssetId)?.kind, id).toBe('none');
    }
  });

  it('camera-only proxies (vault crown) are deliberately partial ("fit")', () => {
    expect(getColliderPreset('kit.vault-tunnel')).toMatchObject({
      kind: 'solid',
      verify: 'fit',
    });
  });
});

describe('registry lookups', () => {
  it('getModelAsset resolves manifest entries by id', () => {
    const asset = getModelAsset('test.monolith');
    expect(asset.url).toBe('/models/test/monolith.glb');
    expect(asset.draco).toBe(false);
  });

  it('getModelAsset throws on unknown ids (corrupt data guard)', () => {
    expect(() => getModelAsset('nope.missing' as ModelAssetId)).toThrow(
      /asset de modelo desconocido: "nope.missing"/,
    );
  });

  it('listModelAssets returns every manifest entry', () => {
    const assets = listModelAssets();
    expect(assets.length).toBe(Object.keys(MODEL_ASSETS).length);
    expect(assets.some((a) => a.url === '/models/test/monolith.glb')).toBe(true);
  });

  it('getColliderPreset returns undefined for assets without a preset', () => {
    const defs = MODEL_ASSETS as Record<
      string,
      { collider?: { kind: string } } | undefined
    >;
    const withoutPreset = Object.keys(defs).find((id) => defs[id]?.collider === undefined);
    if (withoutPreset) {
      expect(getColliderPreset(withoutPreset as ModelAssetId)).toBeUndefined();
    }
    // `kind: 'none'` presets still resolve (they are declared, just empty).
    const noneKind = Object.keys(defs).find((id) => defs[id]?.collider?.kind === 'none');
    expect(getColliderPreset(noneKind as ModelAssetId)).toEqual({ kind: 'none' });
  });
});
