import { CylinderCollider, RigidBody } from '@react-three/rapier';
import {
  BossMoloch,
  BossMolochRings,
  BossPhaseBridges,
  BossServiceRing,
  CalibrationStation,
  DamageVolume,
  DamageVolumeCoordinator,
  HeatWave,
  KillVolume,
  MolochPhase1,
  MolochPhase2,
  MolochPhase3,
  Player,
} from '@/entities';
import { BOSS_CONFIG } from '@/core/config';
import { useBossStore, useCheckpointStore, useSettingsStore, useStoryStore } from '@/core/store';
import { formatActionTokens } from '@/core/input';
import { t } from '@/core/i18n';
import { useEffect, useState } from 'react';
import {
  LevelAmbience,
  LevelDevBridge,
  LevelFloors,
  LevelFrequencySystems,
  LevelKit,
  LevelSign,
  LevelToolBridge,
} from '../levelFramework';
import { CityBackdrop } from '../../CityBackdrop';
import { LEVEL_BACKDROPS } from '@/core/config';
import { BalanceValve, TriggerVolume } from '@/entities';
import { EndingDirector } from '@/scene/EndingDirector';
import { AccessScene } from './AccessScene';
import { ArenaGate08 } from './ArenaGate08';
import { ClockSign } from '../ClockSign';
import {
  LEVEL_08,
  LEVEL_08_BALANCE_VALVE,
  LEVEL_08_CENTRAL,
  LEVEL_08_FLOORS,
  LEVEL_08_KILL_VOLUMES,
  LEVEL_08_KIT,
  LEVEL_08_LANDMARKS,
  LEVEL_08_PERIMETER,
  LEVEL_08_SIGNS,
  LEVEL_08_STATIONS,
  LEVEL_08_STORY_BEATS,
  LEVEL_08_TRIGGER_VOLUMES,
  SPAWN,
  SPAWN_PLAZA,
  SPAWN_PLAZA_YAW,
  SPAWN_YAW,
  accessRideSkipped,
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
  // E17 part 1: the access ride (plaza → arena) runs once per save; a save
  // that already rode it (or a dev boss-phase jump) boots straight at the
  // entry platform with the elevator deck parked at the top. Spawn mirrors
  // that (mount-time constants only — the ride latch never changes this).
  const [skipRide] = useState(accessRideSkipped);
  const [riding, setRiding] = useState(false);

  // Same third-person player camera (campaign pattern) — the ride conductor
  // owns the hand-over/hand-back when the ride plays, so only set it here
  // on the skip path.
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    if (skipRide) setCameraModeId('orbit-player');
  }, [setCameraModeId, skipRide]);

  // E17 part 2 — narrative registry (SPEC 10 §6, E09b machinery): declare
  // the level's closure beats on mount — the conductor re-seeds the engine
  // from the save so latched uniques never replay. Cleared on unmount.
  useEffect(() => {
    const story = useStoryStore.getState();
    story.setStoryLevel(LEVEL_08.id, LEVEL_08_STORY_BEATS);
    return () => useStoryStore.getState().setStoryLevel(null, []);
  }, []);

  const spawn = skipRide ? SPAWN : SPAWN_PLAZA;
  const spawnYaw = skipRide ? SPAWN_YAW : SPAWN_PLAZA_YAW;
  // Baseline checkpoint y uses the GROUND convention (respawn adds the
  // capsule-height offset): plaza floor -40 / entry platform top 0.1.
  const groundY = skipRide ? 0.1 : -40;

  // Armonía Cero (RF-072): once the boss is defeated the ring dance parks
  // ("los anillos se detienen alineados", SPEC 08 §4) — reactive select.
  const bossDefeated = useBossStore((s) => s.defeated);

  return (
    <>
      {/* Baseline respawn checkpoint (LevelSpawn semantics with the access
          scene's real ground height — the framework helper pins y: 0). */}
      <AccessSpawnBaseline level={LEVEL_08} position={spawn} groundY={groundY} yaw={spawnYaw} />
      {/* Storm-top ambience: thin cold fog + pale key + bronze core accent. */}
      <LevelAmbience ambience={LEVEL_08.ambience} />

      {/* City backdrop enclosure (issue #170): sky + horizon + ground. */}
      <CityBackdrop backdrop={LEVEL_BACKDROPS['level-08']} />

      {/* E17 part 1 — access scene: babel-dome envelope + obelisco portal +
          the ceremonial elevator ride into the arena. */}
      <AccessScene
        skip={skipRide}
        riding={riding}
        onDepart={() => setRiding(true)}
        onArrived={() => setRiding(false)}
      />

      {/* Entry platform + radial bridge slabs. */}
      <LevelFloors slabs={LEVEL_08_FLOORS} />
      {/* Graybox arena: central platform cylinder + perimeter drum. */}
      <Arena08 />

      {/* THE BOSS: core + 4 walkable ring carriers (SPEC 08 §6 annular
          kinematic carriers — carry + collision) + the Phase-1 beat:
          pendulum emitters, ring regulators, service ring, phase bridges. */}
      <BossMoloch position={[0, 0, 0]} />
      <BossMolochRings spinning={!bossDefeated} />
      <BossServiceRing />
      <MolochPhase1 />
      {/* F2 beat (RF-071): ring-tilt conductor + core lasers (real
          occlusion) + ring-riding watchers + secondary regulators/coils.
          Self-gated on `bossStore.phase === 'phase-2'`. */}
      <MolochPhase2 />
      {/* F3 beat (RF-072/RF-073): heartbeat inverted-gravity pulses, the 2 s
          chaotic absorb window, the marked absorb→invert→project sequence at
          st-n8-02 and the Armonía Cero victory. Self-gated on phase-3. */}
      <MolochPhase3 />
      <BossPhaseBridges />
      {/* F1 attacks: jumpable heat-wave rings + perimeter steam vents. */}
      <HeatWave />
      <SteamVents />

      <LevelFrequencySystems />
      <DamageVolumeCoordinator />

      {/* Calibration Stations: entry + central platform (F3 node spot). */}
      {LEVEL_08_STATIONS.map((station) => (
        <CalibrationStation key={station.id} {...station} />
      ))}

      {/* Issue #112 — the FINAL Balance Valve (decision 8) + the arena gate:
          the valve (armed on mount, entry platform) gates the fight. The
          closed gate blocks the radial bridge and keeps the boss idle until
          the decision is confirmed; the confirm opens it and engages. */}
      <BalanceValve {...LEVEL_08_BALANCE_VALVE} />
      <ArenaGate08 />

      {/* Kill volumes: the annular cloud-sea fall catcher. */}
      {LEVEL_08_KILL_VOLUMES.map((volume) => (
        <KillVolume key={volume.id} {...volume} />
      ))}

      {/* Diegetic hint plates (cota + ring warning). */}
      {LEVEL_08_SIGNS.map((sign, index) => (
        <LevelSign key={index} {...sign} text={formatActionTokens(t(sign.text))} />
      ))}
      {/* Ten-Hour Clock face (issue #134 decision A) — cycle companion of the spawn cota. */}
      <ClockSign hour={LEVEL_08.clockHour} position={ [-3.8, 0.9, 33] } rotationY={ Math.PI / 2 } />

      {/* E17 part 2 — narrative channels (SPEC 10 §2): Vance's arena screen
          on a perimeter post + Clara's voice tube on the entry platform
          (registered prop assets + a simple graybox bracket post). */}
      <LevelKit pieces={LEVEL_08_KIT} />
      <TubeBracketPost />

      {/* Closure-beat zones (Clara's pre-F3 central-platform guidance). */}
      {LEVEL_08_TRIGGER_VOLUMES.map((volume) => (
        <TriggerVolume key={volume.id} id={volume.id} position={volume.position} size={volume.size} />
      ))}

      {/* Dev-only traversal aid: window.__tpLandmark(name). */}
      <LevelDevBridge landmarks={LEVEL_08_LANDMARKS} />
      {/* Dev-only tool bridges: __fillSlot / __setMode / __toolState / __die. */}
      <LevelToolBridge />

      {/* E17 part 3 — RF-043 ending engine: at `boss:defeated` resolves the
          decision sequence and hands off to the registered ending scene
          (registry slots land in part 4). */}
      <EndingDirector />

      <Player position={spawn} yaw={spawnYaw} />
    </>
  );
}

/** Access-scene variant of `LevelSpawn`: gameplay camera mode + session
    baseline respawn checkpoint, with the snapshot at the REAL ground
    height (plaza -40 / entry 0.1) instead of the framework's y: 0 pin. */
function AccessSpawnBaseline({
  level,
  position,
  groundY,
  yaw,
}: {
  level: typeof LEVEL_08;
  position: readonly [number, number, number];
  groundY: number;
  yaw: number;
}) {
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    useCheckpointStore.getState().capture({
      levelId: level.id,
      stationId: null,
      position: { x: position[0], y: groundY, z: position[2] },
      yaw,
    });
    // Camera mode is owned by the ride conductor on the ride path.
    if (accessRideSkipped()) setCameraModeId('orbit-player');
  }, [level, position, groundY, yaw, setCameraModeId]);
  return null;
}

/** Simple graybox bracket post under Clara's voice tube (LEVEL_08_KIT
    mounts the prop at its top; static mesh + thin fixed collider so the
    tube anchor reads as mounted, not floating — no new assets). */
function TubeBracketPost() {
  return (
    <RigidBody type="fixed" colliders={false}>
      <CylinderCollider args={[0.6, 0.07]} position={[3.4, 0.6, 36.9]} />
      <mesh position={[3.4, 0.6, 36.9]} castShadow receiveShadow>
        <cylinderGeometry args={[0.07, 0.07, 1.2, 10]} />
        <meshStandardMaterial color="#4a4034" roughness={0.85} metalness={0.3} />
      </mesh>
    </RigidBody>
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

/** Perimeter steam vents (SPEC 08 §2): 4 valves on ring D's outer edge, 2
    active at a time (opposite pairs alternate on the 5 s cycle via staggered
    hazard-cycle phases), Ø1 m columns, damage 20/s (steam-jet source).
    Phase-gated (reactive select — flips only on a phase change). */
function SteamVents() {
  const phase = useBossStore((s) => s.phase);
  if (phase !== 'phase-1') return null;
  const steam = BOSS_CONFIG.phase1.steam;
  const halfS = steam.cyclePeriodS / 2;
  const jets = [0, 90, 180, 270].map((deg) => {
    const rad = (deg * Math.PI) / 180;
    return {
      id: `boss.steam-${deg}`,
      position: [
        Math.cos(rad) * steam.radiusM,
        steam.baseYM + steam.jetHeightM / 2,
        Math.sin(rad) * steam.radiusM,
      ] as [number, number, number],
      // Opposite pairs alternate: 0/90° ON first, 180/270° next.
      cycle: { periodS: steam.cyclePeriodS, onDurationS: steam.activeS, phaseS: deg < 180 ? 0 : halfS },
    };
  });
  return (
    <>
      {jets.map((jet) => (
        <DamageVolume
          key={jet.id}
          id={jet.id}
          kind="steam-jet"
          shape="box"
          size={[steam.jetDiameterM, steam.jetHeightM, steam.jetDiameterM]}
          position={jet.position}
          cycle={jet.cycle}
        />
      ))}
    </>
  );
}
