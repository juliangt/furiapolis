import { beforeEach, describe, expect, it } from 'vitest';
import {
  collectActiveDamageSources,
  getDamageVolumes,
  registerDamageVolume,
  setDamageVolumeInside,
  unregisterDamageVolume,
} from './damageVolumeRuntime';

describe('damageVolumeRuntime', () => {
  beforeEach(() => {
    for (const { id } of getDamageVolumes()) unregisterDamageVolume(id);
  });

  it('returns no sources when the registry is empty', () => {
    expect(collectActiveDamageSources()).toEqual([]);
  });

  it('returns only sources whose volume reports inside', () => {
    registerDamageVolume('steam.1', 'steam-jet');
    registerDamageVolume('desync.1', 'desync-zone');
    setDamageVolumeInside('steam.1', true);
    expect(collectActiveDamageSources()).toEqual(['steam-jet']);
  });

  it('deduplicates shared source ids so rates are not summed twice', () => {
    registerDamageVolume('steam.1', 'steam-jet');
    registerDamageVolume('steam.2', 'steam-jet');
    setDamageVolumeInside('steam.1', true);
    setDamageVolumeInside('steam.2', true);
    expect(collectActiveDamageSources()).toEqual(['steam-jet']);
  });

  it('keeps a stable order (registry insertion order)', () => {
    registerDamageVolume('a', 'desync-zone');
    registerDamageVolume('b', 'steam-jet');
    registerDamageVolume('c', 'electric-discharge');
    for (const id of ['a', 'b', 'c']) setDamageVolumeInside(id, true);
    expect(collectActiveDamageSources()).toEqual([
      'desync-zone',
      'steam-jet',
      'electric-discharge',
    ]);
  });

  it('drops unregistered volumes (stale entries can never tick)', () => {
    registerDamageVolume('steam.1', 'steam-jet');
    setDamageVolumeInside('steam.1', true);
    unregisterDamageVolume('steam.1');
    expect(collectActiveDamageSources()).toEqual([]);
  });

  it('ignores containment writes for unknown ids', () => {
    expect(() => setDamageVolumeInside('ghost', true)).not.toThrow();
    expect(collectActiveDamageSources()).toEqual([]);
  });
});
