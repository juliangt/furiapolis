import { afterEach, describe, expect, it } from 'vitest';
import { clearWadeVolumes, getWadeVolumes, registerWadeVolume } from './wadeRegistry';

afterEach(() => clearWadeVolumes());

describe('wadeRegistry', () => {
  it('registers volumes and lists them in insertion order', () => {
    registerWadeVolume({ id: 'a', centerX: 0, centerZ: 0, halfX: 1, halfZ: 1, floorY: 0, getSurfaceY: () => 0.2 });
    registerWadeVolume({ id: 'b', centerX: 5, centerZ: 0, halfX: 1, halfZ: 1, floorY: 0, getSurfaceY: () => 0.1 });
    expect(getWadeVolumes().map((v) => v.id)).toEqual(['a', 'b']);
  });

  it('replaces a registration with the same id', () => {
    registerWadeVolume({ id: 'a', centerX: 0, centerZ: 0, halfX: 1, halfZ: 1, floorY: 0, getSurfaceY: () => 0.2 });
    registerWadeVolume({ id: 'a', centerX: 9, centerZ: 0, halfX: 2, halfZ: 2, floorY: 1, getSurfaceY: () => 1.3 });
    const [only] = getWadeVolumes();
    expect(getWadeVolumes()).toHaveLength(1);
    expect(only.centerX).toBe(9);
    expect(only.getSurfaceY()).toBe(1.3);
  });

  it('unregister closure removes only its own volume (live getter stays fresh)', () => {
    let surface = 0.4;
    const unregister = registerWadeVolume({
      id: 'a',
      centerX: 0,
      centerZ: 0,
      halfX: 1,
      halfZ: 1,
      floorY: 0,
      getSurfaceY: () => surface,
    });
    expect(getWadeVolumes()[0].getSurfaceY()).toBe(0.4);
    surface = 0.1;
    expect(getWadeVolumes()[0].getSurfaceY()).toBe(0.1);
    unregister();
    expect(getWadeVolumes()).toHaveLength(0);
  });
});
