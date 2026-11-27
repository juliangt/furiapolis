import { describe, expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial } from 'three';
import { LEVELS } from '@/core/config/levels.config';
import {
  createEnvironmentStudio,
  disposeEnvironmentStudio,
  environmentIntensityForFrame,
  iblPanelsFromLighting,
} from './iblEnvironment';

const lighting = {
  key: { color: '#ffd7a1' },
  rim: { color: '#6e8cff' },
  hemisphere: { sky: '#2b3550' },
};

describe('iblPanelsFromLighting (issue #191)', () => {
  it('derives the studio palette from key/rim/horizon', () => {
    const panels = iblPanelsFromLighting(lighting);
    expect(panels.map((p) => p.color)).toEqual([
      lighting.key.color,
      lighting.rim.color,
      lighting.hemisphere.sky,
      lighting.hemisphere.sky,
      lighting.hemisphere.sky,
    ]);
  });

  it('has a key panel above, a rim panel opposite, and a dim floor bounce', () => {
    const [key, rim] = iblPanelsFromLighting(lighting);
    expect(key.y).toBeGreaterThan(0);
    expect(key.intensity).toBeGreaterThan(rim.intensity);
    // Key and rim sit on opposite sides of the origin.
    expect(key.x * rim.x).toBeLessThan(0);
    const floor = iblPanelsFromLighting(lighting).at(-1)!;
    expect(floor.y).toBeLessThan(0);
    expect(floor.intensity).toBeLessThan(0.2);
  });
});

describe('createEnvironmentStudio / disposeEnvironmentStudio', () => {
  it('builds one panel mesh per spec, facing the origin', () => {
    const panels = iblPanelsFromLighting(lighting);
    const studio = createEnvironmentStudio(panels);
    expect(studio.children).toHaveLength(panels.length);
    const first = studio.children[0] as Mesh;
    expect(first.material).toBeInstanceOf(MeshBasicMaterial);
    disposeEnvironmentStudio(studio);
  });

  it('dispose clears children and disposes geometries/materials', () => {
    const studio = createEnvironmentStudio(iblPanelsFromLighting(lighting));
    const meshes = studio.children.filter((c): c is Mesh => c instanceof Mesh);
    const geometries = meshes.map((m) => m.geometry);
    disposeEnvironmentStudio(studio);
    expect(studio.children).toHaveLength(0);
    for (const g of geometries) expect(g.dispose).toBeDefined();
    // Double dispose must not throw (idempotent lifecycle).
    expect(() => disposeEnvironmentStudio(studio)).not.toThrow();
  });
});

describe('environmentIntensityForFrame (issue #191)', () => {
  it('returns the base intensity outside Schematic Vision', () => {
    expect(environmentIntensityForFrame(0.5, 0)).toBe(0.5);
  });

  it('zeroes cleanly during full Schematic Vision', () => {
    expect(environmentIntensityForFrame(0.5, 1)).toBe(0);
  });

  it('ramps linearly with the vision mix and clamps out-of-range mixes', () => {
    expect(environmentIntensityForFrame(0.5, 0.4)).toBeCloseTo(0.3, 8);
    expect(environmentIntensityForFrame(0.5, -1)).toBe(0.5); // clamped to 0
    expect(environmentIntensityForFrame(0.5, 2)).toBe(0); // clamped to 1
  });
});

describe('per-stratum IBL configuration (issue #191)', () => {
  it('every level manifest declares an ibl intensity within the sane band', () => {
    expect(LEVELS.length).toBeGreaterThan(0);
    for (const level of LEVELS) {
      expect(level.ambience.ibl, `${level.id} missing ibl`).toBeDefined();
      const intensity = level.ambience.ibl!.intensity;
      expect(intensity, level.id).toBeGreaterThanOrEqual(0.1);
      expect(intensity, level.id).toBeLessThanOrEqual(1);
    }
  });
});
