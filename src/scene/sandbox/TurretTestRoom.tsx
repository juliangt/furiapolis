import { useEffect } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { requestTeleport, SearchlightTurret } from '@/entities';
import { DamageVolumeCoordinator } from '@/entities/DamageVolume';
import { HarmonyDeathSystem } from '@/scene/HarmonyDeathSystem';
import { Player } from '@/entities/Player';
import { gameEvents } from '@/core/events';
import { useHarmonyStore, useSettingsStore } from '@/core/store';

/**
 * Turret TEST ROOM (E13 part 1, issue #14 — SPEC 07 §3, `?scene=turret`,
 * dev-gated like the other sandboxes; production never reads the query).
 *
 * Proving ground for the ENM-03 loop:
 * - ONE SearchlightTurret mounted high on the NORTH wall, sweeping a ±60°
 *   arc across the room floor at the spec sweep speed;
 * - a freestanding OCCLUDER wall mid-room: stepping behind it must cut the
 *   beam (the raycast stops at the first geometry — SPEC 07 §3);
 * - standing in the beam drains 25/s (`turret-beam`) and locks the rotor;
 * - aiming the Diapasón at the MotorHousing emitter (media ~48 Hz) and
 *   absorbing FREEZES the turret forever (RF-063) — the latch persists
 *   across `__die()` respawn AND page reloads (save store).
 *
 * Dev bridges: `__turrets['turret.test']()` (FSM + beam inputs, mounted by
 * the entity), `__teleport(x, z, y?)`, `__die()` (desync death probe).
 */

const HALF_X = 14;
const HALF_Z = 10;
const COLOR_GROUND = '#1c2135';

const TURRET_DEF = {
  id: 'turret.test',
  // North wall, 3 m up; asset forward is +Z at yaw 0 → beam heads SOUTH
  // into the room (the plate's back sits flush against the wall).
  position: [0, 3, -HALF_Z] as [number, number, number],
  yaw: 0,
  sweepHalfArcRad: Math.PI / 3,
  pitchDownRad: 0.28,
  beamRangeM: 26,
};

const SPAWN: [number, number, number] = [0, 1.2, HALF_Z - 2];

export function TurretTestRoom() {
  // Gameplay scene: same third-person player camera as the other sandboxes.
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // Dev bridges (mount-scoped).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__teleport = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    bridge.__die = () => {
      console.info('[turret-room] desync death (frozen latch must survive)');
      useHarmonyStore.getState().setStability(0, 'debug');
    };
    // Headless absorb probe: emits the SAME bus event `AbsorbSystem` emits
    // when a real Diapasón channel on the motor emitter commits (the event
    // path is production code; only the synthetic emit is a dev tool).
    bridge.__absorbTurret = (id = 'turret.test') => {
      gameEvents.emit('frequency:absorbed', {
        slot: 0,
        hz: 48,
        phase: 1,
        band: 'media',
        sourceId: `turret.motor.${id}`,
      });
      return { ok: true, id };
    };
    return () => {
      delete bridge.__teleport;
      delete bridge.__die;
      delete bridge.__absorbTurret;
    };
  }, []);

  return (
    <>
      <color attach="background" args={['#10141f']} />
      <ambientLight intensity={0.25} />
      {/* Key light so the room reads; the turret beam is a fake volume. */}
      <directionalLight position={[6, 12, 4]} intensity={0.6} />

      {/* Floor + perimeter (the room replaces WorldBounds). */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[HALF_X, 0.25, HALF_Z]} position={[0, -0.25, 0]} friction={0.9} />
        <CuboidCollider args={[0.5, 5, HALF_Z]} position={[-HALF_X - 0.5, 5, 0]} />
        <CuboidCollider args={[0.5, 5, HALF_Z]} position={[HALF_X + 0.5, 5, 0]} />
        <CuboidCollider args={[HALF_X + 1, 5, 0.5]} position={[0, 5, -HALF_Z - 0.5]} />
        <CuboidCollider args={[HALF_X + 1, 5, 0.5]} position={[0, 5, HALF_Z + 0.5]} />
      </RigidBody>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[HALF_X * 2, HALF_Z * 2]} />
        <meshStandardMaterial color={COLOR_GROUND} roughness={0.6} metalness={0.15} />
      </mesh>

      {/* Mid-room occluder wall (static geometry stops the beam). */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[2.5, 1.5, 0.25]} position={[5, 1.5, 2]} />
      </RigidBody>
      <mesh position={[5, 1.5, 2]} castShadow receiveShadow>
        <boxGeometry args={[5, 3, 0.5]} />
        <meshStandardMaterial color="#3a4358" roughness={0.7} />
      </mesh>

      {/* THE turret (ENM-03) sweeping the room. */}
      <SearchlightTurret id={TURRET_DEF.id} def={TURRET_DEF} />

      {/* Damage tick + death handling (same scene services as stealth). */}
      <DamageVolumeCoordinator />
      <HarmonyDeathSystem />

      <Player position={SPAWN} />
    </>
  );
}
