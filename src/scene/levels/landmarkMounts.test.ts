import { describe, expect, it } from 'vitest';
import { MODEL_ASSETS } from '@/assets-pipeline/registry';
import { CAMERA_CONFIG } from '@/core/config/camera.config';
import { LEVEL_02_KIT } from './level-02/level-02.data';
import { LEVEL_04_KIT } from './level-04/level-04.data';
import { LEVEL_05_KIT } from './level-05/level-05.data';
import { LEVEL_06_KIT } from './level-06/level-06.data';
import type { KitPiecePlacement } from './levelFramework';

/**
 * REGRESSION GUARD for issue #131 (RF-086): the six produced landmarks are
 * not only registered but MOUNTED in their SPEC-09 levels, and the interlude
 * backdrop composition stays consistent with the scripted `confiteria`
 * camera pose that frames it (RF-088).
 */

const findAsset = (
  pieces: readonly KitPiecePlacement[],
  asset: string,
): KitPiecePlacement => {
  const hit = pieces.find((piece) => piece.asset === asset);
  expect(hit, `${asset} must be mounted`).toBeDefined();
  return hit!;
};

describe('landmark level mounts (issue #131)', () => {
  it('every SPEC-09 landmark asset is registered', () => {
    for (const id of [
      'landmark.kavanagh-moloch',
      'landmark.barolo-rotwang',
      'landmark.usina',
      'landmark.palacio-aguas',
      'landmark.molino-aereo',
      'landmark.teatro-colon',
    ]) {
      expect(MODEL_ASSETS[id as keyof typeof MODEL_ASSETS]).toBeDefined();
    }
  });

  it('N2 mounts the usina shell + the molino interlude backdrop', () => {
    expect(findAsset(LEVEL_02_KIT, 'landmark.usina').position[2]).toBeLessThan(-12);
    const molino = findAsset(LEVEL_02_KIT, 'landmark.molino-aereo');
    expect(molino.position.slice(0, 3)).toEqual([0, 0, -22]);
  });

  it('N4 mounts the palacio facade (placeholder flag retired)', () => {
    const palace = findAsset(LEVEL_04_KIT, 'landmark.palacio-aguas');
    expect(palace.position[0]).toBeGreaterThan(50); // beyond the east wall
  });

  it('N5 mounts the kavanagh skyline + the molino interlude backdrop', () => {
    const kavanagh = findAsset(LEVEL_05_KIT, 'landmark.kavanagh-moloch');
    expect(Math.abs(kavanagh.position[2])).toBeGreaterThan(100);
    const molino = findAsset(LEVEL_05_KIT, 'landmark.molino-aereo');
    expect(molino.position.slice(0, 3)).toEqual([0, 0, -22]);
  });

  it('N6 mounts the teatro shell + the kavanagh background', () => {
    const teatro = findAsset(LEVEL_06_KIT, 'landmark.teatro-colon');
    expect(teatro.position[2]).toBeLessThan(-14);
    findAsset(LEVEL_06_KIT, 'landmark.kavanagh-moloch');
  });

  it('the confiteria drift pose frames the shared molino composition point', () => {
    const pose = CAMERA_CONFIG.modes.confiteria;
    // Camera target sits ON the molino placement (x/z); the pose looks at
    // the 30 m tower from the south-east.
    expect(pose.target[0]).toBe(0);
    expect(pose.target[2]).toBe(-22);
    expect(pose.target[1]).toBeGreaterThan(0);
  });
});
