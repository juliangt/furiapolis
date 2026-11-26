import { describe, expect, it } from 'vitest';
import { MODEL_ASSETS, getColliderPreset } from '@/assets-pipeline/registry';
import { LEVEL_01_FLOORS, LEVEL_01_KIT } from './level-01.data';

/**
 * Issue #120 — inactive decorative Rail Hound (SPEC 07 §2/§5: N1 mounts
 * "0 (1 decorativo)" hounds, one INACTIVE as didactic dressing).
 *
 * The placement is data-only (a `LEVEL_01_KIT` entry rendered by `LevelKit`,
 * no FSM/detection entity), so the testable contract is the data itself:
 * registry rule 3, collider preset, and the walk-route clearance margins.
 */

/** The single decorative placement (issue #120). */
function findDecorativeHound() {
  const matches = LEVEL_01_KIT.filter((piece) => piece.asset === 'enemy.railhound');
  expect(matches, 'exactly one decorative Rail Hound in N1').toHaveLength(1);
  return matches[0];
}

/** Andén slab (issue #120 placement region): x −37..−15, z ±7, top y 0.1. */
const ANDEN_SLAB = LEVEL_01_FLOORS[0];
const HOUND_HALF_LENGTH_M = 0.8; // ENM-02: 1.6 m long, base origin.
const WAGON_STRIP_HALF_Z = 1.5; // PUZ-01-A track strip stays clear (z ±1.5).

describe('N1 decorative Rail Hound (issue #120)', () => {
  it('is declared in the level data with a registered asset id (rule 3)', () => {
    const hound = findDecorativeHound();
    expect(MODEL_ASSETS['enemy.railhound']).toBeDefined();
    expect(Number.isFinite(hound.position[0])).toBe(true);
    expect(Number.isFinite(hound.position[1])).toBe(true);
    expect(Number.isFinite(hound.position[2])).toBe(true);
    expect(Number.isFinite(hound.rotationY)).toBe(true);
  });

  it('resolves to the registry "none" collider preset (never blocks the route)', () => {
    const hound = findDecorativeHound();
    expect(hound.collider).toBeUndefined(); // no placement override
    expect(getColliderPreset('enemy.railhound')?.kind).toBe('none');
  });

  it('sits on the andén platform slab dressing (not floating, not in the pit)', () => {
    const hound = findDecorativeHound();
    const [x, y, z] = hound.position;
    const halfX = ANDEN_SLAB.size[0] / 2;
    const halfZ = ANDEN_SLAB.size[2] / 2;
    expect(x).toBeGreaterThanOrEqual(ANDEN_SLAB.position[0] - halfX);
    expect(x).toBeLessThanOrEqual(ANDEN_SLAB.position[0] + halfX);
    expect(Math.abs(z)).toBeLessThanOrEqual(halfZ);
    expect(y).toBeCloseTo(0.1); // kit plate top / slab top
  });

  it('stays clear of the wagon track strip and the locomotive siding', () => {
    const hound = findDecorativeHound();
    const [x, , z] = hound.position;
    // Wagon strip (z ±1.5) plus the hound's own half length along its
    // facing axis (rotY π/2 → body runs along X, footprint z ≤ 0.8 m).
    expect(Math.abs(z)).toBeGreaterThan(WAGON_STRIP_HALF_Z + HOUND_HALF_LENGTH_M / 2);
    // Locomotive parked at x −26 (solid proxy ~4 m long): keep ≥ 2 m gap.
    expect(Math.abs(x - -26)).toBeGreaterThanOrEqual(2 + HOUND_HALF_LENGTH_M);
  });
});
