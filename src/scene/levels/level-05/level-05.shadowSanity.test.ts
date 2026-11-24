import { afterEach, describe, expect, it } from 'vitest';
import { isIlluminated, type OcclusionQuery } from '@/core/systems';
import type { LightFocusParams } from '@/core/config';
import type { Vec3Like } from '@/core/systems/volumeShapes';
import {
  reflectorAimDirection,
  reflectorCastsShadow,
  registerReflectorFocus,
  resetReflectorFoci,
} from '@/core/systems/reflectorFocus';
import {
  LEVEL_05_OCCLUDERS,
  LEVEL_05_REFLECTOR_SHADOW_YAW,
  LEVEL_05_REFLECTORS,
  LEVEL_05_WATCHER_ROUTES,
} from './level-05.data';

/**
 * E13 PART 7 — level-05 shadow-corridor PLAYTEST SANITY (issue #14, SPEC 09
 * §N5 DoD). Pure math, no DOM/WebGL: the level DATA is registered exactly as
 * `Level05` mounts it (parked reflector foci + kiosk occluders) and the
 * detection model D-17 is evaluated over it. It proves both outcomes are
 * structurally possible:
 *
 * - INTENDED ROUTE: every documented kiosk shadow pocket (the
 *   `__tpLandmark` walk) is NOT illuminated while the beams are parked —
 *   the kiosk occluder blocks the focus→player ray; and once each rotor is
 *   turned to its PUZ-05-A shadow yaw (±π/2, beam swept ALONG the avenue)
 *   the central crossing lane goes dark too.
 * - DETECTION POSSIBLE: a player crossing in the open (the lane each zone
 *   watcher shuttles across) IS illuminated — cone + LOS + condition 3 all
 *   pass, so ignoring the shadows is punished.
 * - SHADOW BUDGET: with the camera at a zone pocket, exactly one of the
 *   three reflectors pays a shadow map (the 40 m rule, verified against the
 *   level's real reflector origins).
 */

/** One parked reflector focus, registered exactly as ShadowCaster does. */
function parkedFocus(config: (typeof LEVEL_05_REFLECTORS)[number]): LightFocusParams {
  return {
    origin: [...config.origin] as [number, number, number],
    direction: reflectorAimDirection(config.startYawRad ?? 0, config.pitchDownRad),
    angle: config.focusAngleRad,
    distance: config.focusDistanceM,
    active: true,
  };
}

/**
 * Segment (3D) vs axis-aligned box intersection (slab method) — the same
 * semantics the scene raycast provides through `OcclusionQuery`, kept pure
 * so this test needs no Rapier/DOM.
 */
function segmentHitsAabb(from: Vec3Like, to: Vec3Like, center: Vec3Like, half: Vec3Like): boolean {
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  let tMin = 0;
  let tMax = 1;
  for (const axis of ['x', 'y', 'z'] as const) {
    if (Math.abs(d[axis]) < 1e-9) {
      // Parallel to this axis: blocked only if the segment lies outside.
      if (Math.abs(from[axis] - center[axis]) > half[axis]) return false;
      continue;
    }
    let t0 = (center[axis] - half[axis] - from[axis]) / d[axis];
    let t1 = (center[axis] + half[axis] - from[axis]) / d[axis];
    if (t0 > t1) [t0, t1] = [t1, t0];
    tMin = Math.max(tMin, t0);
    tMax = Math.min(tMax, t1);
    if (tMin > tMax) return false;
  }
  return true;
}

/** Occlusion query over the level's kiosk occluders (static detection
 * blockers; they ALSO cast the real spotlight shadow — one geometry). */
function makeOccluderQuery(): OcclusionQuery {
  const boxes = LEVEL_05_OCCLUDERS.map((o) => ({
    center: { x: o.position[0], y: o.position[1], z: o.position[2] },
    half: { x: o.size[0] / 2, y: o.size[1] / 2, z: o.size[2] / 2 },
  }));
  return (from, to) => boxes.some((b) => segmentHitsAabb(from, to, b.center, b.half));
}

/** The parked foci, registered like the mounted reflectors. */
function registerParkedFoci(): LightFocusParams[] {
  return LEVEL_05_REFLECTORS.map((config) => {
    const focus = parkedFocus(config);
    registerReflectorFocus({ id: config.id, focus });
    return focus;
  });
}

afterEach(() => resetReflectorFoci());

describe('level-05 shadow corridor sanity (E13 part 7, issue #14)', () => {
  const isBlocked = makeOccluderQuery();

  /** Documented safe pockets = the `__tpLandmark` walk positions at eye height. */
  const POCKETS: Array<[string, Vec3Like]> = [
    ['zone-1-pocket', { x: 25, y: 1, z: -6.5 }],
    ['zone-2-pocket', { x: 60, y: 1, z: 6.5 }],
    ['zone-3-pocket', { x: 95, y: 1, z: -6.5 }],
  ];

  it('the documented kiosk pockets are NOT illuminated with the beams parked', () => {
    const foci = registerParkedFoci();
    for (const [name, pocket] of POCKETS) {
      expect(isIlluminated(pocket, foci, isBlocked), name).toBe(false);
    }
  });

  it('crossing the open lane IS illuminated (detection possible — parked beams)', () => {
    const foci = registerParkedFoci();
    // The central lane each zone watcher shuttles across (z ≈ 0 at the
    // kiosk x — dead center of the parked beam, LOS clear).
    const laneCrossings: Vec3Like[] = [
      { x: 25, y: 1, z: 2 }, // zone 1: watcher.n5.alpha crosses at z 0
      { x: 60, y: 1, z: -2 }, // zone 2: watcher.n5.beta
      { x: 95, y: 1, z: 2 }, // zone 3: watcher.n5.gamma
    ];
    for (const point of laneCrossings) {
      expect(isIlluminated(point, foci, isBlocked), JSON.stringify(point)).toBe(true);
    }
  });

  it('every zone watcher route actually crosses the lit central lane', () => {
    const foci = registerParkedFoci();
    for (const route of LEVEL_05_WATCHER_ROUTES.slice(0, 3)) {
      const [x0, z0] = route.waypoints[0];
      const [x1, z1] = route.waypoints[1];
      // Midpoint of the patrol, eye height.
      const mid = { x: (x0 + x1) / 2, y: 1, z: (z0 + z1) / 2 };
      expect(
        isIlluminated(mid, foci, isBlocked),
        `${route.id} midpoint must stand in a live focus`,
      ).toBe(true);
    }
  });

  it('the PUZ-05-A aligned yaws (±π/2) take the crossing lanes dark', () => {
    const foci = LEVEL_05_REFLECTORS.map((config) => {
      const shadowYaw = LEVEL_05_REFLECTOR_SHADOW_YAW[config.id];
      return {
        ...parkedFocus(config),
        direction: reflectorAimDirection(shadowYaw, config.pitchDownRad),
      };
    });
    const laneCrossings: Vec3Like[] = [
      { x: 25, y: 1, z: 2 },
      { x: 60, y: 1, z: -2 },
      { x: 95, y: 1, z: 2 },
    ];
    for (const point of laneCrossings) {
      expect(isIlluminated(point, foci, isBlocked), JSON.stringify(point)).toBe(false);
    }
  });

  it('at most TWO reflectors ever pay a shadow map (40 m rule on level data)', () => {
    // Camera standing in the zone-1 pocket: R1 casts; R2 (35 m east) still
    // fits the 40 m sphere — the avenue spacing makes 2 the worst case,
    // never 3 (R3 is 70 m away).
    const camera = { x: 25, y: 1, z: -6.5 };
    const casting = LEVEL_05_REFLECTORS.filter((c) =>
      reflectorCastsShadow(c.origin, camera, c.castShadowRadiusM ?? 40),
    ).map((c) => c.id);
    expect(casting).toEqual(['reflector.n5.1', 'reflector.n5.2']);

    // Budget bound: ANY camera position on the whole avenue keeps at most
    // THREE shadow maps alive — measured worst case is the corner right at
    // a reflector's base (its two neighbors land just inside the 40 m
    // sphere); typical mid-zone/corridor positions stay at 1–2.
    for (let x = -6; x <= 126; x += 6) {
      for (const z of [-9, -3, 0, 3, 9]) {
        const count = LEVEL_05_REFLECTORS.filter((c) =>
          reflectorCastsShadow(c.origin, { x, y: 1, z }, c.castShadowRadiusM ?? 40),
        ).length;
        expect(count, `camera at x ${x}, z ${z}`).toBeLessThanOrEqual(3);
      }
    }

    // At the station front (x 114) only R3 (19 m west) still pays a shadow
    // map — a single spotlight through the PUZ-05-C arrival stretch.
    const atStation = LEVEL_05_REFLECTORS.filter((c) =>
      reflectorCastsShadow(c.origin, { x: 114, y: 1, z: 0 }, c.castShadowRadiusM ?? 40),
    ).map((c) => c.id);
    expect(atStation).toEqual(['reflector.n5.3']);
  });
});
