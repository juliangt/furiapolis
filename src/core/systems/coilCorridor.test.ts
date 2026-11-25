import { describe, expect, it } from 'vitest';
import {
  segmentsWithSwarmPressure,
  validateCoilCorridor,
  type CoilCorridorSegment,
} from './coilCorridor';

const seg = (over: Partial<CoilCorridorSegment>): CoilCorridorSegment => ({
  id: 'seg',
  emitters: [{ id: 'em.1', position: [0, 0] }],
  rods: [{ id: 'rod.1', position: [1, 0], catchRadiusM: 2 }],
  checkpointId: 'st-n7-01',
  ...over,
});

describe('validateCoilCorridor (PUZ-07-C)', () => {
  it('accepts a well-formed route', () => {
    const result = validateCoilCorridor([
      seg({}),
      seg({ id: 'seg.calm', emitters: [], rods: [] }),
    ]);
    expect(result).toEqual({ ok: true, errors: [] });
  });

  it('rejects duplicate segment ids', () => {
    const result = validateCoilCorridor([seg({}), seg({})]);
    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain("duplicate segment id 'seg'");
  });

  it('requires a rod corridor on emitter segments', () => {
    const result = validateCoilCorridor([seg({ rods: [] })]);
    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain("no rod corridor");
  });

  it('requires each emitter covered by some rod within catch + corridor width', () => {
    const result = validateCoilCorridor([
      seg({
        emitters: [{ id: 'em.far', position: [10, 0] }],
        rods: [{ id: 'rod.1', position: [0, 0], catchRadiusM: 2 }],
      }),
    ]);
    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain("'em.far' is outside every rod corridor");
  });

  it('counts the corridor width margin as coverage', () => {
    // distance 3.5 = catch 2 + default corridor 2 → covered (3.5 ≤ 4).
    const result = validateCoilCorridor([
      seg({
        emitters: [{ id: 'em.mid', position: [3.5, 0] }],
        rods: [{ id: 'rod.1', position: [0, 0], catchRadiusM: 2 }],
      }),
    ]);
    expect(result.ok).toBe(true);
  });

  it('honors a custom corridor width', () => {
    const result = validateCoilCorridor(
      [
        seg({
          emitters: [{ id: 'em.mid', position: [5, 0] }],
          rods: [{ id: 'rod.1', position: [0, 0], catchRadiusM: 2 }],
        }),
      ],
      { corridorWidthM: 3 },
    );
    expect(result.ok).toBe(true);
  });

  it('requires a checkpoint before pressure segments (fall fairness)', () => {
    const result = validateCoilCorridor([seg({ checkpointId: undefined })]);
    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain("no checkpoint before the pressure");
  });

  it('calm segments need no rod and no checkpoint', () => {
    const result = validateCoilCorridor([
      seg({ id: 'seg.calm', emitters: [], rods: [], checkpointId: undefined }),
    ]);
    expect(result.ok).toBe(true);
  });

  it('lists the pressure segments', () => {
    const route = [
      seg({ id: 'a' }),
      seg({ id: 'calm', emitters: [], rods: [] }),
      seg({ id: 'b' }),
    ];
    expect(segmentsWithSwarmPressure(route).map((s) => s.id)).toEqual(['a', 'b']);
  });
});
