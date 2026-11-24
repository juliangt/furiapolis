import type { Band, DetectionOccluderDef, LightFocusParams, Vec3, WatcherRouteDef } from '@/core/config';
import type { WatcherRouteData } from '@/core/levels/levelDataValidator';

/**
 * FINAL STEALTH TEST ROOM data (E09 part 6, issue #10 — SPEC 07 §0.1/§5).
 *
 * Plain records consumed by `StealthProtoScene.tsx` AND by the level data
 * validator gate (watcher-route sanity): the gate checks the SAME routes
 * the scene mounts, so the two cannot drift (same discipline as the E07c
 * sandbox data).
 *
 * Layout (48 × 32 m, spawn SE, goal alcove NW):
 *
 *   z -16 ┌───────────────hall (4 watcher loops)─────────────┐
 *         │ W.alpha      W.bravo                    wallB     │
 *         │ W.charlie    W.delta     [breach/gate.south]     │
 *   z   7.5 ├──── wall.southA ──┤ gate.south ├─ wall.southB ──┤  ← dark
 *         │  SOUTH CORRIDOR (unlit)             (unlit)      │     strip
 *   z  7.5│ wall.west ┐                                        │
 *         │ (unlit)   │ breach: gate.north → GOAL alcove       │
 *   z -16 └───────────┴────────────────────────────────────────┘
 *
 * "Dodgeable by design": the south + west perimeter strips are OUTSIDE every
 * light focus, so detection condition 3 (illumination) fails there for the
 * whole run; the rotatable gates additionally cut/restores the LOS from the
 * hall watchers' cones through the wall breaches. Routes overlap pairwise
 * well inside `chainAlertRadiusM` (15 m) — the part-4 finding: the proto
 * room's routes never chained, this room's do.
 */

/** Room half-extents (floor slab + perimeter walls). */
export const STEALTH_ROOM_BOUNDS = { halfX: 24, halfZ: 16 } as const;

/** Player spawn (SE corner, inside the lit hall — the run starts exposed). */
export const STEALTH_ROOM_SPAWN: Vec3 = [20, 1.0, 12];

/**
 * Static occluder walls (E09 part 3 `DetectionOccluderDef` — fixed bodies
 * block detection rays by default): the two long wall lines that carve the
 * dark corridor strips out of the hall. Height 2.5 m covers both capsule
 * sample points (center + head); meshes cast the key light's real shadows.
 */
export const STEALTH_ROOM_OCCLUDERS: DetectionOccluderDef[] = [
  // South wall line (hall | south corridor), breach x 4..8 for gate.south.
  { id: 'occluder.stealth.southA', position: [-9, 1.25, 7.5], size: [26, 2.5, 0.6] },
  { id: 'occluder.stealth.southB', position: [16, 1.25, 7.5], size: [16, 2.5, 0.6] },
  // West wall line (hall | west corridor), meets southA at the SW corner.
  { id: 'occluder.stealth.west', position: [-19, 1.25, -4.25], size: [0.6, 2.5, 23.5] },
];

/**
 * Rotatable occluder gates (frequency-driven, SPEC 03): a FrequencyNode
 * receiver next to the breach; injecting its band swings the kinematic gate
 * panel 90° (open — parallel to travel, the breach passes freely and wall-
 * aligned sight lines stay clear); when the effect expires the panel eases
 * back to closed (yaw 0 — filling the breach, cutting every sight line
 * through it). Bodies are DECLARED dynamic occluders (`dynamic: true`):
 * they blind the Watchers only while registered/closed geometry intersects
 * the rays — declared-occluder semantics, E09 part 3.
 */
export interface StealthGateDef {
  id: string;
  /** Occluder def of the panel (position = CLOSED pose, yaw 0). */
  occluder: DetectionOccluderDef;
  /** Receiver node the player injects to rotate the gate open. */
  receiver: { id: string; band: Band; position: Vec3 };
  /** Yaw (rad) the panel swings to while the band is injected. */
  openYawRad: number;
  /** Swing speed (rad/s) toward the target yaw. */
  swingSpeedRadS: number;
  /** How long one injected sample keeps the gate open (s). */
  openDurationS: number;
}

export const STEALTH_ROOM_GATES: StealthGateDef[] = [
  {
    id: 'gate.stealth.south',
    occluder: { id: 'gate.stealth.south', position: [6, 1.25, 7.5], size: [4, 2.5, 0.4], dynamic: true },
    // Receiver in the HALL side of the breach (inject media → swing open).
    receiver: { id: 'rx.stealth.south', band: 'media', position: [6, 1.2, 5] },
    openYawRad: Math.PI / 2,
    swingSpeedRadS: 1.5,
    openDurationS: 6,
  },
  {
    id: 'gate.stealth.north',
    occluder: { id: 'gate.stealth.north', position: [-21.25, 1.25, -10], size: [4.5, 2.5, 0.4], dynamic: true },
    // Receiver INSIDE the dark west corridor: the goal gate is opened from
    // the shadow — the final beat requires staying unlit to reach it.
    receiver: { id: 'rx.stealth.north', band: 'media', position: [-21, 1.2, -7] },
    openYawRad: Math.PI / 2,
    swingSpeedRadS: 1.5,
    openDurationS: 8,
  },
];

/**
 * Zone light foci (detection condition 3, `LightFocusParams`): the HALL is
 * pooled; the south/west corridor strips and the goal alcove stay DARK —
 * that is the dodgeable-by-design guarantee. Shadow rule (E08, one
 * dynamic-shadow light per view): only `focus.stealth.key` (hall center,
 * the one whose occluder/gate shadows the player READS) casts real shadow
 * maps; the other two are shadow-free pools through the fog, like the E08
 * art pass — justified here because condition 3 is raycast-based, not
 * shadow-map-based, so gameplay truth never depends on shadow maps.
 */
export const STEALTH_ROOM_FOCI: LightFocusParams[] = [
  {
    origin: [-4, 6, -4],
    direction: [0, -1, 0.1],
    angle: (120 * Math.PI) / 180,
    distance: 15,
    active: true,
  },
  { origin: [14, 5, -2], direction: [0, -1, 0.1], angle: (80 * Math.PI) / 180, distance: 11, active: true },
  { origin: [6, 5, 3], direction: [0, -1, 0.1], angle: (70 * Math.PI) / 180, distance: 10, active: true },
];

/** Index of the ONE shadow-casting focus in `STEALTH_ROOM_FOCI`. */
export const STEALTH_ROOM_KEY_FOCUS_INDEX = 0;

/**
 * The FOUR Watchers (SPEC 07 §5: N5 ships 4 — this room proves the count).
 * Loops sit in the lit hall and their cones sweep the two wall breaches, so
 * open/closed gates change what the Watchers can see. Pairwise nearest-leg
 * distances are 2–6 m — every Watcher is inside `chainAlertRadiusM` (15 m)
 * of the others at some point of the cycle (part-4 finding: routes must
 * OVERLAP the chain radius properly; the proto room's never did).
 */
export const STEALTH_ROOM_WATCHER_ROUTES: WatcherRouteDef[] = [
  {
    id: 'watcher.stealth.alpha',
    waypoints: [
      [-14, -12],
      [-2, -12],
      [-2, -4],
      [-14, -4],
    ],
    groundY: 0,
  },
  {
    id: 'watcher.stealth.bravo',
    waypoints: [
      [2, -12],
      [16, -12],
      [16, -2],
      [2, -2],
    ],
    groundY: 0,
  },
  {
    id: 'watcher.stealth.charlie',
    waypoints: [
      [-12, 1],
      [0, 1],
      [0, 6],
      [-12, 6],
    ],
    groundY: 0,
  },
  {
    id: 'watcher.stealth.delta',
    waypoints: [
      [4, -8],
      [12, -8],
      [12, 6],
      [4, 6],
    ],
    groundY: 0,
  },
];

/** Goal alcove marker (NW corner; walk-in target of the dark run). */
export const STEALTH_ROOM_GOAL: Vec3 = [-21.25, 0, -13];

/**
 * The same data, handed to `validateTestRoomData` (structural mirror
 * `WatcherRouteData`): the vitest gate validates the numbers the scene
 * mounts.
 */
export const STEALTH_ROOM_ROUTES_AS_DATA: WatcherRouteData[] = STEALTH_ROOM_WATCHER_ROUTES;
