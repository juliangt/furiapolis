import { useEffect } from 'react';
import {
  CalibrationStation,
  DetectionOccluder,
  DamageVolumeCoordinator,
  KillVolume,
  Player,
  WatcherAutomaton,
} from '@/entities';
import { useSettingsStore, useSaveStore } from '@/core/store';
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
import { ShadowCaster } from '@/scene/ShadowCaster';
import { formatActionTokens } from '@/core/input';
import { t } from '@/core/i18n';
import {
  LEVEL_05,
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
  LEVEL_05_TRAM_FLOORS,
  LEVEL_05_WATCHER_ROUTES,
  SPAWN,
} from './level-05.data';
import { Puzzle05A } from './Puzzle05A';
import { Puzzle05B } from './Puzzle05B';
import { Puzzle05C } from './Puzzle05C';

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
 * mount with the puzzle).
 *
 * The reflectors' live foci feed every watcher's condition 3 via the E13
 * reflector registry — geometry between a reflector and the player (the
 * kiosks, the façades) breaks detection: the level's core mechanic works
 * from this layout commit on. PUZ-05-B turrets are data-only (their mounts
 * render with the puzzle); the exit Válvula #5 mounts with the garrison
 * task.
 *
 * Landmarks: `landmark.obelisco` (east perspective close) and
 * `landmark.kavanagh-moloch` (north skyline) are documented placeholders —
 * no assets yet (see level-05.data).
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

  return (
    <>
      <LevelSpawn level={LEVEL_05} position={SPAWN} />
      {/* Colosal night: thin fog + cold moon key (the avenue's ambient
          shadow structure) + sodium zone pools. */}
      <LevelAmbience ambience={LEVEL_05.ambience} />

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
          mount stays data-only ambient for now (station approach). */}
      <Puzzle05B />

      {/* PUZ-05-C: the aerial tram ride carrier (west dock ↔ station at deck
          height), its governance pair on the boarding dock and the disembark
          trigger on the station platform. */}
      <Puzzle05C />

      {/* Base garrison (SPEC 07 §5: Vigía ×4 before the Balanza): three
          avenue crossers + the long sidewalk beat. The Balanza rounding
          wires over these routes with the garrison task. */}
      {LEVEL_05_WATCHER_ROUTES.map((route) => (
        <WatcherAutomaton key={route.id} id={route.id} route={route} />
      ))}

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

      {/* Dev-only traversal aid: window.__tpLandmark(name). */}
      <LevelDevBridge landmarks={LEVEL_05_LANDMARKS} />
      {/* Dev-only tool bridges: __fillSlot / __setMode / __toolState / __die. */}
      <LevelToolBridge />

      <Player position={SPAWN} />
    </>
  );
}
