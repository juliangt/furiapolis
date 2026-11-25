import type { Vec3 } from '@/core/config';
import { moduleTopPad, stackModules } from './baroloStairs';

/**
 * Barolo-Rotwang ascent LAYOUT DATA (E15 part 5, issue #16) — `?scene=barolo`.
 *
 * The vertigo spine of Level 7 as reusable building blocks (the Part 6
 * `level-07` module assembles these directly, the way TeatroRoom fed
 * level-06): helical stair stacks (`prop.n7.spiral-stairs`, stacked
 * 8 m/270° per level) + chained crystal walkways (`prop.n7.glass-walkway`)
 * + cota signage + floor fog + ONE kill volume under everything.
 *
 * FALL-COST CONTRACT (SPEC 09 §N7: any fall → kill volume → nearest
 * checkpoint ≤ 60 s replay): checkpoints split the ascent at every stair
 * module top and mid-walkway, so the worst respawn→position leg is one
 * module (~14 m of helical path) or one walkway bay (~8 m). The ordered
 * checkpoint list is validated by `validateAscent` (monotonic + inside the
 * kill volume reach) at mount.
 *
 * Stations: `st-n7-01` (base, SPEC 09 §N7) and `st-n7-02` (lab platform).
 */

// ---------------------------------------------------------------------------
// Identity
// ---------------------------------------------------------------------------

export const BAROLO_LEVEL_ID = 'sandbox-barolo';

/** Spawn: base platform, facing the first stair module (+X). */
export const BAROLO_SPAWN: Vec3 = [0, 1.1, -2];
export const BAROLO_SPAWN_YAW = -Math.PI / 2;

// ---------------------------------------------------------------------------
// Vertigo atmosphere (fog below — the depth must read from any walkway)
// ---------------------------------------------------------------------------

export const BAROLO_FOG = {
  color: '#0e1526',
  /** FogExp2 density: dense enough that the void below fades out. */
  density: 0.02,
} as const;

/** Layered horizontal fog sheets under the course (cheap height fog). */
export const BAROLO_FLOOR_FOG: ReadonlyArray<{ y: number; size: [number, number]; opacity: number }> = [
  { y: -3.5, size: [130, 50], opacity: 0.12 },
  { y: -9, size: [130, 50], opacity: 0.18 },
  { y: -16, size: [130, 50], opacity: 0.26 },
];

// ---------------------------------------------------------------------------
// Kill volume (RF-004): ONE volume under the whole ascent
// ---------------------------------------------------------------------------

export const BAROLO_KILL_VOLUME = {
  id: 'volume.barolo.void',
  position: [27, -1.5, 0] as [number, number, number],
  size: [80, 2, 24] as [number, number, number],
};

// ---------------------------------------------------------------------------
// Platforms (fixed graybox slabs; [position, size])
// ---------------------------------------------------------------------------

export interface BaroloSlab {
  position: Vec3;
  size: [number, number, number];
  /** Visual tint (graybox); undefined = default steel. */
  color?: string;
}

export const BAROLO_PLATFORMS: readonly BaroloSlab[] = [
  // st-n7-01 base platform (reaches under the first stair tread).
  { position: [0.75, -0.75, 0], size: [9.5, 1.5, 8], color: '#1c2135' },
  // Landing A — exit of stair stack 1 (top +15.9).
  { position: [11.5, 15.4, 0], size: [3, 1, 3], color: '#1c2135' },
  // Landing B — walkway A exit + stair stack 2 base (top +15.9). Wide: the
  // stack-2 helix orbits directly above it, so falls from stack 2 land HERE
  // (soft recovery) or in the kill volume (respawn at landing-b/s3).
  { position: [51.5, 15.4, 0], size: [8, 1, 6], color: '#1c2135' },
  // Landing B2 — exit of stair stack 2 (top +31.8): landingPlacement of the
  // last stack-2 module (core 52, exit angle 0, radius 4.5) = (56.5, 0).
  { position: [56.5, 31.3, 0], size: [3, 1, 3], color: '#1c2135' },
  // Lab platform — st-n7-02 + pulse emitter (top +31.8).
  { position: [28, 31.3, 0], size: [12, 1, 10], color: '#1c2135' },
];

// ---------------------------------------------------------------------------
// Helical stair stacks (asset instances + tread slab colliders)
// ---------------------------------------------------------------------------

/** Stack 1: 2 modules 0 → +15.8 (treads), landing A at +15.9. */
export const BAROLO_STACK1 = stackModules({ core: [7, 0], baseY: 0, yaw0: Math.PI }, 2);
/** Stack 2: 2 modules +15.9 → +31.7 (treads), landing B2 at +31.8. */
export const BAROLO_STACK2 = stackModules({ core: [52, 0], baseY: 15.9, yaw0: Math.PI }, 2);

// ---------------------------------------------------------------------------
// Crystal walkways (asset modules, deck top = y + 0.25; hop gaps in 0.3× zones)
// ---------------------------------------------------------------------------

export interface WalkwayPlacement {
  /** Asset instance position (deck origin: center of the base). */
  position: Vec3;
  /** Yaw (rad) — walkways chain along their local X. */
  rotY: number;
}

const WALKWAY_DECK_TOP_A = 15.9;
const WALKWAY_DECK_TOP_B = 31.8;

export const BAROLO_WALKWAYS: readonly WalkwayPlacement[] = [
  // Run A (landing A → landing B): two bays, 3 m HOP GAP, two bays.
  { position: [16.5, WALKWAY_DECK_TOP_A - 0.25, 0], rotY: 0 },
  { position: [24.5, WALKWAY_DECK_TOP_A - 0.25, 0], rotY: 0 },
  { position: [35.5, WALKWAY_DECK_TOP_A - 0.25, 0], rotY: 0 },
  { position: [43.5, WALKWAY_DECK_TOP_A - 0.25, 0], rotY: 0 },
  // Run B (landing B2 → lab): two bays, 3 m HOP GAP, one bay into the lab.
  { position: [57, WALKWAY_DECK_TOP_B - 0.25, 0], rotY: 0 },
  { position: [49, WALKWAY_DECK_TOP_B - 0.25, 0], rotY: 0 },
  { position: [38, WALKWAY_DECK_TOP_B - 0.25, 0], rotY: 0 },
];

/** Walkable slab colliders: one per walkway module (top = deck top). */
export const BAROLO_WALKWAY_SLABS: readonly BaroloSlab[] = BAROLO_WALKWAYS.map((w) => ({
  position: [w.position[0], w.position[1] + 0.13, w.position[2]] as Vec3,
  size: [8, 0.26, 2.4] as [number, number, number],
}));

// ---------------------------------------------------------------------------
// Gravity zones (0.3× over the hop gaps — PUZ-07-A physics on the spine)
// ---------------------------------------------------------------------------

export interface BaroloGravityZone {
  id: string;
  position: Vec3;
  size: Vec3;
  scale: number;
  priority: number;
}

export const BAROLO_GRAVITY_ZONES: readonly BaroloGravityZone[] = [
  { id: 'gz.n7.bridge-a', position: [30, 17, 0], size: [10, 10, 9], scale: 0.3, priority: 5 },
  { id: 'gz.n7.bridge-b', position: [43.5, 33, 0], size: [10, 10, 9], scale: 0.3, priority: 5 },
];

// ---------------------------------------------------------------------------
// Checkpoints — ordered along the ascent (validated by `validateAscent`)
// ---------------------------------------------------------------------------

export interface BaroloCheckpoint {
  /** Trigger id on the bus. */
  triggerId: string;
  /** Snapshot station id (save/checkpoint identity). */
  stationId: string;
  /** Pad center (on the walk surface). */
  position: Vec3;
  /** i18n key of the cota/label sign shown next to the pad (optional). */
  signKey?: string;
  signPosition?: Vec3;
  signRotY?: number;
}

export const BAROLO_CHECKPOINTS: readonly BaroloCheckpoint[] = [
  {
    triggerId: 'tv.n7.st-01',
    stationId: 'st-n7-01',
    position: [0.75, 0, 0],
    signKey: 'level-07.sign.cota.base',
    signPosition: [-2.5, 1.7, -3.4],
    signRotY: 0,
  },
  {
    triggerId: 'tv.n7.s1',
    stationId: 'cp.n7.s1',
    position: moduleTopPad(BAROLO_STACK1.modules[0]).position,
    signKey: 'level-07.sign.cota.low',
    signPosition: [5.2, 9.3, -4.6],
    signRotY: -Math.PI / 2,
  },
  {
    triggerId: 'tv.n7.landing-a',
    stationId: 'cp.n7.landing-a',
    position: [11.5, 15.9, 0],
  },
  {
    triggerId: 'tv.n7.bridge-mid',
    stationId: 'cp.n7.bridge-mid',
    position: [24.5, 15.9, 0],
    signKey: 'level-07.sign.cota.mid',
    signPosition: [26.2, 17.3, -1.6],
    signRotY: -Math.PI / 2,
  },
  {
    triggerId: 'tv.n7.landing-b',
    stationId: 'cp.n7.landing-b',
    position: [51.5, 15.9, 0],
    signKey: 'level-07.sign.cota.high',
    signPosition: [53.2, 17.3, -2.6],
    signRotY: -Math.PI / 2,
  },
  {
    triggerId: 'tv.n7.s3',
    stationId: 'cp.n7.s3',
    position: moduleTopPad(BAROLO_STACK2.modules[0]).position,
    signKey: 'level-07.sign.cota.upper',
    signPosition: [54.5, 25.2, -4.6],
    signRotY: -Math.PI / 2,
  },
  {
    triggerId: 'tv.n7.upper-b',
    stationId: 'cp.n7.upper-b',
    position: [49, 31.8, 0],
  },
  {
    triggerId: 'tv.n7.st-02',
    stationId: 'st-n7-02',
    position: [28, 31.8, 2],
    signKey: 'level-07.sign.cota.lab',
    signPosition: [32, 33.7, 2.5],
    signRotY: Math.PI / 2,
  },
];

// ---------------------------------------------------------------------------
// Dressing props (visual only — no proxies, RF-131)
// ---------------------------------------------------------------------------

/** Tesla coils glimpsed through the glass + around the base (gravity-field dressing). */
export const BAROLO_COILS: ReadonlyArray<{ position: Vec3; rotY: number }> = [
  { position: [30, 0, -6], rotY: 0.4 },
  { position: [43.5, 0, 6], rotY: 1.2 },
  { position: [7, 0, 7], rotY: 2.1 },
];

/** Varga's pulse emitter — the lab objective (PUZ-07-D visual anchor). */
export const BAROLO_PULSE_EMITTER = { position: [28, 31.8, -1] as Vec3, rotY: Math.PI };

/** Emissive beacon strips on the stair cores (verticality legibility at range). */
export const BAROLO_BEACONS: ReadonlyArray<{ position: Vec3; height: number }> = [
  { position: [7, 4, 1.15], height: 8 },
  { position: [52, 19.9, 1.15], height: 8 },
];

// ---------------------------------------------------------------------------
// Dev landmarks — `__baroloTp()` ordered walk IS the documented ascent.
// ---------------------------------------------------------------------------

export interface BaroloLandmark {
  name: string;
  position: [number, number];
  /** Dev-only annotation (`__tpLandmark` hint convention, allowlisted). */
  hint: string;
}

export const BAROLO_LANDMARKS: readonly BaroloLandmark[] = [
  { name: 'base', position: [0, -2], hint: 'st-n7-01 + cota base plate' },
  { name: 'stair1', position: [7, -3], hint: 'stack 1 module 1 — falls respawn at st-n7-01' },
  { name: 'landing-a', position: [11.5, 0], hint: 'stack 1 exit + walkway A start' },
  { name: 'bridge-a', position: [24.5, 0], hint: 'walkway bays + 3 m hop gap (0.3× zone)' },
  { name: 'landing-b', position: [51.5, 0], hint: 'walkway A exit + stack 2 base' },
  { name: 'stair2', position: [52, -3], hint: 'stack 2 — falls land on landing B or respawn at cp.n7.s3' },
  { name: 'upper', position: [59.5, 0], hint: 'stack 2 exit + walkway B start' },
  { name: 'bridge-b', position: [43.5, 0], hint: 'walkway B + 3 m hop gap (0.3× zone)' },
  { name: 'lab', position: [28, 2], hint: 'st-n7-02 + pulse emitter (PUZ-07-D anchor)' },
];
