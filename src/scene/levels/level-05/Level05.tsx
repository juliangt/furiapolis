import { useEffect } from 'react';
import {
  BalanceValve,
  CalibrationStation,
  DetectionOccluder,
  DamageVolumeCoordinator,
  KillVolume,
  Player,
  TriggerVolume,
} from '@/entities';
import { useSettingsStore, useSaveStore, useStoryStore } from '@/core/store';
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
import { ShadowCaster } from '@/scene/ShadowCaster';
import { formatActionTokens } from '@/core/input';
import { t } from '@/core/i18n';
import { ClockSign } from '../ClockSign';
import {
  LEVEL_05,
  LEVEL_05_BALANCE_VALVE,
  LEVEL_05_DECORATION,
  LEVEL_05_FLOORS,
  LEVEL_05_KILL_VOLUMES,
  LEVEL_05_KIT,
  LEVEL_05_LANDMARKS,
  LEVEL_05_OCCLUDERS,
  LEVEL_05_REFLECTORS,
  LEVEL_05_REFLECTOR_FREQUENCIES,
  LEVEL_05_REFLECTOR_SHADOW_YAW,
  LEVEL_05_SIGNS,
  LEVEL_05_STATIONS,
  LEVEL_05_STORY_BEATS,
  LEVEL_05_TRIGGER_VOLUMES,
  LEVEL_05_TRAM_FLOORS,
  SPAWN,
} from './level-05.data';
import { Garrison05 } from './Garrison05';
import { Puzzle05A } from './Puzzle05A';
import { Puzzle05B } from './Puzzle05B';
import { Puzzle05C } from './Puzzle05C';
import { LevelExit05 } from './LevelExit05';

/**
 * LEVEL 05 entry — "Las Galerías de la Avenida Colosal" (SPEC 09 N5, E13
 * part 3 / issue #14).
 *
 * THIN composition per the level framework pattern: the FIRST COLOSAL
 * stratum level — an open monumental Art Déco avenue (west mouth →
 * communications station east) with THREE SURVEILLANCE ZONES. Each zone =
 * one reflector parked aiming across the avenue (the crossing lane lit) +
 * one mid-avenue kiosk casting a REAL shadow pocket + one watcher crossing
 * the middle. The designed shadow corridors and the intended PUZ-05-A route
 * are documented in `level-05.data.ts` (the governance receivers + latch
 * mount with the puzzle). E13 part 6: the Balanza-rounded garrison
 * (`Garrison05`), the exit Válvula #5 console and the slot-3 interlude
 * (core/systems/interlude.ts) complete the campaign layer.
 *
 * The reflectors' live foci feed every watcher's condition 3 via the E13
 * reflector registry — geometry between a reflector and the player (the
 * kiosks, the façades) breaks detection: the level's core mechanic works
 * from this layout commit on. PUZ-05-B's two puzzle turrets render with the
 * puzzle; `Garrison05` adds the Balanza-surviving ambient mounts.
 *
 * Landmarks (issue #131): `landmark.kavanagh-moloch` rises over the north
 * skyline and `landmark.molino-aereo` sits by the west mouth as the
 * interlude composition point (see level-05.data).
 *
 * Reached via the campaign flow (N4's Válvula advances through the manifest)
 * or the dev `?level=level-05` bridge (main.tsx).
 */

export function Level05() {
  // Open-air scene: same third-person player camera (campaign pattern).
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // RF-087 physical restore: a save carrying the PUZ-05-A latch mounts the
  // rotors parked at their SHADOW yaw — the reloaded avenue keeps its
  // shadow corridor open (mount-time constant read, one-shot, no state).
  const puzzleALatched = useSaveStore
    .getState()
    .puzzlesSolved.includes('PUZ-05-A');

  // Narrative registry (issue #125, SPEC 10 §6): declare the level's beats on
  // mount — the conductor re-seeds the engine from the save so latched
  // uniques never replay. Cleared on unmount (same contract as N1/N2).
  useEffect(() => {
    useStoryStore.getState().setStoryLevel(LEVEL_05.id, LEVEL_05_STORY_BEATS);
    return () => useStoryStore.getState().setStoryLevel(null, []);
  }, []);

  return (
    <>
      <LevelSpawn level={LEVEL_05} position={SPAWN} />
      {/* Colosal night: thin fog + cold moon key (the avenue's ambient
          shadow structure) + sodium zone pools. */}
      <LevelAmbience ambience={LEVEL_05.ambience} />

      {/* City backdrop enclosure (issue #170): sky + horizon + ground. */}
      <CityBackdrop backdrop={LEVEL_BACKDROPS['level-05']} />

      {/* One level avenue slab (top 0.1) + the tram boarding dock/stairs. */}
      <LevelFloors slabs={[...LEVEL_05_FLOORS, ...LEVEL_05_TRAM_FLOORS]} />

      {/* Art Déco façade rows + colonnade + monumental lamps (pure data). */}
      <LevelKit pieces={LEVEL_05_KIT} />

      {/* Instanced decoration (RF-123): sidewalk lamp posts, light shafts. */}
      <LevelDecoration runs={LEVEL_05_DECORATION} />

      {/* Diapasón frame pipeline (targeting/absorb/inject/invert/pulse). */}
      <LevelFrequencySystems />

      {/* The three surveillance reflectors — REAL shadow-casting spotlights
          whose live foci feed watcher detection (E13 part 2). PUZ-05-A (E13
          part 4): each mounts its zone governance receiver (media injection
          rotates the rotor); a latched save starts them at the shadow yaw. */}
      {LEVEL_05_REFLECTORS.map((config) => (
        <ShadowCaster
          key={config.id}
          config={
            puzzleALatched
              ? { ...config, startYawRad: LEVEL_05_REFLECTOR_SHADOW_YAW[config.id] }
              : config
          }
          frequency={LEVEL_05_REFLECTOR_FREQUENCIES[config.id]}
        />
      ))}

      {/* Mid-avenue kiosks: static occluders that block detection rays AND
          cast the real shadows — the designed safe pockets. */}
      {LEVEL_05_OCCLUDERS.map((def) => (
        <DetectionOccluder key={def.id} {...def} />
      ))}

      {/* PUZ-05-A: alignment read + zone rings + free-order latch (RF-087).
          NOTE: the governance receivers mount THROUGH the ShadowCasters
          above — LEVEL_05_NODES mirrors them for the validator only. */}
      <Puzzle05A />

      {/* PUZ-05-B: the two LIVE puzzle turrets on the façade brackets (sweep,
          beam drain, absorbable motor) + the RF-087 pair latch. The third
          (ambient) mount renders with Garrison05 per the Balanza rounding. */}
      <Puzzle05B />

      {/* PUZ-05-C: the aerial tram ride carrier (west dock ↔ station at deck
          height), its governance pair on the boarding dock and the disembark
          trigger on the station platform. */}
      <Puzzle05C />

      {/* Garrison (SPEC 07 §5: Vigía ×4 / Torreta ×3 before the Balanza):
          E13 part 6 — the decision-4 rounding trims the watcher routes and
          the ambient turret mounts (the PUZ-05-B pair always mounts with
          the puzzle). */}
      <Garrison05 />

      {/* Válvula #5 (SPEC 09 §N5 exit): campaign Balance Valve at the
          station front; PUZ-05-C's latch arms it, the HUD overlay records
          decision 5. */}
      <BalanceValve {...LEVEL_05_BALANCE_VALVE} />
      {/* Level exit: decision 5 confirmation emits `level:completed`
          (issue #66 — same translation contract as N6/N7). */}
      <LevelExit05 />

      <DamageVolumeCoordinator />

      {/* Calibration Stations: boca de calle + before the station. */}
      {LEVEL_05_STATIONS.map((station) => (
        <CalibrationStation key={station.id} {...station} />
      ))}

      {/* Kill volume: the global fall catcher only. */}
      {LEVEL_05_KILL_VOLUMES.map((volume) => (
        <KillVolume key={volume.id} {...volume} />
      ))}

      {/* Diegetic depth/route plates. */}
      {LEVEL_05_SIGNS.map((sign, index) => (
        <LevelSign key={index} {...sign} text={formatActionTokens(t(sign.text))} />
      ))}
      {/* Ten-Hour Clock face (issue #134 decision A) — cycle companion of the spawn cota. */}
      <ClockSign hour={LEVEL_05.clockHour} position={ [1.8, 0.9, 6] } rotationY={ -Math.PI / 2 } />

      {/* Narrative zone trigger (issue #125): the Junta/reflectors beat fires
          on entering the zone-1 mouth volume (excludes the spawn). */}
      {LEVEL_05_TRIGGER_VOLUMES.map((volume) => (
        <TriggerVolume key={volume.id} id={volume.id} position={volume.position} size={volume.size} />
      ))}

      {/* Dev-only traversal aid: window.__tpLandmark(name). */}
      <LevelDevBridge landmarks={LEVEL_05_LANDMARKS} />
      {/* Dev-only tool bridges: __fillSlot / __setMode / __toolState / __die. */}
      <LevelToolBridge />

      <Player position={SPAWN} />
    </>
  );
}
