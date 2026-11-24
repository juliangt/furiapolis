import { useEffect } from 'react';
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
import {
  LEVEL_02,
  LEVEL_02_BALANCE_VALVE,
  LEVEL_02_DAMAGE_VOLUMES,
  LEVEL_02_DECORATION,
  LEVEL_02_FLOORS,
  LEVEL_02_KILL_VOLUMES,
  LEVEL_02_KIT,
  LEVEL_02_LANDMARKS,
  LEVEL_02_NODES,
  LEVEL_02_SIGNS,
  LEVEL_02_STATIONS,
  LEVEL_02_STORY_BEATS,
  LEVEL_02_TRIGGER_VOLUMES,
  LEVEL_02_VALVE_TRIGGER,
  SPAWN,
} from './level-02.data';
import { PistonClimb } from './PistonClimb';
import { BoilerPressure } from './BoilerPressure';
import { MasterValve } from './MasterValve';
import { t } from '@/core/i18n';
import { formatActionTokens } from '@/core/input';
import { useBalanceScaledParams } from '../balanceParams';

/**
 * HITO-03 placeholder backdrop card (E10 part 1). `landmark.usina` is NOT
 * produced yet (docs/blender/ASSET-IDS.md: pending) — per the plan, the
 * hall interior is kit-composed and the monumental-caldera silhouettes below
 * are a DOCUMENTED placeholder: dark, collider-free cylinders sunk into the
 * north wall, reading as boiler shells through the Abisal fog. The HITO-03
 * shell / art pass replaces them (never loose paths — pure graybox meshes).
 */
function BoilerSilhouettes() {
  return (
    <group name="hito03-placeholder-silhouettes">
      {[212, 218, 224].map((x) => (
        <mesh key={x} position={[x, 5, -12.4]} castShadow>
          <cylinderGeometry args={[2.6, 2.9, 10, 12]} />
          <meshStandardMaterial color="#1a100a" roughness={0.9} metalness={0.2} />
        </mesh>
      ))}
      {/* Turbine shaft silhouette rising behind the summit (the 20 m
          turbina of SPEC 09 N2, read as a mass through the fog). */}
      <mesh position={[227, 8, -12.4]} castShadow>
        <cylinderGeometry args={[1.1, 1.6, 16, 10]} />
        <meshStandardMaterial color="#170e08" roughness={0.9} metalness={0.2} />
      </mesh>
    </group>
  );
}

/**
 * LEVEL 02 entry — "La Usina del Riachuelo" (SPEC 09 N2, E10 part 1).
 *
 * THIN composition per the level framework pattern (see levelFramework.tsx
 * docstring): maps the `level-02.data.ts` arrays onto the shared pieces.
 * LAYOUT + walkability + checkpoints (E10 part 1: ground ring → spiral of
 * KIT-18 flights around the canal pit → summit center platform), the
 * PUZ-02-A piston climb (E10 part 2), the PUZ-02-B boiler gauges (part 3),
 * the PUZ-02-C master valve with its 90 s in-scene cycle (part 4) and the
 * part-5 systems layer: intermittent steam jets along the route, the
 * Válvula #2 console on the summit (decision 2 → slot-2 interlude) and the
 * N2 story beats (E10 part 6: Clara's boiler-pressure warning). Reached via
 * the campaign flow
 * (the N1 exit advances through the manifest) or the dev `?level=level-02`
 * bridge (main.tsx).
 */
export function Level02() {
  // La Balanza scales (SPEC 05 §4.2, E08 part 5): fog density × steam-leaks,
  // decoration lamp emissive × steam-leaks — decision 1 shapes level 2, so
  // this level is the FIRST real consumer of the scales.
  const scales = useBalanceScaledParams(2);
  const ambience = {
    ...LEVEL_02.ambience,
    fog: { ...LEVEL_02.ambience.fog, density: LEVEL_02.ambience.fog.density * scales.steamDensity },
  };

  // Narrative registry (E09b part 6, SPEC 10 §6): declare the level's beats
  // on mount — the conductor re-seeds the engine from the save so latched
  // uniques never replay. Cleared on unmount (nothing fires between levels).
  useEffect(() => {
    useStoryStore.getState().setStoryLevel(LEVEL_02.id, LEVEL_02_STORY_BEATS);
    return () => useStoryStore.getState().setStoryLevel(null, []);
  }, []);

  return (
    <>
      <LevelSpawn level={LEVEL_02} position={SPAWN} />
      <LevelAmbience ambience={ambience} />

      {/* Fixed physics floors (ground ring + elevated spiral + pit shell). */}
      <LevelFloors slabs={LEVEL_02_FLOORS} />

      {/* Kit graybox purely from data. */}
      <LevelKit pieces={LEVEL_02_KIT} />

      {/* HITO-03 placeholder silhouette card (documented; art pass swaps it). */}
      <BoilerSilhouettes />

      {/* Instanced decoration (RF-123): rivets/beams/lamp posts/shafts. */}
      <LevelDecoration runs={LEVEL_02_DECORATION} emissiveIntensityScale={scales.lampEmissive} />

      {/* Diapasón frame pipeline (targeting/absorb/inject/invert/pulse) over
          the PUZ-02-A frequency nodes (media panel + receiver by the pit). */}
      <LevelFrequencySystems />

      {/* PUZ-02-A frequency nodes (em.n2.pistones / rx.n2.pistones). */}
      {LEVEL_02_NODES.map((node) => (
        <FrequencyNode key={node.id} {...node} />
      ))}

      {/* PUZ-02-A: alternating piston phase climb — the Invert schoolhouse.
          Mounted BEFORE <Player> so its per-frame carry delta lands in the
          controller's same-frame displacement (same pattern as PUZ-01-B). */}
      <PistonClimb />

      {/* PUZ-02-B: 4 boilers with in-scene mechanical gauges — pressure
          stabilization across the spiral (normal injects, invert vents). */}
      <BoilerPressure />

      {/* PUZ-02-C: engagement pad (starts the 90 s cycle on step-in) + the
          master valve with its governor timer on the summit (gated by the
          PUZ-02-B latch; expiry resets to the checkpoint, retryable). */}
      <TriggerVolume
        id={LEVEL_02_VALVE_TRIGGER.id}
        position={LEVEL_02_VALVE_TRIGGER.position}
        size={LEVEL_02_VALVE_TRIGGER.size}
      />
      <MasterValve />

      {/* Válvula #2 (E10 part 5): the campaign-loop console on the summit's
          south edge — arms on the PUZ-02-C latch, opens the 2-step Balance
          overlay, records decision 2 (which also fires the slot-2 interlude
          via the interlude registry). */}
      <BalanceValve {...LEVEL_02_BALANCE_VALVE} />

      {/* Steam hazards (E10 part 5): intermittent jets along the route +
          the single per-frame tick owner (mount-order rule, same as N1). */}
      {LEVEL_02_DAMAGE_VOLUMES.map((volume) => (
        <DamageVolume key={volume.id} {...volume} />
      ))}
      <DamageVolumeCoordinator />

      {/* Calibration Stations (≥ 2 per level, SPEC 05 §2): spawn ring + summit. */}
      {LEVEL_02_STATIONS.map((station) => (
        <CalibrationStation key={station.id} {...station} />
      ))}

      {/* Kill volumes: the canal pit + the global fall catcher. */}
      {LEVEL_02_KILL_VOLUMES.map((volume) => (
        <KillVolume key={volume.id} {...volume} />
      ))}

      {/* Diegetic depth/route plates. */}
      {LEVEL_02_SIGNS.map((sign, index) => (
        <LevelSign key={index} {...sign} text={formatActionTokens(t(sign.text))} />
      ))}

      {/* Dev-only traversal aid: window.__tpLandmark(name). */}
      <LevelDevBridge landmarks={LEVEL_02_LANDMARKS} />
      {/* Dev-only tool bridges: __fillSlot / __setMode / __toolState / __die. */}
      <LevelToolBridge />

      {/* Narrative zone triggers (E10 part 6): Clara's calderas warning fires
          on entering the south-lane volume beside caldera-1 (excludes spawn). */}
      {LEVEL_02_TRIGGER_VOLUMES.map((volume) => (
        <TriggerVolume key={volume.id} id={volume.id} position={volume.position} size={volume.size} />
      ))}

      <Player position={SPAWN} />
    </>
  );
}
