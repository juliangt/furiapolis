import { useEffect } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { BlenderAsset } from '@/assets-pipeline';
import { GravityZone } from '@/scene/GravityZone';
import {
  BalanceValve,
  CalibrationStation,
  DamageVolumeCoordinator,
  KillVolume,
  Player,
  TriggerVolume,
} from '@/entities';
import { formatActionTokens } from '@/core/input';
import { t } from '@/core/i18n';
import { gameEvents } from '@/core/events';
import { useCheckpointStore } from '@/core/store/checkpointStore';
import { useSaveStore } from '@/core/store/saveStore';
import {
  LevelAmbience,
  LevelDecoration,
  LevelDevBridge,
  LevelFloors,
  LevelFrequencySystems,
  LevelSign,
  LevelSpawn,
  LevelToolBridge,
} from '../levelFramework';
import { CityBackdrop } from '../../CityBackdrop';
import { LEVEL_BACKDROPS } from '@/core/config';
import { GravityCourse07 } from './GravityCourse07';
import { LevelExit07 } from './LevelExit07';
import { PuzzleBridge07 } from './PuzzleBridge07';
import { TowerSpine07 } from './TowerSpine07';
import { VargaLab07 } from './VargaLab07';
import { ClockSign } from '../ClockSign';
import {
  LEVEL_07,
  LEVEL_07_BALANCE_VALVE,
  LEVEL_07_CHECKPOINTS,
  LEVEL_07_DECORATION,
  LEVEL_07_FLOORS,
  LEVEL_07_GRAVITY_ZONES,
  LEVEL_07_KILL_VOLUMES,
  LEVEL_07_LANDMARKS,
  LEVEL_07_PUZ07_A,
  LEVEL_07_PUZ07_B,
  LEVEL_07_SIGNS,
  LEVEL_07_STATIONS,
  PUZ07_C_PUZZLE_ID,
  LEVEL_07_WALLS,
  LEVEL_07_WALKWAY,
  PUZ07_C_TRIGGER_ID,
  SPAWN,
  SPAWN_YAW,
} from './level-07.data';

/**
 * LEVEL 07 entry — "La Torre Barolo-Rotwang" (SPEC 09 §N7, E15 part 6 /
 * issue #16).
 *
 * THIN composition per the level framework pattern: the 100 m tower ascent
 * around the parts 1–5 mechanics — the PUZ-07-A/B gravity course (entry),
 * the helicoidal stair + crystal walkway vertigo spine, the PUZ-07-C swarm
 * coil corridor and Varga's lab (PUZ-07-D, non-combat confrontation with
 * per-step Watcher setbacks). The specimen stations st-n7-01/st-n7-02 and
 * the measured fall-cost checkpoints split every stretch. Válvula #7 in the
 * lab closes the level (decision 7 → `level:completed` via LevelExit07;
 * N8 pending — end of the demo manifest).
 *
 * Reached via the campaign flow (N6's Válvula advances through the
 * manifest) or the dev `?level=level-07` bridge (main.tsx).
 */

/** Emissive checkpoint plate (no collider) — pads read at a glance. */
function PadMarker({ position, stationId }: { position: [number, number, number]; stationId: string }) {
  const isStation = stationId.startsWith('st-');
  const color = isStation ? '#e8a94f' : '#3fb8af';
  return (
    <mesh position={[position[0], position[1] + 0.02, position[2]]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[1.8, 1.8]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.9} />
    </mesh>
  );
}

/** PUZ-07-C latch: crossing the lab door closes the coil stretch (the real
    `puzzle:solved` path — persisted + announced). */
function usePuz07CLatch() {
  useEffect(() => {
    const off = gameEvents.on('trigger:entered', ({ id }) => {
      if (id !== PUZ07_C_TRIGGER_ID) return;
      useSaveStore.getState().markPuzzleSolved(PUZ07_C_PUZZLE_ID);
    });
    return off;
  }, []);
}

/** Captures checkpoint snapshots (+ PUZ-07-A/B latches) from trigger events. */
function CheckpointRecorder() {
  useEffect(() => {
    const off = gameEvents.on('trigger:entered', ({ id }) => {
      const cp = LEVEL_07_CHECKPOINTS.find((c) => c.triggerId === id);
      if (!cp) return;
      if (cp.latch === LEVEL_07_PUZ07_A || cp.latch === LEVEL_07_PUZ07_B) {
        useSaveStore.getState().markPuzzleSolved(cp.latch);
      }
      useCheckpointStore.getState().capture({
        levelId: LEVEL_07.id,
        stationId: cp.stationId,
        position: { x: cp.position[0], y: cp.position[1], z: cp.position[2] },
        yaw: SPAWN_YAW,
      });
    });
    return off;
  }, []);
  return null;
}

export function Level07() {
  // PUZ-07-C latch (lab-door trigger) — bus-driven, VargaLab07 helper.
  usePuz07CLatch();

  return (
    <>
      <LevelSpawn level={LEVEL_07} position={SPAWN} />
      {/* Tower ambience: dense vertigo fog + one shadowed key + spot pools. */}
      <LevelAmbience ambience={LEVEL_07.ambience} />

      {/* City backdrop enclosure (issue #170): sky + horizon + ground. */}
      <CityBackdrop backdrop={LEVEL_BACKDROPS['level-07']} />

      {/* Course + spine platforms, treads and walkway decks (one slab list,
          pure math-derived). */}
      <LevelFloors slabs={LEVEL_07_FLOORS} />
      {/* Lab enclosure + corridor divider walls. */}
      <Walls07 />

      {/* PUZ-07-B inverted walkway: overhead visuals + ceiling collider. */}
      <GravityCourse07 />
      <InvertedWalkwayCollider />

      {/* Vertigo spine: stair/walkway/coil Blender modules + fog sheets. */}
      <TowerSpine07 />

      {/*
       * HITO-02 shell (issue #131, RF-086): the REAL Barolo-Rotwang tower
       * (100 m: oven base, geared shaft, copper dome + amber beacon)
       * anchored off the vertigo course as the level's skyline — visible
       * from the course hops and, especially, from the top platform/lab
       * shell (y ~32) looking out over the fog. Registry collider 'none'
       * (pure backdrop — the course platforms own the physics); mounted
       * raw (single placement, no kit batching need).
       */}
      <BlenderAsset
        asset="landmark.barolo-rotwang"
        position={[-40, -20, -150]}
        rotation-y={0.6}
        castShadow={false}
        receiveShadow={false}
      />

      {/* Ten-Hour Clock face (issue #134 decision A) — at the base cota
          plate: the cycle's last stretch reads while ascending. */}
      <ClockSign hour={LEVEL_07.clockHour} position={[-2.5, 0.8, -3.4]} />

      {/* Instanced decoration (RF-123): light shafts over the puzzle areas. */}
      <LevelDecoration runs={LEVEL_07_DECORATION} />

      {/* Diapasón frame pipeline (targeting/absorb/inject/invert/pulse). */}
      <LevelFrequencySystems />

      {/* PUZ-07-C corridor machinery + PUZ-07-D lab: emitters, rods, the 4
          Enjambres, relays, setback watchers, Varga + the story conductor. */}
      <VargaLab07 />

      {/* Gravity zones: course columns + descent + walkway hop gaps. */}
      {LEVEL_07_GRAVITY_ZONES.map((zone) => (
        <GravityZone07 key={zone.id} {...zone} />
      ))}

      {/* Válvula #7 (SPEC 09 §N7 exit): armed by PUZ-07-D; decision 7. */}
      <BalanceValve {...LEVEL_07_BALANCE_VALVE} />
      {/* Level exit: decision 7 confirmation emits `level:completed`. */}
      <LevelExit07 />

      <DamageVolumeCoordinator />

      {/* Calibration Stations: tower base + lab. */}
      {LEVEL_07_STATIONS.map((station) => (
        <CalibrationStation key={station.id} {...station} />
      ))}

      {/* Checkpoint trigger volumes (+ their emissive pads + cota plates). */}
      {LEVEL_07_CHECKPOINTS.map((cp) => (
        <TriggerVolume
          key={cp.triggerId}
          id={cp.triggerId}
          position={[cp.position[0], cp.position[1] + 0.6, cp.position[2]]}
          size={[1.8, 1.2, 1.8]}
        />
      ))}
      {LEVEL_07_CHECKPOINTS.map((cp) => (
        <PadMarker key={`pad-${cp.stationId}`} position={cp.position} stationId={cp.stationId} />
      ))}
      {LEVEL_07_CHECKPOINTS.filter((cp) => cp.signKey && cp.signPosition).map((cp) => (
        <LevelSign
          key={`sign-${cp.stationId}`}
          text={formatActionTokens(t(cp.signKey!))}
          position={cp.signPosition!}
          rotationY={cp.signRotY ?? 0}
        />
      ))}
      <CheckpointRecorder />

      {/* PUZ-07-C latch zone at the lab door. */}
      <TriggerVolume id={PUZ07_C_TRIGGER_ID} position={[32.5, 33.3, 0]} size={[2.5, 3, 5]} />

      {/* Kill volumes: course + tower (every fall → nearest checkpoint). */}
      {LEVEL_07_KILL_VOLUMES.map((volume) => (
        <KillVolume key={volume.id} {...volume} />
      ))}

      {/* Diegetic hint plates (cota plates ride with checkpoints above). */}
      {LEVEL_07_SIGNS.map((sign, index) => (
        <LevelSign key={index} {...sign} text={formatActionTokens(t(sign.text))} />
      ))}

      {/* Dev-only traversal aid: window.__tpLandmark(name). */}
      <LevelDevBridge landmarks={LEVEL_07_LANDMARKS} />
      {/* Dev-only tool bridges: __fillSlot / __setMode / __toolState / __die. */}
      <LevelToolBridge />
      {/* Dev-only puzzle bridges: __tpY / __fall / __relay / __valve07 / … */}
      <PuzzleBridge07 />

      <Player position={SPAWN} yaw={SPAWN_YAW} />
    </>
  );
}

/** Lab + corridor walls (data → fixed colliders, invisible graybox). */
function Walls07() {
  return (
    <RigidBody type="fixed" colliders={false}>
      {LEVEL_07_WALLS.map((wall, i) => (
        <CuboidCollider
          key={`wall-${i}`}
          args={[wall.size[0] / 2, wall.size[1] / 2, wall.size[2] / 2]}
          position={wall.position}
        />
      ))}
    </RigidBody>
  );
}

/** PUZ-07-B inverted walkway ceiling collider (visuals in GravityCourse07). */
function InvertedWalkwayCollider() {
  const w = LEVEL_07_WALKWAY;
  return (
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider
        args={[(w.x1 - w.x0) / 2, w.thickness / 2, 2.4]}
        position={[(w.x0 + w.x1) / 2, w.bottomY + w.thickness / 2, 0]}
      />
    </RigidBody>
  );
}

/** Gravity zone from the level data (scene component, data → system). */
function GravityZone07(zone: (typeof LEVEL_07_GRAVITY_ZONES)[number]) {
  return (
    <GravityZone
      id={zone.id}
      position={zone.position}
      size={zone.size}
      scale={zone.scale}
      inverted={zone.inverted}
      priority={zone.priority}
    />
  );
}
