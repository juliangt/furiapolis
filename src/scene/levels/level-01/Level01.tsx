import { useEffect, useMemo } from 'react';
import {
  BalanceValve,
  CalibrationStation,
  DamageVolume,
  DamageVolumeCoordinator,
  FrequencyNode,
  KillVolume,
  Player,
  TriggerVolume,
} from '@/entities';
import { useStoryStore } from '@/core/store';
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
  LEVEL_01,
  LEVEL_01_BALANCE_VALVE,
  LEVEL_01_DAMAGE_VOLUMES,
  LEVEL_01_DECORATION,
  LEVEL_01_FLOORS,
  LEVEL_01_KIT,
  LEVEL_01_KILL_VOLUMES,
  LEVEL_01_LANDMARKS,
  LEVEL_01_NODES,
  LEVEL_01_SIGNS,
  LEVEL_01_STATIONS,
  LEVEL_01_STORY_BEATS,
  LEVEL_01_TRIGGER_VOLUMES,
  SPAWN,
} from './level-01.data';
import { WagonPuzzle } from './WagonPuzzle';
import { DrawbridgePuzzle } from './DrawbridgePuzzle';
import { RotatingPitPlatforms } from './RotatingPitPlatforms';
import { SubstationPuzzle } from './SubstationPuzzle';
import { FunicularPuzzle } from './FunicularPuzzle';
import { t } from '@/core/i18n';
import { formatActionTokens } from '@/core/input';
import { useBalanceScaledParams } from '../balanceParams';

/**
 * LEVEL 01 entry — "Las Bóvedas del Subte Profundo" (SPEC 09 N1, E07 part 2).
 *
 * THIN composition per the level framework pattern (see levelFramework.tsx
 * docstring): maps the `level-01.data.ts` arrays onto the shared pieces.
 * The full graybox path spawn → funicular dock is data-only (five beats:
 * andén → túneles → sala de vías with the pit → subestación → dock).
 * No logic here — rules live in core. Reached through the campaign flow
 * (E07e part 3: default scene, booted from the save) or dev sandboxes.
 */
export function Level01() {
  // La Balanza scales (SPEC 05 §4.2, E08 part 5): fog density × steam-leaks,
  // decoration lamp emissive × steam-leaks (identity for level 1 — decision n
  // shapes level n+1 — but the application path is the real consumer path).
  const scales = useBalanceScaledParams(1);
  const ambience = useMemo(
    () => ({
      ...LEVEL_01.ambience,
      fog: { ...LEVEL_01.ambience.fog, density: LEVEL_01.ambience.fog.density * scales.steamDensity },
    }),
    [scales.steamDensity],
  );

  // Narrative registry (E09b part 6, SPEC 10 §6): declare the level's beats
  // on mount — the conductor re-seeds the engine from the save so latched
  // uniques never replay. Cleared on unmount (nothing fires between levels).
  useEffect(() => {
    const story = useStoryStore.getState();
    story.setStoryLevel(LEVEL_01.id, LEVEL_01_STORY_BEATS);
    return () => useStoryStore.getState().setStoryLevel(null, []);
  }, []);

  return (
    <>
      <LevelSpawn level={LEVEL_01} position={SPAWN} />
      <LevelAmbience ambience={ambience} />

      {/* City backdrop enclosure (issue #170): sky + horizon + ground. */}
      <CityBackdrop backdrop={LEVEL_BACKDROPS['level-01']} />

      {/* Fixed physics floors (slabs under every walkable area, incl. the pit
          shell; the pit itself is crossed ONLY via PUZ-01-B's platforms). */}
      <LevelFloors slabs={LEVEL_01_FLOORS} />

      {/* Kit graybox purely from data. */}
      <LevelKit pieces={LEVEL_01_KIT} />

      {/* Instanced decoration (RF-123, E08): rivets/beams/lamp posts/shafts
          — 5 InstancedMeshes, < 50 decoration draw calls. */}
      <LevelDecoration runs={LEVEL_01_DECORATION} emissiveIntensityScale={scales.lampEmissive} />

      {/* FrequencyNodes (emitters + substation receivers) from data. */}
      {LEVEL_01_NODES.map((node) => (
        <FrequencyNode key={node.id} {...node} />
      ))}

      {/* PUZ-01-A: wagon + traction motor (media 40 Hz absorb → inject).
          Rails dress the track strip the car departs along (−z siding);
          all constants from LEVEL_01_WAGON in the data file. */}
      <WagonPuzzle />

      {/* PUZ-01-B: rotating carrier platforms over the vías pit (media 40 Hz
          inject ×2, east one with inverted phase — early Invert tutorial).
          Mounted BEFORE <Player> so its per-frame carry delta lands in the
          controller's same-frame displacement. */}
      <RotatingPitPlatforms />

      {/* PUZ-01-E: drawbridge over the Túnel 2 zanja (RF-055, issue #138
          decision B). One baja injection lowers the raised deck (open →
          opening → closed, collider retired during the animation). Mounted
          AFTER the FrequencyNodes so the runtime entry exists first. */}
      <DrawbridgePuzzle />

      {/* PUZ-01-C: substation — 3 free-order band injections (latching per
          receiver, RF-087 flags), gauge lamps, dock gate on solve. Mounted
          AFTER the FrequencyNodes so their runtime entries exist first. */}
      <SubstationPuzzle />

      {/* PUZ-01-D: funicular ride + level:completed exit (E07 part 6).
          Reads rx.n1.funicular's runtime effect per frame; kinematic car
          carries the player via the shared platform-carry channel. */}
      <FunicularPuzzle />

      {/* E08 part 4: Balance Valve at the end of the funicular track — the
          campaign-loop entity (SPEC 05 §4.1). Arms on `level:completed`
          (or the restored PUZ-01-D latch); opens the 2-step Balance overlay. */}
      <BalanceValve {...LEVEL_01_BALANCE_VALVE} />

      {/* Diapasón frame pipeline (targeting/absorb/inject/invert/pulse). */}
      <LevelFrequencySystems />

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

      {/* Narrative zone triggers (E09b part 6): Clara's andén beat fires on
          entering her volume beside the voice tube; Vance's fires on the
          PUZ-01-C latch via the bus, no volume needed. */}
      {LEVEL_01_TRIGGER_VOLUMES.map((volume) => (
        <TriggerVolume key={volume.id} id={volume.id} position={volume.position} size={volume.size} />
      ))}

      {/* Diegetic depth plates (spawn + funicular dock). */}
      {LEVEL_01_SIGNS.map((sign, index) => (
        <LevelSign key={index} {...sign} text={formatActionTokens(t(sign.text))} />
      ))}
      {/* Ten-Hour Clock face (issue #134 decision A) — cycle companion of the spawn cota. */}
      <ClockSign hour={LEVEL_01.clockHour} position={ [-35.8, 0.9, 2] } rotationY={ Math.PI / 2 } />

      {/* Dev-only traversal aid: window.__tpLandmark(name). */}
      <LevelDevBridge landmarks={LEVEL_01_LANDMARKS} />
      {/* Dev-only tool bridges: __fillSlot / __setMode / __toolState / __die. */}
      <LevelToolBridge />

      <Player position={SPAWN} />
    </>
  );
}
