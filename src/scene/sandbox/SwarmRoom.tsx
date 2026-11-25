import { useEffect } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { SPAWN_CONFIG, type Band, type Vec3 } from '@/core/config';
import { useGameStore, useSettingsStore, useToolStore } from '@/core/store';
import { DamageVolumeCoordinator } from '@/entities/DamageVolume';
import { FrequencyNode } from '@/entities/FrequencyNode';
import { LightningRod } from '@/entities/LightningRod';
import { getLightningRod, setLightningRodArmed } from '@/entities/lightningRodRuntime';
import { SparkSwarm } from '@/entities/SparkSwarm';
import { getFrequencyNode, setEmitterActive } from '@/entities/frequencyNodeRuntime';
import { Player, requestTeleport } from '@/entities';
import { TargetingSystem } from '@/scene/TargetingSystem';
import { AbsorbSystem } from '@/scene/AbsorbSystem';
import { InjectSystem } from '@/scene/InjectSystem';
import { InvertSystem } from '@/scene/InvertSystem';
import { DiscardSystem } from '@/scene/DiscardSystem';

/**
 * Dev-only Spark Swarm verification room (E15 N7, issue #16 part 3).
 * Entered via `?scene=swarm` (see Experience.tsx). Graybox only.
 *
 * Validates the ENM-04 emergent threat (SPEC 07 §4, RF-064):
 *
 * - IGNORES the player with EMPTY high slots: fill nothing and the swarm
 *   wanders; walk through it and nothing happens (no hunt cue, no damage).
 * - HUNTS the player once a HIGH slot is FILLED: press `__fillHigh()` (or
 *   capture from the alta emitter by hand) — the hunt cue plays and the
 *   swarm crosses the room at 4.5 m/s; contact bites for 30 (electric
 *   path, 1 s re-application cooldown) and it re-seeks after the recoil.
 * - DISCARD (RF-058, `__discard()` or the X key bind) empties the slot:
 *   the swarm loses the target mid-hunt and drops back to wander.
 * - ROD DISSIPATION (contact trap, SPEC 07 §4): `__rod(false)` disarms the
 *   rod (inert), `__rod(true)` arms it. The rod is NOT a chased source —
 *   fill the high slot, let the swarm hunt YOU, and stand across the rod:
 *   the swarm comes within 2 m of the armed rod, discharges into it and
 *   disappears (the ring flashes). Left alone it never walks into the rod.
 * - EMITTER priority: with the rod disarmed and the coil emitter active,
 *   the swarm hunts the COIL first (machinery before the player's slots).
 *
 * Dev bridges: `__teleport(x, z, y?)`, `__swarms()` (per-swarm FSM state),
 * `__fillHigh()` / `__discard()` (active-slot manipulation — RF-058 path),
 * `__rod(armed?)` (query/toggle the rod), `__coil(active)` (alta emitter).
 */

const SPAWN: Vec3 = [-12, SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 6];

const SWARM_ID = 'swarm.sandbox.1';
const COIL_EMITTER_ID = 'em.n7.bobina.swarm';
const ROD_ID = 'rod.sandbox.1';

const COLOR_GROUND = '#241f2e';
const COLOR_LEDGE = '#4a3a6f';

function GrayBox({ position, size, color }: { position: Vec3; size: Vec3; color: string }) {
  return (
    <RigidBody type="fixed" colliders={false} position={position}>
      <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} friction={0.9} />
      <mesh castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color={color} roughness={0.7} metalness={0.1} />
      </mesh>
    </RigidBody>
  );
}

/** Commit a synthetic alta capture into the active slot (dev shortcut). */
function fillHighSample(): boolean {
  const tool = useToolStore.getState();
  const slot = tool.slots[tool.activeSlotIndex];
  if (slot.kind === 'locked') return false;
  tool.commitCaptureToActiveSlot({
    emitterId: COIL_EMITTER_ID,
    sample: { hz: 880, phase: 1, band: 'alta', sourceId: COIL_EMITTER_ID },
  });
  return true;
}

export function SwarmRoom() {
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);

  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // Dev bridges (same pattern as the E12/E14/E15 sandboxes).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__teleport = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    bridge.__fillHigh = fillHighSample;
    bridge.__discard = () => useToolStore.getState().discardActiveSlot();
    bridge.__slots = () =>
      useToolStore.getState().slots.map((s) => (s.kind === 'filled' ? { kind: s.kind, band: s.sample.band } : { kind: s.kind }));
    bridge.__rod = (armed?: boolean) => {
      if (typeof armed === 'boolean') setLightningRodArmed(ROD_ID, armed);
      return getRodState();
    };
    bridge.__coil = (active: boolean) => setEmitterActive(COIL_EMITTER_ID, active);
    bridge.__coilState = () => getFrequencyNode(COIL_EMITTER_ID)?.active ?? null;
    // The desktop window can sit unfocused while the tab is 'visible': the
    // game clock then freezes (RF-137) and headless validation stalls. The
    // bridge forces the phase so automated checks run deterministic.
    bridge.__phase = (phase?: 'playing' | 'paused') => {
      if (phase) useGameStore.getState().setPhase(phase);
      return useGameStore.getState().phase;
    };
    bridge.__swarms = () => {
      const probe = (globalThis as unknown as Record<string, unknown>).__swarmStates as
        | Record<string, () => unknown>
        | undefined;
      return probe?.[SWARM_ID]?.() ?? null;
    };
    return () => {
      delete bridge.__teleport;
      delete bridge.__fillHigh;
      delete bridge.__discard;
      delete bridge.__slots;
      delete bridge.__rod;
      delete bridge.__coil;
      delete bridge.__coilState;
      delete bridge.__phase;
      delete bridge.__swarms;
    };
  }, []);

  return (
    <>
      {/* --- Frequency frame systems (absorb → inject loop). --------------- */}
      <TargetingSystem />
      <AbsorbSystem />
      <InjectSystem />
      <InvertSystem />
      <DiscardSystem />

      {/* --- Room shell. --------------------------------------------------- */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[16, 0.25, 12]} position={[0, -0.25, 0]} friction={0.9} />
        <CuboidCollider args={[0.5, 6, 12]} position={[-16.5, 6, 0]} />
        <CuboidCollider args={[0.5, 6, 12]} position={[16.5, 6, 0]} />
        <CuboidCollider args={[17, 6, 0.5]} position={[0, 6, -12.5]} />
        <CuboidCollider args={[17, 6, 0.5]} position={[0, 6, 12.5]} />
      </RigidBody>
      <mesh position={[0, -0.5, 0]} receiveShadow rotation-x={-Math.PI / 2}>
        <planeGeometry args={[33, 25]} />
        <meshStandardMaterial color={COLOR_GROUND} roughness={0.7} metalness={0.1} />
      </mesh>

      {/* --- Alta coil emitter (priority target while active). ------------- */}
      <FrequencyNode
        id={COIL_EMITTER_ID}
        kind="emitter"
        bands={['alta'] satisfies Band[]}
        hz={880}
        position={[13, 1.2, -8]}
      />
      <GrayBox position={[13, 0.4, -8]} size={[1.2, 0.8, 1.2]} color={COLOR_LEDGE} />

      {/* --- Lightning rod (dissipator; armed by default). ----------------- */}
      <LightningRod id={ROD_ID} position={[-12, 0, -8]} armed />

      {/* --- The swarm (spawns mid-room). ---------------------------------- */}
      <SparkSwarm id={SWARM_ID} position={[0, 0, 2]} />

      {/* --- Damage tick coordinator (mounted after the sources). ---------- */}
      <DamageVolumeCoordinator />

      {/* --- Player -------------------------------------------------------- */}
      <Player position={SPAWN} />
    </>
  );
}

/** Rod snapshot for the dev bridge. */
function getRodState(): unknown {
  const rod = getLightningRod(ROD_ID);
  return rod ? { armed: rod.armed, position: rod.position, catchHeightM: rod.catchHeightM } : null;
}
