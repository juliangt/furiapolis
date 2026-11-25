import { LEVEL_08 } from '@/core/config/levels.config';
import type { Vec3 } from '@/core/config';
import type { LevelFloorSlab, LevelLandmark, LevelSignPlacement } from '../levelFramework';

/**
 * LEVEL-08 DATA — "La Arena del Corazón" (cota +350 m, SPEC 08 §1). E16 part 1
 * (issue #17): GRAYBOX ONLY (cylinders + slabs per the plan's prototyping
 * rule) around the composed boss asset — the MOLOCH core hangs over the
 * central platform and the 4 ring-walkways rotate around it (visual-only
 * rotation for now; the KinematicCarrier angular carry + hazards land in
 * parts 2–5).
 *
 * ===========================================================================
 * ARENA PLAN (polar, south entry — ring outer radii 9/16/23/30):
 *
 *   R 36     perimeter drum (graybox cylinders, entry gap at south)
 *   z 30..38 ENTRY PLATFORM (box slab) — st-n8-01 + cota plate
 *   z 6..30  radial BRIDGE slab over the ring gaps (graybox stand-in for
 *            the phase-opened radial bridges)
 *   R 6.2    CENTRAL PLATFORM cylinder under the core — st-n8-02 (F3 node)
 *   R 9..30  the 4 rotating ring-walkways (BossMoloch entity)
 *   below    ANNULAR fall catcher (kill volume box under the whole arena;
 *            SPEC 08 §6.4 — the gaps between rings read as the cloud sea)
 * ===========================================================================
 */

export { LEVEL_08 };
export const SPAWN: Vec3 = [0, 0.1, 34];
export const SPAWN_YAW = 0;

// ---------------------------------------------------------------------------
// FLOORS — entry platform + radial bridge (LevelFloors box slabs). The
// central platform is a cylinder → see `Arena08` (graybox, plan's rule).
// ---------------------------------------------------------------------------

export const LEVEL_08_FLOORS: LevelFloorSlab[] = [
  { position: [0, -0.4, 34], size: [8, 1, 8] }, // entry platform, z 30..38
  // ALWAYS-open bridge stub: entry platform → ring D's outer edge (the F1
  // walkway). The gaps ring D → central are crossed by the PHASE-opened
  // bridges (see BossPhaseBridges in entities/MolochPhase1 — they appear
  // when the 4 regulators are braked, SPEC 08 §2 apertura).
  { position: [0, -0.15, 29.5], size: [3, 0.5, 5] }, // z 27..32 (top 0.1)
];

// ---------------------------------------------------------------------------
// Graybox arena geometry (cylinders per the plan): central platform +
// perimeter drum with the south entry gap. Consumed by `Arena08`.
// ---------------------------------------------------------------------------

export const LEVEL_08_CENTRAL = {
  /** Central platform cylinder (top at 0.1, meets ring-a's inner edge). */
  radius: 6.2,
  halfHeight: 0.5,
  centerY: -0.4,
} as const;

export const LEVEL_08_PERIMETER = {
  /** Perimeter drum radius + post size; posts are graybox cylinders. */
  radius: 36,
  postRadius: 1.2,
  postHalfHeight: 7,
  /** South entry gap: posts within ±12 deg of due-south are skipped. */
  gapCenterDeg: 180,
  gapHalfDeg: 12,
  count: 32,
} as const;

// ---------------------------------------------------------------------------
// Calibration Stations (SPEC 05 §2): st-n8-01 entry · st-n8-02 central
// platform (the F3 "Estación central" node mounts here in Part 5).
// ---------------------------------------------------------------------------

export const LEVEL_08_STATIONS: Array<{ id: string; levelId: string; position: Vec3 }> = [
  { id: 'st-n8-01', levelId: LEVEL_08.id, position: [3, 0.1, 34] },
  { id: 'st-n8-02', levelId: LEVEL_08.id, position: [2.5, 0.1, 2] },
];

// ---------------------------------------------------------------------------
// Kill volumes — the annular fall catcher (SPEC 08 §6.4): one box under the
// WHOLE arena (the ring gaps are the fall path; respawn at st-n8-01).
// ---------------------------------------------------------------------------

export const LEVEL_08_KILL_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  { id: 'kv.n8.cloud-sea', position: [0, -10, 0], size: [90, 4, 90] },
];

// ---------------------------------------------------------------------------
// Diegetic signs (RF-109 catalog keys).
// ---------------------------------------------------------------------------

export const LEVEL_08_SIGNS: LevelSignPlacement[] = [
  { text: 'level-08.sign.cota', position: [-3.8, 1.8, 33], rotationY: Math.PI / 2 },
  { text: 'level-08.sign.anillos', position: [-1.9, 1.2, 29.6], rotationY: 0 },
  { text: 'level-08.sign.vigias', position: [3.8, 1.8, 33], rotationY: -Math.PI / 2 },
];

// ---------------------------------------------------------------------------
// Dev landmarks — `__tpLandmark` ordered walk IS the documented traversal.
// ---------------------------------------------------------------------------

export const LEVEL_08_LANDMARKS: readonly LevelLandmark[] = [
  { name: 'spawn', position: [0, 34], hint: 'entry platform — st-n8-01 + cota plate' },
  { name: 'bridge', position: [0, 18], hint: 'radial graybox bridge over the ring gaps (phase bridges land in parts 2–5)' },
  { name: 'rings', position: [16, 0], hint: 'ring-b walkway — rotating visuals only; carrier carry lands Part 3' },
  { name: 'core', position: [0, 2], hint: 'central platform — st-n8-02 (F3 node) under the suspended core' },
];
