import type { DetectionOccluderDef, Vec3, WatcherRouteDef } from '@/core/config';
import type { ShadowCasterConfig, ShadowCasterFrequency } from '@/scene/ShadowCaster';
import type { WatcherRouteData } from '@/core/levels/levelDataValidator';

/**
 * SHADOW VERIFICATION ROOM data (E13 part 2, issue #14 — SPEC 09 §N5 /
 * SPEC 04 D-17, `?scene=shadow`, dev-gated like the other sandboxes).
 *
 * The scenario that closes the shadow-vs-detection loop promised since E09:
 * a patrol corridor crossed by a reflector's REAL shadow. Layout
 * (corridor along Z, 10 m wide, reflector east, occluder wall mid-floor):
 *
 *   x -5 ┌────────────── corridor (watcher patrol at x=0) ─────────┐
 *        │ rx.shadow.main                    [reflector (3.2, 4)]  │
 *        │                                   beam sweeps over      │
 *        │  SHADOW STRIP ══ occluder.wall ══  (x 1.7..2.3)         │
 *        │  (x < wall, z ±3)                                       │
 *   x +5 └──────────────────────────────────────────────────────────┘
 *
 * - The reflector parks aiming WEST (yaw −π/2, pitch 30° down): its beam crosses
 *   OVER the occluder wall (the beam axis reaches floor height exactly at the
 *   west strip), so the strip west of the wall is REAL shadow. Standing
 *   there, the focus→player ray (detection condition 3) is blocked by the
 *   wall → `illuminated: false` → the patrolling watcher CANNOT detect, even
 *   inside its cone with clear line of sight.
 * - Injecting into `rx.shadow.main` (media) rotates the rotor: aim it east
 *   and the OPEN floor east of the wall is lit — standing THERE is detected.
 * - Three more reflectors stand 60 m+ down the corridor: with the camera
 *   near the player only the main one keeps `castShadow` (proximity shadow
 *   budget, SPEC 09 §N5 — verified via `__shadowPerf()`).
 */

/** Room half-extents (floor slab + perimeter walls). */
export const SHADOW_ROOM_BOUNDS = { halfX: 5, halfZ: 20 } as const;

/** Player spawn (south end of the corridor, in the open floor). */
export const SHADOW_ROOM_SPAWN: Vec3 = [-2, 1, 14];

/**
 * The occluder wall that casts the REAL shadow strip: 3.5 m tall (covers
 * both capsule samples), 6 m long across Z, standing between the reflector
 * (east) and the shadow strip (west). A static detection occluder (fixed
 * bodies block detection rays by default) whose mesh casts the spotlight's
 * real shadow — one geometry, both truths (RF-065).
 */
export const SHADOW_ROOM_OCCLUDERS: DetectionOccluderDef[] = [
  { id: 'occluder.shadow.wall', position: [2, 1.75, 0], size: [0.6, 3.5, 6] },
];

/**
 * The MAIN reflector: parked aiming west over the wall (yaw −π/2, pitch 30°
 * down — the beam axis lands in the shadow strip), rotor turns only while
 * `rx.shadow.main` is injected (media band). 0.6 rad/s ≈ one corridor cross
 * in ~5 s of injection.
 */
export const SHADOW_ROOM_REFLECTOR: ShadowCasterConfig = {
  id: 'reflector.shadow.main',
  origin: [3.2, 4, 0],
  startYawRad: -Math.PI / 2,
  angularSpeedRadS: 0.6,
  pitchDownRad: Math.PI / 6,
  // Wide lamp cone (100°): enough that the OPEN floor east of the wall sits
  // inside the lit volume when the rotor aims east (positive control).
  focusAngleRad: (100 * Math.PI) / 180,
  focusDistanceM: 15,
  poleHeightM: 4,
};

export const SHADOW_ROOM_REFLECTOR_FREQUENCY: ShadowCasterFrequency = {
  receiverId: 'rx.shadow.main',
  band: 'media',
  receiverPosition: [-1.2, 1.2, 4],
};

/**
 * PROXIMITY FIELD: three reflectors 60 m+ north of the playable corridor.
 * Never near the camera during the scenario → `castShadow` must stay false
 * (verified with `__shadowPerf()`); they still register their foci, proving
 * registry traffic costs nothing gameplay-wise.
 */
export const SHADOW_ROOM_DISTANT_REFLECTORS: ShadowCasterConfig[] = [
  { ...SHADOW_ROOM_REFLECTOR, id: 'reflector.shadow.far.a', origin: [3.2, 4, 60] },
  { ...SHADOW_ROOM_REFLECTOR, id: 'reflector.shadow.far.b', origin: [3.2, 4, 75] },
  { ...SHADOW_ROOM_REFLECTOR, id: 'reflector.shadow.far.c', origin: [3.2, 4, 90] },
];

/**
 * The patrolling Watcher: shuttles along x=0 — straight through the shadow
 * strip — so its 60° × 20 m cone repeatedly covers a player standing in the
 * shadow with CLEAR line of sight; only illumination (condition 3) can
 * differ. That isolates the exact claim under test.
 */
export const SHADOW_ROOM_WATCHER_ROUTE: WatcherRouteDef = {
  id: 'watcher.shadow.alpha',
  waypoints: [
    [0, -14],
    [0, 14],
  ],
  groundY: 0,
};

/**
 * The same watcher route, handed to `validateTestRoomData` (structural
 * mirror `WatcherRouteData`): the vitest gate validates the numbers the
 * scene mounts.
 */
export const SHADOW_ROOM_ROUTE_AS_DATA: WatcherRouteData = SHADOW_ROOM_WATCHER_ROUTE;
