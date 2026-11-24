import { useEffect, useMemo } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import {
  DamageVolume,
  DamageVolumeCoordinator,
  KinematicCarrier,
  Player,
  requestTeleport,
} from '@/entities';
import { SPAWN_CONFIG, type Vec3 } from '@/core/config';
import { t } from '@/core/i18n';
import { useBalanceStore, useSettingsStore } from '@/core/store';
import { LevelSign } from '../levels/levelFramework';
import { useBalanceScaledParams } from '../levels/balanceParams';

/**
 * Dev-only La Balanza A/B demo room (SPEC 05 §4.2 application, E08 part 5,
 * issue #9 part 4). Entered via `?scene=balance` and seeded with
 * `?decision=cristal|hierro` (both dev-gated in Experience.tsx — production
 * builds never read the query string, so this room is unreachable there).
 *
 * The room renders THE SAME content under whatever decision is seeded:
 * everything mounts from the base params in `balanceDemo.data.ts` multiplied
 * ONLY by the balance consumer scales (`core/systems/balance.ts` mapping,
 * subscribed via `useBalanceScaledParams`) — so two screenshots with two
 * different `?decision=` values ARE the effect matrix, visibly:
 *
 * - carrier shuttle + orbit disc: speed × platform-cycle (cristal 1.15× /
 *   hierro 0.85×), dwell × timer-window (0.9× / 1.1×).
 * - steam jet DamageVolume: ON window × steam-leaks (1.25× / 0.75×).
 * - FogExp2 density: × steam-leaks (denser cristal world / thinner hierro).
 * - lamp-head emissives: × steam-leaks (brighter cristal / dimmer hierro).
 *
 * Dev bridge: `__balanceDemo()` reads the seeded decision, effect set and
 * scales for headless verification; `__teleport` as in the sandbox.
 */

const SPAWN: Vec3 = [11, SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 0];

const COLOR_GROUND = '#1c2135';

/**
 * Base params (UNSUCCEEDED by any decision): the Abisal fog color/density and
 * lamp emissive mirror the N1 manifest, and the steam jet mirrors an RF-133
 * 6 s / 3 s ON cycle. The room multiplies these ONLY by the balance scales,
 * so two `?decision=` values produce exactly the matrix delta.
 */
const FOG_BASE = { color: '#c2571e', density: 0.055 };
const STEAM_JET = {
  id: 'dv.demo.vapor-1',
  kind: 'steam-jet' as const,
  position: [1, 1, -2.5] as Vec3,
  size: [1.5, 2, 1.5] as Vec3,
  cycle: { periodS: 6, onDurationS: 3 },
};
const LAMP_EMISSIVE_BASE = 2.4;

/** Decision side seeded from `?decision=` (null = neutral room). */
function seedDecisionParam(): 'cristal' | 'hierro' | null {
  if (!import.meta.env.DEV) return null;
  const raw = new URLSearchParams(window.location.search).get('decision');
  return raw === 'cristal' || raw === 'hierro' ? raw : null;
}

export function BalanceDemoScene() {
  // Gameplay scene: same third-person player camera as the sandboxes.
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // Seed the decision BEFORE reading the scales: restore() replaces the
  // registry (load path), then the hook resolves effectsFor(2) — decision 1
  // shaping "level 2" is exactly the matrix column under demonstration.
  const decision = useMemo(() => seedDecisionParam(), []);
  useEffect(() => {
    if (decision) useBalanceStore.getState().restore([decision]);
  }, [decision]);

  const scales = useBalanceScaledParams(2);

  // Dev-only verification bridge (headless screenshots read this).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__balanceDemo = () => ({
      decision: decision ?? 'none',
      decisions: useBalanceStore.getState().decisions,
      effects: useBalanceStore.getState().effectsFor(2),
      scales,
      carriers: bridge.__carriers ?? null,
    });
    bridge.__teleport = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    return () => {
      delete bridge.__balanceDemo;
      delete bridge.__teleport;
    };
  }, [decision, scales]);

  // Scaled world params (all deltas trace to one matrix cell each).
  const shuttleSpeed = 1.5 * scales.carrierSpeed;
  const shuttleDwell = 1.0 * scales.timedWindow;
  const discOmega = 0.7 * scales.carrierSpeed;
  const steamCycle = {
    periodS: STEAM_JET.cycle.periodS,
    onDurationS: STEAM_JET.cycle.onDurationS * scales.steamWindow,
  };
  const fogDensity = FOG_BASE.density * scales.steamDensity;
  const lampEmissive = LAMP_EMISSIVE_BASE * scales.lampEmissive;
  const plateText = decision
    ? (`balance.demo.${decision}` as const)
    : ('balance.demo.neutral' as const);

  return (
    <>
      {/* Stratum ambience from the base manifest values, fog scaled by the
          steam-leaks cell (no LevelAmbience: no light rig needed here). */}
      <color attach="background" args={[FOG_BASE.color]} />
      <fogExp2 attach="fog" args={[FOG_BASE.color, fogDensity]} />

      {/* Floor + perimeter (the room replaces WorldBounds). */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[16, 0.25, 12]} position={[0, -0.25, 0]} friction={0.9} />
        <CuboidCollider args={[0.5, 4, 12]} position={[-16.5, 4, 0]} />
        <CuboidCollider args={[0.5, 4, 12]} position={[16.5, 4, 0]} />
        <CuboidCollider args={[17, 4, 0.5]} position={[0, 4, -12.5]} />
        <CuboidCollider args={[17, 4, 0.5]} position={[0, 4, 12.5]} />
      </RigidBody>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[32, 24]} />
        <meshStandardMaterial color={COLOR_GROUND} roughness={0.6} metalness={0.15} />
      </mesh>
      {/* Visible perimeter walls (east + north): fog-density fade reads
          against them — the clearest single-frame cristal/hierro delta. */}
      {[16.5, -16.5].map((x) => (
        <mesh key={`wall.x${x}`} position={[x, 2, 0]} rotation-y={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[24, 4]} />
          <meshStandardMaterial color="#2c3856" roughness={0.7} metalness={0.15} side={x > 0 ? 1 : 0} />
        </mesh>
      ))}
      {[12.5, -12.5].map((z) => (
        <mesh key={`wall.z${z}`} position={[0, 2, z]} rotation-y={z > 0 ? Math.PI : 0} receiveShadow>
          <planeGeometry args={[32, 4]} />
          <meshStandardMaterial color="#2c3856" roughness={0.7} metalness={0.15} side={z > 0 ? 0 : 1} />
        </mesh>
      ))}

      {/* Decision plate at spawn — names the world under demonstration.
          Faces EAST (+X) so the west-facing spawn camera reads it. */}
      <LevelSign text={t(plateText)} position={[SPAWN[0] - 2.4, 1.8, -1.6]} rotationY={Math.PI / 2} />

      {/* Carriers: shuttle (visible cruise-speed difference) + orbit disc,
          both laid along the spawn's +X view axis. */}
      <KinematicCarrier
        id="balance-demo.shuttle"
        axis="x"
        origin={[6, 0.25, -2]}
        target={[0, 0.25, -2]}
        size={[2, 0.5, 3]}
        color="#6b7fae"
        cruiseSpeed={shuttleSpeed}
        dwellS={shuttleDwell}
      />
      <KinematicCarrier
        id="balance-demo.disc"
        axis="orbit"
        origin={[-4, 0.25, 0]}
        target={[-4, 0.25, 0]}
        size={[5, 0.5, 5]}
        color="#6b7fae"
        orbitAngularSpeed={discOmega}
      />

      {/* Steam jet: ON window scales with the steam-leaks cell. */}
      <DamageVolume
        id={STEAM_JET.id}
        kind={STEAM_JET.kind}
        position={STEAM_JET.position}
        size={STEAM_JET.size}
        cycle={steamCycle}
      />
      <DamageVolumeCoordinator />

      {/* Lamp posts: emissive heads scale with the steam-leaks cell (cristal
          world burns brighter — machine vigor proxy until level-02 data). */}
      {[7, 0, -7, -14].map((x) => (
        <group key={`lamp.${x}`} position={[x, 0, -7]}>
          <mesh position={[0, 1.5, 0]} castShadow>
            <cylinderGeometry args={[0.06, 0.08, 3, 8]} />
            <meshStandardMaterial color="#2a2620" roughness={0.7} metalness={0.4} />
          </mesh>
          <mesh position={[0, 3.15, 0]}>
            <boxGeometry args={[0.5, 0.3, 0.3]} />
            <meshStandardMaterial
              color="#ff9a3d"
              emissive="#ff9a3d"
              emissiveIntensity={lampEmissive}
            />
          </mesh>
        </group>
      ))}

      <Player position={SPAWN} />
    </>
  );
}
