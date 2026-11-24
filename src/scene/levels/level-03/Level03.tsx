import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CalibrationStation,
  FrequencyNode,
  KillVolume,
  Player,
  setReceiverBusy,
  setReceiverCurrentEffect,
} from '@/entities';
import { getFrequencyNode } from '@/entities/frequencyNodeRuntime';
import { getGameDelta } from '@/core/time';
import { MovingPlatform } from '@/scene/MovingPlatform';
import { useSettingsStore } from '@/core/store';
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
  LEVEL_03,
  LEVEL_03_DECORATION,
  LEVEL_03_FLOORS,
  LEVEL_03_GONDOLA,
  LEVEL_03_KILL_VOLUMES,
  LEVEL_03_KIT,
  LEVEL_03_LANDMARKS,
  LEVEL_03_NODES,
  LEVEL_03_SIGNS,
  LEVEL_03_STATIONS,
  LEVEL_03_WATER_PLANES,
  SPAWN,
} from './level-03.data';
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
 * checkpoint). PUZ-03-A..D (slowdown latch, cranes, container hops, rail
 * hound) land in later parts and mount their own components here.
 *
 * INTERIM (until PUZ-03-A): the governance receiver's effect is cleared by
 * `GondolaEffectTimer` after a hold window so repeat injections are possible
 * — the same placeholder contract the `?scene=platforms` room used. Reached
 * via the campaign flow (N2's Válvula advances through the manifest) or the
 * dev `?level=level-03` bridge (main.tsx).
 */

/** Seconds an injected effect stays active before the interim timer clears it. */
const EFFECT_HOLD_S = 5;

/**
 * Interim effect-hold timer for the gondola receiver (see docstring). Pure
 * frame loop over refs — no React state (rule 1). Game-clock delta (RF-137):
 * the hold freezes while paused. Replaced by the PUZ-03-A puzzle latch.
 */
function GondolaEffectTimer({ receiverId }: { receiverId: string }) {
  const holdRef = useRef(0);

  useFrame(() => {
    const node = getFrequencyNode(receiverId);
    if (!node) return;
    const delta = getGameDelta();
    if (node.currentEffect) {
      if (holdRef.current === 0) holdRef.current = EFFECT_HOLD_S;
      holdRef.current = Math.max(0, holdRef.current - delta);
      if (holdRef.current === 0) {
        setReceiverCurrentEffect(receiverId, null);
        setReceiverBusy(receiverId, false);
      }
    } else {
      holdRef.current = 0;
    }
  });

  return null;
}

export function Level03() {
  // Exterior scene: force the third-person player camera (campaign pattern,
  // same as Level02 via LevelSpawn).
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  return (
    <>
      <LevelSpawn level={LEVEL_03} position={SPAWN} />
      {/* Portuario stratum: blue-grey FogExp2 + sodium accents (manifest). */}
      <LevelAmbience ambience={LEVEL_03.ambience} />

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
      {/* Interim effect hold (PUZ-03-A replaces this with the real latch). */}
      <GondolaEffectTimer receiverId={LEVEL_03_GONDOLA.receiverId} />

      {/* Calibration Stations (≥ 2 per level, SPEC 05 §2): muelle A + island. */}
      {LEVEL_03_STATIONS.map((station) => (
        <CalibrationStation key={station.id} {...station} />
      ))}

      {/* Kill volumes: the annular river + the global fall catcher. */}
      {LEVEL_03_KILL_VOLUMES.map((volume) => (
        <KillVolume key={volume.id} {...volume} />
      ))}

      {/* Diegetic depth/route plates. */}
      {LEVEL_03_SIGNS.map((sign, index) => (
        <LevelSign key={index} {...sign} text={formatActionTokens(t(sign.text))} />
      ))}

      {/* Dev-only traversal aid: window.__tpLandmark(name). */}
      <LevelDevBridge landmarks={LEVEL_03_LANDMARKS} />
      {/* Dev-only tool bridges: __fillSlot / __setMode / __toolState / __die. */}
      <LevelToolBridge />

      <Player position={SPAWN} />
    </>
  );
}
