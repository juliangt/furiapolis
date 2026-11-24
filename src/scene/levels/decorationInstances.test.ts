import { describe, expect, it } from 'vitest';
import { buildDecorInstanceGroups, countDecorInstances, type DecorRun } from './decorationInstances';

describe('buildDecorInstanceGroups (RF-123 instancing expansion)', () => {
  it('groups runs by preset, one group per used preset', () => {
    const runs: DecorRun[] = [
      { preset: 'rivet', origin: [0, 1, 0], count: 5, spacing: 1 },
      { preset: 'beam', origin: [10, 4, -2.25], count: 4, spacing: 4 },
      { preset: 'rivet', origin: [20, 1, 0], count: 3, spacing: 1 },
    ];
    const groups = buildDecorInstanceGroups(runs);
    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.preset).sort()).toEqual(['beam', 'rivet']);
    expect(countDecorInstances(groups)).toBe(12);
  });

  it('places instances along the run line at the given spacing/direction', () => {
    const [group] = buildDecorInstanceGroups([
      { preset: 'lamp-post', origin: [-34, 0, -6.5], direction: [1, 0, 0], count: 3, spacing: 8 },
    ]);
    // Column-major matrix: elements 12..14 = translation.
    expect(group.matrices).toHaveLength(3);
    expect(group.matrices[0][12]).toBeCloseTo(-34);
    expect(group.matrices[1][12]).toBeCloseTo(-26);
    expect(group.matrices[2][12]).toBeCloseTo(-18);
    expect(group.matrices[0][13]).toBeCloseTo(0);
    expect(group.matrices[0][14]).toBeCloseTo(-6.5);
  });

  it('is deterministic: same runs → identical matrices', () => {
    const runs: DecorRun[] = [
      { preset: 'rivet', origin: [4, 2.2, -2.25], count: 30, spacing: 1, pitch: Math.PI / 2, zigzagY: 0.4 },
      { preset: 'light-shaft', origin: [7.5, 8, 0], count: 2, spacing: 22 },
    ];
    const a = buildDecorInstanceGroups(runs);
    const b = buildDecorInstanceGroups(runs);
    expect(a).toEqual(b);
  });

  it('applies zigzag as alternating vertical offsets without moving X', () => {
    const [group] = buildDecorInstanceGroups([
      { preset: 'rivet', origin: [0, 2, 0], count: 4, spacing: 1, zigzagY: 0.3 },
    ]);
    expect(group.matrices[0][13]).toBeCloseTo(2.3);
    expect(group.matrices[1][13]).toBeCloseTo(1.7);
    expect(group.matrices[2][13]).toBeCloseTo(2.3);
  });

  it('defaults to a single unrotated instance when count/direction omitted', () => {
    const [group] = buildDecorInstanceGroups([{ preset: 'lamp-post', origin: [2, 0, 5] }]);
    expect(group.matrices).toHaveLength(1);
    expect(group.matrices[0][12]).toBeCloseTo(2);
  });
});
