import {
  CalibrationStation,
  DamageVolume,
  DamageVolumeCoordinator,
  FrequencyNode,
  KillVolume,
  Player,
} from '@/entities';
import {
  LevelAmbience,
  LevelDevBridge,
  LevelFloors,
  LevelKit,
  LevelSign,
  LevelSpawn,
} from '../levelFramework';
import {
  LEVEL_01,
  LEVEL_01_DAMAGE_VOLUMES,
  LEVEL_01_FLOORS,
  LEVEL_01_KIT,
  LEVEL_01_KILL_VOLUMES,
  LEVEL_01_LANDMARKS,
  LEVEL_01_NODES,
  LEVEL_01_SIGNS,
  LEVEL_01_STATIONS,
  SPAWN,
} from './level-01.data';

/**
 * LEVEL 01 entry — "Las Bóvedas del Subte Profundo" (SPEC 09 N1, E07 part 2).
 *
 * THIN composition per the level framework pattern (see levelFramework.tsx
 * docstring): maps the `level-01.data.ts` arrays onto the shared pieces.
 * The full graybox path spawn → funicular dock is data-only (five beats:
 * andén → túneles → sala de vías with the pit → subestación → dock).
 * No logic here — puzzle rules (PUZ-01-A..D) and `level:completed`
 * progression land with E07 parts 3/4/6. Reached via `?scene=level1`.
 */
export function Level01() {
  return (
    <>
      <LevelSpawn level={LEVEL_01} position={SPAWN} />
      <LevelAmbience ambience={LEVEL_01.ambience} />

      {/* Fixed physics floors (slabs under every walkable area, incl. the pit
          shell; the TEMP pit bridge stands in for part 4's platforms). */}
      <LevelFloors slabs={LEVEL_01_FLOORS} />

      {/* Kit graybox purely from data. */}
      <LevelKit pieces={LEVEL_01_KIT} />

      {/* FrequencyNodes (emitters + substation receivers) from data. */}
      {LEVEL_01_NODES.map((node) => (
        <FrequencyNode key={node.id} {...node} />
      ))}

      {/* Damage volumes + single per-frame tick owner (mount-order rule). */}
      {LEVEL_01_DAMAGE_VOLUMES.map((volume) => (
        <DamageVolume key={volume.id} {...volume} />
      ))}
      <DamageVolumeCoordinator />

      {/* Calibration Stations (≥ 2 per level, SPEC 05 §2 / SPEC 09). */}
      {LEVEL_01_STATIONS.map((station) => (
        <CalibrationStation key={station.id} {...station} />
      ))}

      {/* Kill volumes: the vías pit + a global fall catcher. */}
      {LEVEL_01_KILL_VOLUMES.map((volume) => (
        <KillVolume key={volume.id} {...volume} />
      ))}

      {/* Diegetic depth plates (spawn + funicular dock). */}
      {LEVEL_01_SIGNS.map((sign, index) => (
        <LevelSign key={index} {...sign} />
      ))}

      {/* Dev-only traversal aid: window.__tpLandmark(name). */}
      <LevelDevBridge landmarks={LEVEL_01_LANDMARKS} />

      <Player position={SPAWN} />
    </>
  );
}
