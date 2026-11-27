import { useEffect } from 'react';
import {
  BalanceValve,
  CalibrationStation,
  DamageVolumeCoordinator,
  KillVolume,
  Player,
  TriggerVolume,
} from '@/entities';
import { useSettingsStore, useStoryStore } from '@/core/store';
import { formatActionTokens } from '@/core/input';
import { t } from '@/core/i18n';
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
import { Auditorium } from './Auditorium';
import { BoxPuzzle06 } from './BoxPuzzle06';
import { ChainPuzzle06 } from './ChainPuzzle06';
import { DualGate06 } from './DualGate06';
import { Garrison06 } from './Garrison06';
import { LevelExit06 } from './LevelExit06';
import { PuzzleBridge06 } from './PuzzleBridge06';
import { Stage06 } from './Stage06';
import { ClockSign } from '../ClockSign';
import {
  LEVEL_06,
  LEVEL_06_BALANCE_VALVE,
  LEVEL_06_DECORATION,
  LEVEL_06_FLOORS,
  LEVEL_06_KILL_VOLUMES,
  LEVEL_06_KIT,
  LEVEL_06_LANDMARKS,
  LEVEL_06_SIGNS,
  LEVEL_06_STATIONS,
  LEVEL_06_STORY_BEATS,
  LEVEL_06_TRIGGER_VOLUMES,
  SPAWN,
} from './level-06.data';

/**
 * LEVEL 06 entry — "El Teatro Colón Mecánico" (SPEC 09 §N6, E14 part 5 /
 * issue #15).
 *
 * THIN composition per the level framework pattern: the colossal mechanical
 * auditorium (graybox + Art Déco colonnade; the HITO-07 coliseum shell
 * rises beyond the north wall, issue #131) built
 * around the parts 1–4 mechanics — the PUZ-06-A resonance chain with its
 * conduit order hints, the PUZ-06-B desynced mobile boxes up to the
 * rotating stage (chained to the chain latch) and the PUZ-06-C dual-band
 * double gate blocking the west alcove. The gentle garrison (Vigía ×2 +
 * Torreta ×1, Balanza-rounded by decision 5) patrols BETWEEN the puzzle
 * areas; Válvula #6 in the alcove closes the level (decision 6 →
 * `level:completed` via LevelExit06; N7 pending).
 *
 * Reached via the campaign flow (N5's Válvula advances through the
 * manifest) or the dev `?level=level-06` bridge (main.tsx).
 */
export function Level06() {
  // Interior scene: same third-person player camera (campaign pattern).
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // Narrative registry (issue #125, SPEC 10 §6): declare the level's beats on
  // mount — the conductor re-seeds the engine from the save so latched
  // uniques never replay. Cleared on unmount (same contract as N1/N2).
  useEffect(() => {
    useStoryStore.getState().setStoryLevel(LEVEL_06.id, LEVEL_06_STORY_BEATS);
    return () => useStoryStore.getState().setStoryLevel(null, []);
  }, []);

  return (
    <>
      <LevelSpawn level={LEVEL_06} position={SPAWN} />
      {/* Auditorium ambience: thin plum fog + warm brass key (cívico
          interior, one shadowed key) + spot pools per puzzle area. */}
      <LevelAmbience ambience={LEVEL_06.ambience} />

      {/* City backdrop enclosure (issue #170): sky + horizon + ground. */}
      <CityBackdrop backdrop={LEVEL_BACKDROPS['level-06']} />

      {/* Auditorium slab + west valve alcove slab. */}
      <LevelFloors slabs={LEVEL_06_FLOORS} />
      {/* Perimeter walls (west doorway gap for the dual gate + alcove). */}
      <Auditorium />

      {/* Art Déco colonnade + monumental lamps (pure data, batched). */}
      <LevelKit pieces={LEVEL_06_KIT} />

      {/* Instanced decoration (RF-123): lamp posts, light shafts. */}
      <LevelDecoration runs={LEVEL_06_DECORATION} />

      {/* Diapasón frame pipeline (targeting/absorb/inject/invert/pulse). */}
      <LevelFrequencySystems />

      {/* PUZ-06-A: resonator arc + chain conductor (Balanza-scaled window)
          + conduits (the Vision/ear order hint). Latches the stage free. */}
      <ChainPuzzle06 />

      {/* The rotating stage (angular carry) — spins once PUZ-06-A latches. */}
      <Stage06 />

      {/* PUZ-06-B: the three desynced palcos móviles (media-parked) + the
          stage-top traversal latch. */}
      <BoxPuzzle06 />

      {/* PUZ-06-C: the dual-band double gate on the west doorway (the
          level's exit latch — arms Válvula #6). */}
      <DualGate06 />

      {/* Garrison (SPEC 09 §N6: Vigía ×2 + Torreta ×1): Balanza rounding by
          decision 5 + the static lane foci + the safe-pocket occluders. */}
      <Garrison06 />

      {/* Válvula #6 (SPEC 09 §N6 exit): campaign Balance Valve in the west
          alcove; PUZ-06-C's latch arms it, the HUD overlay records
          decision 6. */}
      <BalanceValve {...LEVEL_06_BALANCE_VALVE} />
      {/* Level exit: decision 6 confirmation emits `level:completed`. */}
      <LevelExit06 />

      <DamageVolumeCoordinator />

      {/* Calibration Stations: hall + boca de escenario. */}
      {LEVEL_06_STATIONS.map((station) => (
        <CalibrationStation key={station.id} {...station} />
      ))}

      {/* Kill volume: the global fall catcher only. */}
      {LEVEL_06_KILL_VOLUMES.map((volume) => (
        <KillVolume key={volume.id} {...volume} />
      ))}

      {/* Diegetic hint/depth plates. */}
      {LEVEL_06_SIGNS.map((sign, index) => (
        <LevelSign key={index} {...sign} text={formatActionTokens(t(sign.text))} />
      ))}
      {/* Ten-Hour Clock face (issue #134 decision A) — cycle companion of the spawn cota. */}
      <ClockSign hour={LEVEL_06.clockHour} position={ [-23.8, 0.9, 9] } rotationY={ Math.PI / 2 } />

      {/* Narrative zone trigger (issue #125): Clara's teatro beat fires on
          the chain-arc approach volume (excludes the spawn). */}
      {LEVEL_06_TRIGGER_VOLUMES.map((volume) => (
        <TriggerVolume key={volume.id} id={volume.id} position={volume.position} size={volume.size} />
      ))}

      {/* Dev-only traversal aid: window.__tpLandmark(name). */}
      <LevelDevBridge landmarks={LEVEL_06_LANDMARKS} />
      {/* Dev-only tool bridges: __fillSlot / __setMode / __toolState / __die. */}
      <LevelToolBridge />
      {/* Dev-only puzzle bridges: __startEcho / __gateInject / __puz06. */}
      <PuzzleBridge06 />

      <Player position={SPAWN} />
    </>
  );
}
