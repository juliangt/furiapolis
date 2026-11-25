/**
 * PUZ-07-C corridor validation (SPEC 09 §N7, issue #16 part 4).
 *
 * Pure data rules for the coil-stretch traversal: a corridor segment that
 * carries active coil emitters (swarm spawners) must ship a MANAGEABLE
 * threat — an armed lightning-rod safe corridor and a checkpoint before the
 * pressure starts. The scene composes the traversal; this module is the
 * dev-guard that keeps the route data honest (same spirit as
 * `levelDataValidator` / `findInvalidStoryBeats`: data-definition-time
 * checks, unit-tested, zero three.js / bus imports).
 */

/** XZ position (world space, ground plane). */
export type CoilXZ = [number, number];

/** A coil emitter inside a corridor segment (swarm spawner / attractor). */
export interface CoilRouteEmitter {
  id: string;
  position: CoilXZ;
}

/** A lightning rod (`prop.n8.lightning-rod`) arming a safe corridor. */
export interface CoilRouteRod {
  id: string;
  position: CoilXZ;
  /** Swarm dissipation catch radius (m) — LightningRod runtime uses 2. */
  catchRadiusM: number;
}

/** One stretch of the coil-run route (PUZ-07-C). */
export interface CoilCorridorSegment {
  id: string;
  emitters: CoilRouteEmitter[];
  rods: CoilRouteRod[];
  /** Checkpoint pad id capturing BEFORE this segment's pressure (falls). */
  checkpointId?: string;
}

/** Validation tunables (defaults documented at the call sites). */
export interface CoilCorridorRules {
  /**
   * Extra meters (beyond the rod's catch radius) within which a rod still
   * counts as covering an emitter: the player routes AROUND the rod ring,
   * so the safe corridor is wider than the dissipation ring itself.
   */
  corridorWidthM?: number;
}

export interface CoilCorridorValidation {
  ok: boolean;
  /** Human-readable data defects (dev guard output, English). */
  errors: string[];
}

function distXZ(a: CoilXZ, b: CoilXZ): number {
  const dx = a[0] - b[0];
  const dz = a[1] - b[1];
  return Math.hypot(dx, dz);
}

/**
 * Validates a coil-run route:
 * - segment ids are unique;
 * - every segment WITH emitters has at least one rod (a safe corridor);
 * - every emitter is covered by some rod of its segment within
 *   `catchRadiusM + corridorWidthM`;
 * - every emitter segment declares a checkpoint (fall fairness — SPEC 09
 *   §N7 route/rod/slot discipline keeps replay cost seconds-cheap).
 */
export function validateCoilCorridor(
  segments: readonly CoilCorridorSegment[],
  rules: CoilCorridorRules = {},
): CoilCorridorValidation {
  const corridorWidthM = rules.corridorWidthM ?? 2;
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const seg of segments) {
    if (seen.has(seg.id)) {
      errors.push(`duplicate segment id '${seg.id}'`);
      continue;
    }
    seen.add(seg.id);
    if (seg.emitters.length === 0) continue;
    if (seg.rods.length === 0) {
      errors.push(`segment '${seg.id}' has emitters but no rod corridor`);
    }
    for (const em of seg.emitters) {
      const covered = seg.rods.some(
        (rod) => distXZ(em.position, rod.position) <= rod.catchRadiusM + corridorWidthM,
      );
      if (!covered) {
        errors.push(
          `segment '${seg.id}': emitter '${em.id}' is outside every rod corridor (catchRadius + ${corridorWidthM} m)`,
        );
      }
    }
    if (!seg.checkpointId) {
      errors.push(`segment '${seg.id}' has emitters but no checkpoint before the pressure`);
    }
  }
  return { ok: errors.length === 0, errors };
}

/** Segments where the swarm pressure is live (≥1 emitter) — composition aid. */
export function segmentsWithSwarmPressure(
  segments: readonly CoilCorridorSegment[],
): CoilCorridorSegment[] {
  return segments.filter((seg) => seg.emitters.length > 0);
}
