import { CylinderCollider, RigidBody } from '@react-three/rapier';
import { BossMoloch, CalibrationStation, DamageVolumeCoordinator, KillVolume, Player } from '@/entities';
import { formatActionTokens } from '@/core/input';
import { t } from '@/core/i18n';
import { useSettingsStore } from '@/core/store';
import { useEffect } from 'react';
import {
  LevelAmbience,
  LevelDevBridge,
  LevelFloors,
  LevelFrequencySystems,
  LevelSign,
  LevelSpawn,
  LevelToolBridge,
} from '../levelFramework';
import {
  LEVEL_08,
  LEVEL_08_CENTRAL,
  LEVEL_08_FLOORS,
  LEVEL_08_KILL_VOLUMES,
  LEVEL_08_LANDMARKS,
  LEVEL_08_PERIMETER,
  LEVEL_08_SIGNS,
  LEVEL_08_STATIONS,
  SPAWN,
  SPAWN_YAW,
} from './level-08.data';

/**
 * LEVEL 08 entry — "La Arena del Corazón" (SPEC 08, E16 part 1 / issue #17).
 *
 * THIN composition per the level framework pattern: the graybox boss arena —
 * circular cloud-top platform (central cylinder + perimeter drum with a
 * south entry gap + radial bridge slab) around the composed BOSS MOLOCH
 * asset (suspended Ø12 armillary core + 4 concentric rotating
 * ring-walkways, `BossMoloch`). Boss phases/attacks, carrier walkability and
 * hazards land in parts 2–5; this part verifies the asset dance reads and
 * the level is reachable/playable.
 *
 * Reached via the campaign flow (N7's Válvula advances through the
 * manifest) or the dev `?level=level-08` bridge (main.tsx).
 */
export function Level08() {
  // Same third-person player camera (campaign pattern).
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  return (
    <>
      <LevelSpawn level={LEVEL_08} position={SPAWN} />
      {/* Storm-top ambience: thin cold fog + pale key + bronze core accent. */}
      <LevelAmbience ambience={LEVEL_08.ambience} />

      {/* Entry platform + radial bridge slabs. */}
      <LevelFloors slabs={LEVEL_08_FLOORS} />
      {/* Graybox arena: central platform cylinder + perimeter drum. */}
      <Arena08 />

      {/* THE BOSS: core + 4 independently rotating ring-walkways. */}
      <BossMoloch position={[0, 0, 0]} />

      <LevelFrequencySystems />
      <DamageVolumeCoordinator />

      {/* Calibration Stations: entry + central platform (F3 node spot). */}
      {LEVEL_08_STATIONS.map((station) => (
        <CalibrationStation key={station.id} {...station} />
      ))}

      {/* Kill volumes: the annular cloud-sea fall catcher. */}
      {LEVEL_08_KILL_VOLUMES.map((volume) => (
        <KillVolume key={volume.id} {...volume} />
      ))}

      {/* Diegetic hint plates (cota + ring warning). */}
      {LEVEL_08_SIGNS.map((sign, index) => (
        <LevelSign key={index} {...sign} text={formatActionTokens(t(sign.text))} />
      ))}

      {/* Dev-only traversal aid: window.__tpLandmark(name). */}
      <LevelDevBridge landmarks={LEVEL_08_LANDMARKS} />
      {/* Dev-only tool bridges: __fillSlot / __setMode / __toolState / __die. */}
      <LevelToolBridge />

      <Player position={SPAWN} yaw={SPAWN_YAW} />
    </>
  );
}

/** Graybox arena solids: central platform cylinder + perimeter drum posts
    (plan's "arena en graybox (cilindros)" rule — art pass comes later). */
function Arena08() {
  const central = LEVEL_08_CENTRAL;
  const drum = LEVEL_08_PERIMETER;
  const posts = Array.from({ length: drum.count }, (_, i) => {
    const deg = (i * 360) / drum.count;
    // Skip the south entry gap (posts within ±gapHalfDeg of due-south).
    const southDelta = Math.abs(((deg - drum.gapCenterDeg + 540) % 360) - 180);
    if (southDelta < drum.gapHalfDeg) return null;
    const rad = (deg * Math.PI) / 180;
    return { x: drum.radius * Math.sin(rad), z: drum.radius * Math.cos(rad) };
  }).filter((p): p is { x: number; z: number } => p !== null);

  return (
    <RigidBody type="fixed" colliders={false}>
      {/* Central platform (top at 0.1). */}
      <CylinderCollider args={[central.halfHeight, central.radius]} position={[0, central.centerY, 0]} />
      <mesh position={[0, central.centerY, 0]} receiveShadow>
        <cylinderGeometry args={[central.radius, central.radius, central.halfHeight * 2, 48]} />
        <meshStandardMaterial color="#3a4250" roughness={0.9} metalness={0.1} />
      </mesh>
      {/* Perimeter drum posts. */}
      {posts.map((post, i) => (
        <group key={i}>
          <CylinderCollider
            args={[drum.postHalfHeight, drum.postRadius]}
            position={[post.x, drum.postHalfHeight - 0.2, post.z]}
          />
          <mesh position={[post.x, drum.postHalfHeight - 0.2, post.z]} castShadow receiveShadow>
            <cylinderGeometry args={[drum.postRadius, drum.postRadius, drum.postHalfHeight * 2, 12]} />
            <meshStandardMaterial color="#2e3644" roughness={0.85} metalness={0.2} />
          </mesh>
        </group>
      ))}
    </RigidBody>
  );
}
