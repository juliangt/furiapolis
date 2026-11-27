import { useEffect } from 'react';
import {
  BalanceValve,
  CalibrationStation,
  DetectionOccluder,
  DamageVolumeCoordinator,
  FrequencyNode,
  KillVolume,
  Player,
  RailHound,
  TriggerVolume,
} from '@/entities';
import { useSettingsStore, useStoryStore } from '@/core/store';
import { WaterChamber, FloatingPlatform } from '@/scene/WaterChamber';
import { ChamberShell, Puzzle04A, WaterMarks } from './Puzzle04A';
import { ValveCrossing } from './ValveCrossing';
import { Puzzle04C } from './Puzzle04C';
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
import { formatActionTokens } from '@/core/input';
import { t } from '@/core/i18n';
import { ClockSign } from '../ClockSign';
import {
  LEVEL_04,
  LEVEL_04_BALANCE_VALVE,
  LEVEL_04_DECORATION,
  LEVEL_04_FLOORS,
  LEVEL_04_HOUND,
  LEVEL_04_KILL_VOLUMES,
  LEVEL_04_KIT,
  LEVEL_04_LANDMARKS,
  LEVEL_04_NODES,
  LEVEL_04_OCCLUDERS,
  LEVEL_04_PUZZLE_A,
  LEVEL_04_RAILS,
  LEVEL_04_SIGNS,
  LEVEL_04_STATIONS,
  LEVEL_04_STORY_BEATS,
  LEVEL_04_TRIGGER_VOLUMES,
  SPAWN,
} from './level-04.data';
import { Garrison04 } from './Garrison04';
import { LevelExit04 } from './LevelExit04';

/**
 * LEVEL 04 entry — "El Palacio de las Aguas y los Tanques" (SPEC 09 N4, E12
 * part 2 / issue #13).
 *
 * THIN composition per the level framework pattern: the first PORTUARIO
 * INTERIOR — sealed cast-iron enfilade (atrio → column galleries → tank
 * hall), thicker blue-grey fog than N3's open port. PUZ-04-A (E12 part 4):
 * the sealed LEVEL CHAMBER in the tank hall — one chamber + one pump
 * receiver, float up / drain down, two latched steps (RF-087), diegetic
 * water marks. PUZ-04-B..C land in later parts.
 *
 * Water rule (SPEC 09 §N4): water NEVER damages — no water kill volumes;
 * the only kill volume is the global fall catcher. HITO-04 (`landmark.
 * palacio-aguas`) is mounted as the real palace shell beyond the east
 * wall (issue #131 — see level-04.data).
 *
 * Reached via the campaign flow (N3's Válvula advances through the manifest)
 * or the dev `?level=level-04` bridge (main.tsx).
 */

export function Level04() {
  // Interior scene: force the third-person player camera (campaign pattern).
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // Narrative registry (issue #125, SPEC 10 §6): declare the level's beats on
  // mount — the conductor re-seeds the engine from the save so latched
  // uniques never replay. Cleared on unmount (same contract as N1/N2).
  useEffect(() => {
    useStoryStore.getState().setStoryLevel(LEVEL_04.id, LEVEL_04_STORY_BEATS);
    return () => useStoryStore.getState().setStoryLevel(null, []);
  }, []);

  return (
    <>
      <LevelSpawn level={LEVEL_04} position={SPAWN} />
      {/* Portuario interior: thicker blue-grey fog + sodium/teal accents. */}
      <LevelAmbience ambience={LEVEL_04.ambience} />

      {/* City backdrop enclosure (issue #170): sky + horizon + ground. */}
      <CityBackdrop backdrop={LEVEL_BACKDROPS['level-04']} />

      {/* Fixed physics floor: one slab under the whole palace. */}
      <LevelFloors slabs={LEVEL_04_FLOORS} />

      {/* Kit graybox purely from data (perimeter, dividers, column maze). */}
      <LevelKit pieces={LEVEL_04_KIT} />

      {/* Instanced decoration (RF-123): lamp posts, rivets, light shafts. */}
      <LevelDecoration runs={LEVEL_04_DECORATION} />

      {/* Diapasón frame pipeline (targeting/absorb/inject/invert/pulse). */}
      <LevelFrequencySystems />

      {/* PUZ-04-A pump governance pair (em.n4.bomba hall-side, rx.n4.bomba
          INSIDE the tank — both directions operable from the drained floor). */}
      {LEVEL_04_NODES.map((node) => (
        <FrequencyNode key={node.id} {...node} />
      ))}

      {/* PUZ-04-A: sealed chamber + floating deck (mounted BEFORE <Player> so
          the deck's per-frame carry delta lands in the same frame), its cast
          -iron shell with the three carved openings, the diegetic water
          marks, the latch logic and its two zone triggers. */}
      <ChamberShell />
      <WaterChamber
        id={LEVEL_04_PUZZLE_A.chamber.id}
        center={LEVEL_04_PUZZLE_A.chamber.center}
        size={LEVEL_04_PUZZLE_A.chamber.size}
        minLevel={LEVEL_04_PUZZLE_A.chamber.minLevel}
        maxLevel={LEVEL_04_PUZZLE_A.chamber.maxLevel}
        receiverId={LEVEL_04_PUZZLE_A.receiverId}
      >
        <FloatingPlatform
          id={LEVEL_04_PUZZLE_A.float.id}
          position={LEVEL_04_PUZZLE_A.float.position}
          size={LEVEL_04_PUZZLE_A.float.size}
        />
      </WaterChamber>
      <WaterMarks />
      <Puzzle04A />

      {/* PUZ-04-B: the valve crossing in the south lane — 3 stations in
          order, kind failure (alarm + partial reset, NEVER death). */}
      <ValveCrossing />

      {/* PUZ-04-C stage: door gates (static occluders), the steam columns +
          reloj markers + traversal solve latch. The WATCHERS mount through
          the balance-driven garrison below (same foci, same routes). */}
      {LEVEL_04_OCCLUDERS.map((def) => (
        <DetectionOccluder key={def.id} {...def} />
      ))}
      <Puzzle04C />

      {/* Balance-driven garrison (SPEC 07 §5/§6): 1–2 intro Watchers (the
          2 gallery routes above) + the turret SUPPORT (0–1 mounts, behavior
          = E13). The hound below is not balance-gated. */}
      <Garrison04 />

      {/* Interior SABUESO DE RIEL (consolidates the 0 Hz treatment — no
          switch): graybox service rail along the tank hall's south wall +
          the hound + the damage coordinator (its contact discharge AND the
          watchers' cone drain flow through the single harmony source). */}
      {LEVEL_04_RAILS.map((rail, index) => (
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
      <RailHound id={LEVEL_04_HOUND.id} def={LEVEL_04_HOUND} />
      <DamageVolumeCoordinator />
      {/* PUZ-04-A/B/C zone triggers + the narrative Vance zone (issue #125:
          his express-elevator offer fires at the atrium's north doorway). */}
      {LEVEL_04_TRIGGER_VOLUMES.map((volume) => (
        <TriggerVolume key={volume.id} id={volume.id} position={volume.position} size={volume.size} />
      ))}

      {/* Calibration Stations (≥ 2 per level, SPEC 05 §2): atrio + tank hall. */}
      {LEVEL_04_STATIONS.map((station) => (
        <CalibrationStation key={station.id} {...station} />
      ))}

      {/* Kill volume: the global fall catcher only (water never damages). */}
      {LEVEL_04_KILL_VOLUMES.map((volume) => (
        <KillVolume key={volume.id} {...volume} />
      ))}

      {/* LEVEL EXIT — Válvula #4 (Balance Valve, decision 4): arms on the
          PUZ-04-B latch; the 2-step decision overlay advances the campaign
          through the manifest (same contract as N1..N3). */}
      <BalanceValve {...LEVEL_04_BALANCE_VALVE} />
      {/* Level exit: decision 4 confirmation emits `level:completed`
          (issue #66 — same translation contract as N6/N7). */}
      <LevelExit04 />

      {/* Diegetic depth/route plates. */}
      {LEVEL_04_SIGNS.map((sign, index) => (
        <LevelSign key={index} {...sign} text={formatActionTokens(t(sign.text))} />
      ))}
      {/* Ten-Hour Clock face (issue #134 decision A) — cycle companion of the spawn cota. */}
      <ClockSign hour={LEVEL_04.clockHour} position={ [2.2, 0.9, 8] } rotationY={ -Math.PI / 2 } />

      {/* Dev-only traversal aid: window.__tpLandmark(name). */}
      <LevelDevBridge landmarks={LEVEL_04_LANDMARKS} />
      {/* Dev-only tool bridges: __fillSlot / __setMode / __toolState / __die. */}
      <LevelToolBridge />

      <Player position={SPAWN} />
    </>
  );
}
