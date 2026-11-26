import { describe, expect, it } from 'vitest';
import { LEVEL_DESIGN_LIMITS } from '@/core/levels/levelDataValidator';
import { LEVEL_01_FLOORS, LEVEL_01_PIT_PLATFORMS } from './level-01.data';

/**
 * PUZ-01-B carrier geometry (issue #102 regression tests).
 *
 * The pit spans x ∈ [4, 11]: the Sala de vías floor slabs end at x = 4
 * (west) and resume at x = 11 (east). Each carrier (2 m long) must dock
 * FLUSH at its pit edge when parked at `restX`, and when both carriers are
 * synchronized at their inner extremes the transfer gap between them must be
 * crossable per SPEC 06 jump reach (`LEVEL_DESIGN_LIMITS.maxCrossableGapM`,
 * which already encodes the SPEC 06 numbers: flat-jump air time
 * 2·√(2·1.2 m / 20 m/s²) ≈ 1.39 s at 6.0 m/s run ≈ 8.3 m, bounded to 3.5 m
 * with a timing margin; even at walk speed 3.2 m/s the reach is ≈ 4.4 m).
 */

const { size, platforms } = LEVEL_01_PIT_PLATFORMS;
const halfLength = size[0] / 2;
const [west, east] = platforms;

/** X extents of the Sala de vías floor slabs flanking the pit. */
const westFloorSlab = LEVEL_01_FLOORS[2]; // center 2, size 4 → x ∈ [0, 4]
const eastFloorSlab = LEVEL_01_FLOORS[3]; // center 17.5, size 13 → x ∈ [11, 24]
const pitWestEdge = westFloorSlab.position[0] + westFloorSlab.size[0] / 2; // 4
const pitEastEdge = eastFloorSlab.position[0] - eastFloorSlab.size[0] / 2; // 11

describe('LEVEL_01_PIT_PLATFORMS geometry (issue #102)', () => {
  it('docks the west carrier flush at the west pit edge (no floor overlap)', () => {
    expect(west.restX + halfLength).toBeCloseTo(pitWestEdge, 6);
    // No overlap into the floor slab: carrier min face stays behind the edge.
    expect(west.restX - halfLength).toBeLessThan(pitWestEdge);
    expect(pitWestEdge).toBe(4);
  });

  it('docks the east carrier flush at the east pit edge (no floor overlap)', () => {
    expect(east.restX - halfLength).toBeCloseTo(pitEastEdge, 6);
    expect(east.restX + halfLength).toBeGreaterThan(pitEastEdge);
    expect(pitEastEdge).toBe(11);
  });

  it('keeps each shuttle range within the pit bounds on the docked side', () => {
    // The docked-side extreme never crosses its own pit edge.
    expect(west.minX - halfLength).toBeLessThanOrEqual(pitWestEdge);
    expect(east.maxX + halfLength).toBeGreaterThanOrEqual(pitEastEdge);
    // The inner extremes reach into the pit but never past the opposite edge.
    expect(west.maxX + halfLength).toBeLessThan(pitEastEdge);
    expect(east.minX - halfLength).toBeGreaterThan(pitWestEdge);
  });

  it('aligned extremes leave a transfer gap within SPEC 06 jump reach', () => {
    const alignedGap =
      east.minX - halfLength - (west.maxX + halfLength);
    expect(alignedGap).toBeGreaterThan(0); // carriers never overlap
    expect(alignedGap).toBeLessThanOrEqual(LEVEL_DESIGN_LIMITS.maxCrossableGapM);
  });

  it('keeps carriers from ever overlapping each other across both ranges', () => {
    // Worst case for overlap: west at maxX AND east at minX.
    expect(west.maxX + halfLength).toBeLessThan(east.minX - halfLength);
  });

  it('leaves the unsynchronized gap deliberately unjumpable', () => {
    const unsyncedGap =
      east.restX - halfLength - (west.restX + halfLength);
    expect(unsyncedGap).toBeGreaterThanOrEqual(LEVEL_DESIGN_LIMITS.minUnjumpableGapM);
  });
});
