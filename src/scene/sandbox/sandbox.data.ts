import type { CarrierData, KillVolumeData, VolumeData } from '@/core/levels/levelDataValidator';

/**
 * SANDBOX DATA — carriers / hazards / trigger volumes of `?scene=sandbox`
 * (issue #38 parts 2-4). Plain records consumed by `SandboxScene.tsx` AND by
 * the level data validator tests (SPEC 13 §12, RF-139): the gate checks the
 * SAME numbers the scene mounts, so the two cannot drift.
 *
 * Units: meters / seconds / radians. Values mirror the tuning verified in
 * browser during E07c (shuttle 2.2 m/s, piston 1.4 m/s, disc 1.1 rad/s,
 * steam 2 s ON / 2 s OFF).
 */

/** Kill-pit footprint (NE corner of the sandbox floor). */
export const SANDBOX_PIT = { minX: 22, maxX: 30, minZ: 12, maxZ: 20, depth: 5 } as const;

/** Pit KillVolume: covers the WHOLE floor opening (E02 lesson: a narrower
    box leaves a dead ring where the player lands and never respawns). */
export const SANDBOX_KILL_VOLUME: KillVolumeData = {
  id: 'volume.sandbox.pit',
  position: [(SANDBOX_PIT.minX + SANDBOX_PIT.maxX) / 2, -SANDBOX_PIT.depth + 1, (SANDBOX_PIT.minZ + SANDBOX_PIT.maxZ) / 2],
  size: [SANDBOX_PIT.maxX - SANDBOX_PIT.minX, 2.5, SANDBOX_PIT.maxZ - SANDBOX_PIT.minZ],
};

/** Carrier test room (RF-134): shuttle (linear), piston (vertical), disc. */
export const SANDBOX_CARRIERS = [
  {
    id: 'carrier.sandbox.shuttle',
    axis: 'x',
    origin: [-15.5, 0.3, 10],
    target: [-8.5, 0.3, 10],
    size: [3, 0.4, 2.4],
    cruiseSpeed: 2.2,
    accel: 1.5,
    dwellS: 1,
  },
  {
    id: 'carrier.sandbox.piston',
    axis: 'y',
    origin: [-0.5, 0.3, 10],
    target: [-0.5, 3.1, 10],
    size: [2.4, 0.4, 2.4],
    cruiseSpeed: 1.4,
    accel: 2,
    dwellS: 1.2,
  },
  // Orbit disc: origin === target (it spins in place); diameter 3.2, ω 1.1.
  {
    id: 'carrier.sandbox.disc',
    axis: 'orbit',
    origin: [8, 0.15, 10],
    target: [8, 0.15, 10],
    size: [3.2, 0.3, 0],
    orbitAngularSpeed: 1.1,
  },
] as const satisfies readonly CarrierData[];

/** Hazard test room (RF-133): one volume per shape + a cyclic steam jet. */
export const SANDBOX_DAMAGE_VOLUMES = [
  {
    id: 'volume.sandbox.steam-cyclic',
    kind: 'steam-jet',
    position: [18, 1.5, 0],
    size: [1.2, 3, 1.2],
    cycle: { periodS: 4, onDurationS: 2 },
  },
  {
    id: 'volume.sandbox.desync-oriented',
    kind: 'desync-zone',
    position: [22, 1.2, 0],
    size: [3, 2.4, 1.5],
    yawRad: Math.PI / 4,
  },
  {
    id: 'volume.sandbox.beam',
    kind: 'turret-beam',
    position: [26, 1.5, -2],
    shape: 'beam',
    direction: [0, 0, 1],
    beamLength: 5,
    radius: 0.5,
    size: [1, 3, 1],
  },
  {
    id: 'volume.sandbox.coil-sphere',
    kind: 'electric-coil',
    position: [26, 1.2, 5],
    shape: 'sphere',
    radius: 1,
    size: [2, 2, 2],
  },
] as const satisfies readonly VolumeData[];

/** Generic trigger volumes (RF-132): the green floor plate. */
export const SANDBOX_TRIGGER_VOLUMES = [
  {
    id: 'trigger.sandbox.gate',
    position: [21, 1.5, 8],
    size: [3, 3, 3],
  },
] as const satisfies readonly VolumeData[];
