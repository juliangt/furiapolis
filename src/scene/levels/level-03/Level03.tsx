import { useEffect } from 'react';
import {
  BalanceValve,
  CalibrationStation,
  DamageVolumeCoordinator,
  FrequencyNode,
  KillVolume,
  Player,
  RailHound,
  TriggerVolume,
} from '@/entities';
import { MovingPlatform } from '@/scene/MovingPlatform';
import { PortRain } from '@/scene/PortRain';
import { useSettingsStore, useStoryStore } from '@/core/store';
import {
  LevelAmbience,
  LevelDecoration,
  LevelDevBridge,
  LevelFloors,
  LevelFrequencySystems,
  LevelKit,
  LevelSign,
  LevelSpawn,
  LevelToolBridge,
} from '../levelFramework';
import { CityBackdrop } from '../../CityBackdrop';
import { LEVEL_BACKDROPS } from '@/core/config';
import { ClockSign } from '../ClockSign';
import {
  LEVEL_03,
  LEVEL_03_DECORATION,
  LEVEL_03_FLOORS,
  LEVEL_03_GONDOLA,
  LEVEL_03_HOPS,
  LEVEL_03_HOUNDS,
  LEVEL_03_BALANCE_VALVE,
  LEVEL_03_KILL_VOLUMES,
  LEVEL_03_KIT,
  LEVEL_03_LANDMARKS,
  LEVEL_03_NODES,
  LEVEL_03_RAILS,
  LEVEL_03_SIGNS,
  LEVEL_03_STATIONS,
  LEVEL_03_STORY_BEATS,
  LEVEL_03_TRIGGER_VOLUMES,
  LEVEL_03_WATER_PLANES,
  SPAWN,
} from './level-03.data';
import { GondolaPuzzle } from './GondolaPuzzle';
import { GantryCranes } from './GantryCranes';
import { TimingHops } from './TimingHops';
import { ElectrifiedRail } from './ElectrifiedRail';
import { LevelExit03 } from './LevelExit03';
import { formatActionTokens } from '@/core/input';
import { t } from '@/core/i18n';

/**
 * LEVEL 03 entry — "Los Diques y el Puente Transbordador" (SPEC 09 N3, E11
 * part 2 / issue #12).
 *
 * THIN composition per the level framework pattern (see levelFramework.tsx
 * docstring): the FIRST EXTERIOR level — foggy portuario stratum (blue-grey
 * fog + sodium lamps from the manifest), an annular river kill volume around
 * muelle B (the island) and the TRANSBORDADOR gondola: a frequency-governed
 * MovingPlatform linear shuttle crossing muelle A ↔ muelle B (deck flush at
 * both extremes, 3 s dwell = legible boarding rhythm; falls respawn at the
 * checkpoint). PUZ-03-A (E11 part 5): the gondola slowdown is a LATCH
 * (`GondolaPuzzle`) — an accepted MEDIA injection solves it (RF-087
 * persistence); PUZ-03-B..D (cranes, container hops, rail hound) land in
 * later parts and mount their own components here.
 *
 * Reached via the campaign flow (N2's Válvula advances through the manifest)
 * or the dev `?level=level-03` bridge (main.tsx).
 */

export function Level03() {
  // Exterior scene: force the third-person player camera (campaign pattern,
  // same as Level02 via LevelSpawn).
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // Narrative registry (issue #125, SPEC 10 §6): declare the level's beats on
  // mount — the conductor re-seeds the engine from the save so latched
  // uniques never replay. Cleared on unmount (same contract as N1/N2).
  useEffect(() => {
    useStoryStore.getState().setStoryLevel(LEVEL_03.id, LEVEL_03_STORY_BEATS);
    return () => useStoryStore.getState().setStoryLevel(null, []);
  }, []);

  return (
    <>
      <LevelSpawn level={LEVEL_03} position={SPAWN} />
      {/* Portuario stratum: blue-grey FogExp2 + sodium accents (manifest). */}
      <LevelAmbience ambience={LEVEL_03.ambience} />

      {/* City backdrop enclosure (issue #170): sky + horizon + ground. */}
      <CityBackdrop backdrop={LEVEL_BACKDROPS['level-03']} />

      {/* Fixed physics floors (island + the four outer quays). */}
      <LevelFloors slabs={LEVEL_03_FLOORS} />

      {/* Kit graybox purely from data. */}
      <LevelKit pieces={LEVEL_03_KIT} />

      {/* Instanced decoration (RF-123): sodium lamp posts, rivets, shafts. */}
      <LevelDecoration runs={LEVEL_03_DECORATION} />

      {/* River water surface (visual only — kill volumes below carry death). */}
      {LEVEL_03_WATER_PLANES.map((plane, index) => (
        <mesh key={index} position={plane.position} rotation-x={-Math.PI / 2}>
          <planeGeometry args={plane.size} />
          <meshStandardMaterial color="#17242e" roughness={0.25} metalness={0.4} transparent opacity={0.9} />
        </mesh>
      ))}

      {/* Diapasón frame pipeline (targeting/absorb/inject/invert/pulse). */}
      <LevelFrequencySystems />

      {/* Gondola governance nodes (em.n3.barquilla / rx.n3.barquilla). */}
      {LEVEL_03_NODES.map((node) => (
        <FrequencyNode key={node.id} {...node} />
      ))}

      {/* TRANSBORDADOR: the frequency-governed ferry shuttle (muelle A ↔
          muelle B). Mounted BEFORE <Player> so its per-frame carry delta
          lands in the controller's same-frame displacement (same pattern as
          PUZ-02-A's pistons). */}
      <MovingPlatform
        config={{
          id: 'carrier.n3.barquilla',
          mode: 'linear',
          axis: 'z',
          origin: LEVEL_03_GONDOLA.origin,
          target: LEVEL_03_GONDOLA.target,
          size: LEVEL_03_GONDOLA.size,
          cruiseSpeed: LEVEL_03_GONDOLA.cruiseSpeed,
          accel: LEVEL_03_GONDOLA.accel,
          dwellS: LEVEL_03_GONDOLA.dwellS,
          initialDirection: LEVEL_03_GONDOLA.initialDirection,
          color: LEVEL_03_GONDOLA.color,
        }}
        frequency={{
          receiverId: LEVEL_03_GONDOLA.receiverId,
          slowSpeedScale: LEVEL_03_GONDOLA.slowSpeedScale,
        }}
      />
      {/* PUZ-03-A: the slowdown latch (solve = accepted MEDIA injection). */}
      <GondolaPuzzle />

      {/* PUZ-03-B: the 3 gantry cranes + suspended containers (island north
          strip). Mounted BEFORE <Player> so its carriers' per-frame carry
          deltas land in the same frame (same pattern as the gondola). */}
      <GantryCranes />

      {/* PUZ-03-C: the timing-hop lane over the north river (gated by the
          PUZ-03-B flag; Balanza platform-cycle re-times the rhythm) + its
          landing-window trigger on the north quay. Same mount order. */}
      <TimingHops />
      <TriggerVolume
        id={LEVEL_03_HOPS.solveTrigger.id}
        position={LEVEL_03_HOPS.solveTrigger.position}
        size={LEVEL_03_HOPS.solveTrigger.size}
      />

      {/* PUZ-03-D: the SABUESO DE RIEL on the north-quay rail (0 Hz brake
          section + inverted-phase switch) + its graybox track. Mounted BEFORE
          the damage coordinator so contact containment lands the same frame. */}
      {LEVEL_03_RAILS.map((rail, index) => (
        <group key={`rail-${index}`}>
          {[-0.72, 0.72].map((offset) => (
            <mesh
              key={offset}
              position={
                rail.axis === 'x'
                  ? [rail.position[0], rail.position[1], rail.position[2] + offset]
                  : [rail.position[0] + offset, rail.position[1], rail.position[2]]
              }
              rotation-x={rail.axis === 'x' ? 0 : Math.PI / 2}
            >
              <boxGeometry args={rail.axis === 'x' ? [rail.length, 0.12, 0.08] : [0.08, 0.12, rail.length]} />
              <meshStandardMaterial color="#6a7280" roughness={0.4} metalness={0.8} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Sabueso de Riel ×2 (SPEC 07 §5 / SPEC 09 §N3, issue #135): the
          tutorial hound (0 Hz + switch) + the un-divertable real threat. */}
      {LEVEL_03_HOUNDS.map((hound) => (
        <RailHound key={hound.id} id={hound.id} def={hound} />
      ))}
      {/* The live charge follows the hound: main strip live until the
          PUZ-03-D diversion, then the spur (see ElectrifiedRail). */}
      <ElectrifiedRail />
      {/* Electric discharge (hound contact + live rail strips) is applied
          by the single harmony coordinator (mounted AFTER the sources). */}
      <DamageVolumeCoordinator />

      {/* Calibration Stations (≥ 2 per level, SPEC 05 §2): muelle A + island. */}
      {LEVEL_03_STATIONS.map((station) => (
        <CalibrationStation key={station.id} {...station} />
      ))}

      {/* Válvula #3 (E11 part 10): the campaign-loop console at the galpón
          door — arms on the PUZ-03-D latch, opens the same 2-step Balance
          overlay, records decision 3. */}
      <BalanceValve {...LEVEL_03_BALANCE_VALVE} />
      {/* Level exit: decision 3 confirmation emits `level:completed`
          (issue #66 — same translation contract as N6/N7). */}
      <LevelExit03 />

      {/* Portuario rain (E11 part 10): one capped instanced draw following
          the player (SPEC 09 §N3 "lluvia fina"). */}
      <PortRain />

      {/* Kill volumes: the annular river + the global fall catcher. */}
      {LEVEL_03_KILL_VOLUMES.map((volume) => (
        <KillVolume key={volume.id} {...volume} />
      ))}

      {/* Diegetic depth/route plates. */}
      {LEVEL_03_SIGNS.map((sign, index) => (
        <LevelSign key={index} {...sign} text={formatActionTokens(t(sign.text))} />
      ))}
      {/* Ten-Hour Clock face (issue #134 decision A) — cycle companion of the spawn cota. */}
      <ClockSign hour={LEVEL_03.clockHour} position={ [-26, 0.9, 34] } rotationY={ -Math.PI / 2 } />

      {/* Narrative zone trigger (issue #125): the Turnos del Vapor beat fires
          on entering the muelle A walk volume (excludes the spawn). */}
      {LEVEL_03_TRIGGER_VOLUMES.map((volume) => (
        <TriggerVolume key={volume.id} id={volume.id} position={volume.position} size={volume.size} />
      ))}

      {/* Dev-only traversal aid: window.__tpLandmark(name). */}
      <LevelDevBridge landmarks={LEVEL_03_LANDMARKS} />
      {/* Dev-only tool bridges: __fillSlot / __setMode / __toolState / __die. */}
      <LevelToolBridge />

      <Player position={SPAWN} />
    </>
  );
}
