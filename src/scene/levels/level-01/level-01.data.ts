import type { FrequencyNodeProps, DamageVolumeKind } from '@/entities';
import type { KitPiecePlacement, LevelSignPlacement } from '../levelFramework';
import { LEVELS, SPAWN_CONFIG, type Vec3 } from '@/core/config';

/**
 * LEVEL-01 DATA — "Las Bóvedas del Subte Profundo" (cota −60 m, SPEC 09 N1).
 *
 * Pure transforms only (E07 part 1 graybox): every placement is a plain
 * record; the entry `Level01.tsx` maps these arrays onto framework pieces.
 * Graybox layout = a main tunnel hall (kit masonry + floor plates) with:
 * spawn platform + "cota −60 m" sign (west), tutorial emitter row (center),
 * the PUZ-01-C three-receiver substation bay (east, free sequence), and the
 * two Calibration Stations (st-n1-01 at spawn, st-n1-02 before the bay).
 * Gameplay rules (puzzle solving, level completion) are NOT here — they
 * land with the E07 progression part; this is the navigable manifest.
 */

/** Single source of truth: the level manifest from core config. */
export const LEVEL_01 = LEVELS[0];

/** Spawn vector (capsule-derived Y, same formula as the sandboxes). */
export const SPAWN: Vec3 = [
  LEVEL_01.spawn.position[0],
  SPAWN_CONFIG.capsuleHeight / 2 + 0.1,
  LEVEL_01.spawn.position[1],
];

// ---------------------------------------------------------------------------
// Kit layout (registered kit.* ids only — rule 3). Graybox station hall:
// 4 m bays of wall-brick pairs + vault-tunnel spans along X, plate-floor
// runway, railings framing the pit in front of the substation bay.
// ---------------------------------------------------------------------------

export const LEVEL_01_KIT: KitPiecePlacement[] = [
  // North wall run (z = -6): straight walls every 4 m, vault on top.
  ...[-8, -4, 0, 4, 8].map(
    (x): KitPiecePlacement => ({ asset: 'kit.wall-brick-straight', position: [x, 0, -6.25] }),
  ),
  ...[-8, -4, 0, 4, 8].map(
    (x): KitPiecePlacement => ({
      asset: 'kit.vault-tunnel',
      position: [x, 4, -6.25],
      rotationY: Math.PI / 2,
    }),
  ),
  // South wall run (z = +6) with an arch doorway at x = 4 (east exit).
  ...[-8, -4, 0, 8].map(
    (x): KitPiecePlacement => ({ asset: 'kit.wall-brick-straight', position: [x, 0, 6.25] }),
  ),
  { asset: 'kit.wall-brick-arch', position: [4, 0, 6.25] },
  ...[-8, -4, 0, 8].map(
    (x): KitPiecePlacement => ({
      asset: 'kit.vault-tunnel',
      position: [x, 4, 6.25],
      rotationY: Math.PI / 2,
    }),
  ),
  // West end cap (behind spawn) + east end cap (arch: continues the tour).
  { asset: 'kit.wall-brick-straight', position: [-10.25, 0, 0], rotationY: Math.PI / 2 },
  { asset: 'kit.wall-brick-arch', position: [10.25, 0, 0], rotationY: Math.PI / 2 },
  // Plate-floor runway down the middle (2 m tiles, x from -8 to +8).
  ...Array.from({ length: 9 }, (_, i): KitPiecePlacement => ({
    asset: 'kit.plate-floor',
    position: [-8 + i * 2, 0, 0],
  })),
  // Railing pit framing in front of the substation bay (x = 4…8, z = 2…4).
  { asset: 'kit.railing-straight', position: [5, 0, 2] },
  { asset: 'kit.railing-curve', position: [8.5, 0, 2], rotationY: Math.PI / 2 },
  // Set dressing: monumental lamps along the platform (Abisal sodium look).
  { asset: 'kit.lamp-monumental', position: [-6, 0, 4.5] },
  { asset: 'kit.lamp-monumental', position: [2, 0, 4.5] },
  // Inactive Sabueso seed (SPEC 09 N1 "siembra decorativa"): valve + gears.
  { asset: 'kit.gear-medium', position: [-4, 1, -4] },
  { asset: 'kit.gear-large', position: [-4, 2.5, -4] },
  { asset: 'kit.pipe-straight', position: [-2, 3.5, -5], rotationY: Math.PI / 2 },
  { asset: 'kit.valve-giant', position: [9, 0, 4] },
];

// ---------------------------------------------------------------------------
// FrequencyNodes — the PUZ-01-C fixture: absorb from the three emitters,
// inject into the three substation receivers in free sequence (SPEC 09 N1).
// Receiver mechanisms are placeholder graybox, animated per currentEffect
// (same pattern as the frequency sandbox).
// ---------------------------------------------------------------------------

export const LEVEL_01_NODES: FrequencyNodeProps[] = [
  // Tutorial emitters (beat ①): turbine row on the platform.
  { id: 'em.n1.turbina', kind: 'emitter', bands: ['media'], hz: 40, position: [-3, 1.2, 2] },
  { id: 'em.n1.aux', kind: 'emitter', bands: ['baja'], hz: 18.5, position: [-1, 1.2, 2] },
  // Substation receivers (PUZ-01-C) in the east bay.
  {
    id: 'rx.n1.sub-1',
    kind: 'receiver',
    bands: ['baja'],
    effects: { baja: { targetState: 'gate.open' } },
    position: [6, 1.2, 0],
  },
  {
    id: 'rx.n1.sub-2',
    kind: 'receiver',
    bands: ['media'],
    effects: { media: { speedScale: 1, direction: 1 } },
    position: [6, 1.2, 2],
  },
  {
    id: 'rx.n1.sub-3',
    kind: 'receiver',
    bands: ['alta'],
    effects: { alta: { speedScale: 1 } },
    position: [6, 1.2, 4],
  },
  // High-band emitter feed for the substation (vapor section, north side).
  { id: 'em.n1.vapor', kind: 'emitter', bands: ['alta'], hz: 92, position: [0, 1.2, -4] },
];

/** Placeholder mechanism kind per receiver id (graybox reactions). */
export const LEVEL_01_MECHANISMS: Record<string, 'gate' | 'platform' | 'coil'> = {
  'rx.n1.sub-1': 'gate',
  'rx.n1.sub-2': 'platform',
  'rx.n1.sub-3': 'coil',
};

// ---------------------------------------------------------------------------
// DamageVolumes (SPEC 05 §1.1) — steam jets over grid grates ("vapor por
// rejillas"), legible but avoidable on the runway.
// ---------------------------------------------------------------------------

export const LEVEL_01_DAMAGE_VOLUMES: Array<{
  id: string;
  kind: DamageVolumeKind;
  position: Vec3;
  size: Vec3;
}> = [
  { id: 'dv.n1.vapor-1', kind: 'steam-jet', position: [-2, 1, -2], size: [1.5, 2, 1.5] },
  { id: 'dv.n1.vapor-2', kind: 'steam-jet', position: [2, 1, 3], size: [1.5, 2, 1.5] },
  { id: 'dv.n1.desync', kind: 'desync-zone', position: [8, 1, -3], size: [2.5, 2, 2.5] },
];

// ---------------------------------------------------------------------------
// Calibration Stations (SPEC 05 §2: st-n1-01 spawn, st-n1-02 before bay).
// ---------------------------------------------------------------------------

export const LEVEL_01_STATIONS: Array<{ id: string; levelId: string; position: Vec3 }> = [
  { id: 'st-n1-01', levelId: LEVEL_01.id, position: [-8, 0, 4] },
  { id: 'st-n1-02', levelId: LEVEL_01.id, position: [2, 0, -3] },
];

// ---------------------------------------------------------------------------
// KillVolume — falls outside the tunnel (the tunnel floor is solid; the pit
// framing behind the railings kills like the sandbox fall trigger).
// ---------------------------------------------------------------------------

export const LEVEL_01_KILL_VOLUMES: Array<{ id: string; position: Vec3; size: Vec3 }> = [
  { id: 'kv.n1.pit', position: [0, -4, 0], size: [60, 4, 60] },
];

// ---------------------------------------------------------------------------
// Diegetic sign: "cota −60 m" plate at spawn (placeholder text — i18n
// migration pending; physical sign, not HUD).
// ---------------------------------------------------------------------------

export const LEVEL_01_SIGNS: LevelSignPlacement[] = [
  { text: LEVEL_01.cota, position: [-9, 1.8, 2], rotationY: Math.PI / 2 },
];
