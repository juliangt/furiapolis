import { describe, expect, it } from 'vitest';
import { SPAWN_CONFIG } from '@/core/config';
import {
  COURSE_LEDGE_X,
  COURSE_SUMMIT_Y,
  LEVEL_07_CHECKPOINTS,
  LEVEL_07_FLOORS,
  LEVEL_07_GRAVITY_ZONES,
  LEVEL_07_WALKWAY,
} from './level-07.data';

/**
 * PUZ-07-B true-inversion route guarantees (issue #132 — SPEC 09 §N7
 * "un tramo de gravedad invertida para caminar bajo una pasarela"). The
 * zone, the walkway collider and the checkpoints must line up so the
 * ceiling walk is traversable and a step off the underside always drops
 * the player back DOWN (never into a floating sky-trap).
 */

/** Capsule half-height (center → ceiling contact point). */
const CAPSULE_HALF = SPAWN_CONFIG.capsuleHeight / 2;

const zone = LEVEL_07_GRAVITY_ZONES.find((z) => z.id === 'gz.n7.puz07b');
const walkwaySlab = LEVEL_07_FLOORS.find((slab) => {
  const [x, y] = slab.position;
  return (
    Math.abs(x - (LEVEL_07_WALKWAY.x0 + LEVEL_07_WALKWAY.x1) / 2) < 1e-6 &&
    Math.abs(y - (LEVEL_07_WALKWAY.bottomY + LEVEL_07_WALKWAY.thickness / 2)) < 1e-6
  );
});

describe('PUZ-07-B inverted walkway (issue #132)', () => {
  it('declares the zone truly inverted at top priority over the course', () => {
    expect(zone).toBeDefined();
    expect(zone!.inverted).toBe(true);
    expect(zone!.priority).toBeGreaterThan(5); // outranks the 0.3× columns
  });

  it('mounts an invisible collider matching the walkway slab', () => {
    expect(walkwaySlab).toBeDefined();
    expect(walkwaySlab!.visible).toBe(false); // GravityCourse07 owns the art
    expect(walkwaySlab!.size[0]).toBeCloseTo(LEVEL_07_WALKWAY.x1 - LEVEL_07_WALKWAY.x0, 6);
    expect(walkwaySlab!.size[1]).toBeCloseTo(LEVEL_07_WALKWAY.thickness, 6);
  });

  it('keeps the zone inside the slab span so exits always fall DOWN', () => {
    const [zx, , zz] = zone!.position;
    const [zsx, , zsz] = zone!.size;
    const x0 = zx - zsx / 2;
    const x1 = zx + zsx / 2;
    // Covers the approach to the first pad (slab start included).
    expect(x0).toBeLessThanOrEqual(LEVEL_07_WALKWAY.x0);
    // Never extends past the slab's east end: inverted space without a
    // ceiling above would float the player into the sky.
    expect(x1).toBeLessThanOrEqual(LEVEL_07_WALKWAY.x1 + 1e-6);
    // Z depth equals the slab, so sideways steps off the underside exit.
    expect(zsz).toBeCloseTo(4.8, 6);
    // The zone reaches down to the pads so entering pulls the player up.
    const [, zy] = zone!.position;
    const [, zsy] = zone!.size;
    expect(zy - zsy / 2).toBeLessThanOrEqual(COURSE_SUMMIT_Y);
  });

  it('ends over the landing ledge so the zone exit drops onto it', () => {
    // Ledge slab: center COURSE_LEDGE_X, width SLAB_FOOT + 1 = 3.4.
    const ledgeHalf = (3.4) / 2;
    expect(LEVEL_07_WALKWAY.x1).toBeGreaterThanOrEqual(COURSE_LEDGE_X - ledgeHalf - 1e-6);
    expect(LEVEL_07_WALKWAY.x1).toBeLessThanOrEqual(COURSE_LEDGE_X + ledgeHalf + 1e-6);
  });

  it('underside head clearance keeps the pad route jumpable (3.8 m)', () => {
    // Jump apex: pads top + 1.2 m apex + capsule top must clear the slab.
    const apexHeadY = COURSE_SUMMIT_Y + 1.2 + SPAWN_CONFIG.capsuleHeight;
    expect(LEVEL_07_WALKWAY.bottomY).toBeGreaterThanOrEqual(apexHeadY - 0.2);
    // And the rise to the underside stays short (legible pull-up).
    expect(LEVEL_07_WALKWAY.bottomY - COURSE_SUMMIT_Y).toBeLessThanOrEqual(4);
  });

  it('places the mid checkpoint on the underside route', () => {
    const mid = LEVEL_07_CHECKPOINTS.find((cp) => cp.triggerId === 'tv.n7.b-mid');
    expect(mid).toBeDefined();
    // Trigger spans [y + 0.6 − 0.6, y + 0.6 + 0.6]; the capsule center rides
    // at underside − CAPSULE_HALF while ceiling-walking.
    const capsuleCenterY = LEVEL_07_WALKWAY.bottomY - CAPSULE_HALF;
    const low = mid!.position[1];
    const high = mid!.position[1] + 1.2;
    expect(capsuleCenterY).toBeGreaterThanOrEqual(low);
    expect(capsuleCenterY).toBeLessThanOrEqual(high);
  });
});
