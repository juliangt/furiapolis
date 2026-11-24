/**
 * Timing-jump lane math (RF-139 §10 fairness family, SPEC 09 §N3 PUZ-03-C).
 *
 * Pure geometry + fairness numbers for a lane of hopping platforms along the
 * Z axis (north = −z, the level-03 diques convention). Scene data declares
 * platform extremes; these helpers derive the per-hop gap span and the time
 * window a hop stays legal (gap ≤ the §10 crossable limit), so level tests
 * can PROVE the spec's fairness constraints (windows ≥ 0.25 s, gaps ≤ 3.5 m)
 * instead of eyeballing them.
 */

/** §10 limits mirrored from `LEVEL_DESIGN_LIMITS` semantics (kept literal —
    core/systems must not import level validation). */
export const TIMING_JUMP_LIMITS = {
  /** Maximum crossable gap (§10): a wider gap is deliberately unjumpable. */
  maxCrossableGapM: 3.5,
  /** Minimum fair window (SPEC 09 §N3): the hop must stay legal ≥ 0.25 s. */
  minWindowS: 0.25,
} as const;

/** North/south z edges of a platform of the given depth centered at z. */
export function hopPlatformEdges(
  centerZ: number,
  depthM: number,
): { southZ: number; northZ: number } {
  return { southZ: centerZ + depthM / 2, northZ: centerZ - depthM / 2 };
}

/**
 * Gap in meters between platform A (south) and platform B (north) along z:
 * distance from A's north edge to B's south edge. Positive = a real gap
 * (jumpable when ≤ `TIMING_JUMP_LIMITS.maxCrossableGapM`).
 */
export function hopGapM(fromNorthEdgeZ: number, toSouthEdgeZ: number): number {
  return fromNorthEdgeZ - toSouthEdgeZ;
}

/**
 * Conservative time window (s) a hop stays legal while the landing platform
 * recedes from `minGapM` (its closest pass) toward `maxGapM`: the gap opens
 * at the platforms' relative speed, plus the landing platform's dwell at the
 * near extreme (the whole dwell keeps the hop legal). Scene tests call this
 * with the worst relative speed and the scale-max speed to prove the window
 * holds ≥ 0.25 s for every Balanza decision.
 */
export function hopWindowS(
  minGapM: number,
  maxGapM: number,
  relativeSpeedMps: number,
  dwellS: number,
): number {
  return (maxGapM - minGapM) / relativeSpeedMps + dwellS;
}
