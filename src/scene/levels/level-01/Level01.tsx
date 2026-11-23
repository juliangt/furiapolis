import {
  CalibrationStation,
  DamageVolume,
  DamageVolumeCoordinator,
  FrequencyNode,
  KillVolume,
  Player,
} from '@/entities';
import { LevelAmbience, LevelKit, LevelSign, LevelSpawn } from '../levelFramework';
import {
  LEVEL_01,
  LEVEL_01_DAMAGE_VOLUMES,
  LEVEL_01_KIT,
  LEVEL_01_KILL_VOLUMES,
  LEVEL_01_NODES,
  LEVEL_01_SIGNS,
  LEVEL_01_STATIONS,
  SPAWN,
} from './level-01.data';

/**
 * LEVEL 01 entry — "Las Bóvedas del Subte Profundo" (SPEC 09 N1, E07 part 1).
 *
 * THIN composition per the level framework pattern (see levelFramework.tsx
 * docstring): maps the `level-01.data.ts` arrays onto the shared pieces.
 * No logic here — puzzle rules and the `level:completed` progression land
 * with E07 part 6. Reached via the dev-gated `?scene=level1` switch in
 * `Experience.tsx` (the campaign flow wiring comes later; the scaffold demo
 * stays the default experience for now).
 */
export function Level01() {
  return (
    <>
      <LevelSpawn level={LEVEL_01} position={SPAWN} />
      <LevelAmbience ambience={LEVEL_01.ambience} />

      {/* Floor (solid, inside the kit walls) + perimeter kill volume. */}
      <mesh position={[0, -0.05, 0]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[22, 14]} />
        <meshStandardMaterial color="#241a12" roughness={0.75} metalness={0.15} />
      </mesh>
      {LEVEL_01_KILL_VOLUMES.map((volume) => (
        <KillVolume key={volume.id} {...volume} />
      ))}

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

      {/* Diegetic depth plate at spawn. */}
      {LEVEL_01_SIGNS.map((sign, index) => (
        <LevelSign key={index} {...sign} />
      ))}

      <Player position={SPAWN} />
    </>
  );
}
