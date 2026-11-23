import { useEffect } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import {
  JUMP_CONFIG,
  MOVEMENT_CONFIG,
  SPAWN_CONFIG,
  WORLD_PALETTE,
  type Vec3,
} from '@/core/config';
import { useSettingsStore } from '@/core/store';
import { gameEvents } from '@/core/events';
import {
  DamageVolume,
  DamageVolumeCoordinator,
  KillVolume,
  KinematicCarrier,
  Player,
  TriggerVolume,
  playerRuntime,
  requestTeleport,
} from '@/entities';
import {
  SANDBOX_CARRIERS,
  SANDBOX_DAMAGE_VOLUMES,
  SANDBOX_KILL_VOLUME,
  SANDBOX_PIT,
  SANDBOX_TRIGGER_VOLUMES,
} from './sandbox.data';

/**
 * Dev-only game-feel sandbox (E02 part 6 / issue #3).
 *
 * Entered via `?scene=sandbox` (see Experience.tsx). Graybox primitives only:
 * fixed Rapier cuboids + flat-colored meshes, no assets, no registry changes.
 * It exists to validate SPEC 06 §1/§2 game feel: ramp/stair stability, jump
 * distances, camera collision on thin walls and kill-volume respawn.
 *
 * E07c (issue #38): the carrier / hazard / trigger test rooms render from
 * `sandbox.data.ts` (plain records) so the RF-139 validator tests check the
 * SAME numbers the scene mounts — the gate cannot drift from the scene.
 * All player-relevant game-feel numbers are derived from core/config —
 * tune `player.config.ts`, not this file.
 */

// --- Jump gap math (SPEC 06 §1.1) -----------------------------------------
// Airtime for a flat jump: t = 2 * sqrt(2h / g) with h = 1.2 m, g = 20 m/s².
const JUMP_AIRTIME = 2 * Math.sqrt((2 * JUMP_CONFIG.jumpHeight) / JUMP_CONFIG.gravity);
/** Horizontal reach at walk speed: ~2.2 m. */
const WALK_JUMP_REACH = MOVEMENT_CONFIG.walkSpeed * JUMP_AIRTIME;
/** Horizontal reach at run speed: ~4.2 m. */
const RUN_JUMP_REACH = MOVEMENT_CONFIG.runSpeed * JUMP_AIRTIME;
// Gap widths: comfortably walk-jumpable, run-jumpable, and one past the
// run-jump reach (should be unjumpable from flat ground — feel reference).
const GAP_WALK = Math.round(WALK_JUMP_REACH * 0.7 * 10) / 10; // ~1.5 m
const GAP_RUN = Math.round(RUN_JUMP_REACH * 0.75 * 10) / 10; // ~3.1 m
const GAP_BEYOND = Math.round(RUN_JUMP_REACH * 1.15 * 10) / 10; // ~4.8 m

// --- Layout constants -------------------------------------------------------
const SPAWN: Vec3 = [-26, SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 0];

const COLOR_GROUND = '#1c2135';
const COLOR_RAMP = '#3d4a70';
const COLOR_STEP = '#2c3856';
const COLOR_PLATFORM = '#4d5f8f';
const COLOR_WALL = '#5c6f9e';
const COLOR_LIP = WORLD_PALETTE.accentGold;

interface BoxProps {
  position: Vec3;
  size: Vec3;
  color: string;
  rotation?: Vec3;
}

/** Fixed graybox block: one cuboid collider + one flat-shaded mesh. */
function GrayBox({ position, size, color, rotation }: BoxProps) {
  return (
    <RigidBody type="fixed" colliders={false} position={position} rotation={rotation}>
      <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} friction={0.9} />
      <mesh castShadow receiveShadow>
        <boxGeometry args={[size[0], size[1], size[2]]} />
        <meshStandardMaterial color={color} roughness={0.6} metalness={0.15} />
      </mesh>
    </RigidBody>
  );
}

/** Visual-only marker bar (no collider): distance markers on the run straight. */
function MarkerBar({ position }: { position: Vec3 }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={[0.3, 0.5, 2.5]} />
      <meshStandardMaterial color={WORLD_PALETTE.accentGold} roughness={0.4} metalness={0.4} />
    </mesh>
  );
}

/**
 * Ramp + landing platform. `angleDeg` is the slope; the ramp ascends toward
 * +X from the ground plane. The cuboid is sunk slightly so its low edge sits
 * below the floor (no lip at the ramp base).
 */
function Ramp({ x0, z, angleDeg, rise = 1.5 }: { x0: number; z: number; angleDeg: number; rise?: number }) {
  const angle = (angleDeg * Math.PI) / 180;
  const slopeLength = rise / Math.sin(angle);
  const run = rise / Math.tan(angle);
  const thickness = 0.4;
  return (
    <>
      <GrayBox
        position={[x0 + run / 2, rise / 2 - 0.1, z]}
        rotation={[0, 0, angle]}
        size={[slopeLength, thickness, 2.4]}
        color={COLOR_RAMP}
      />
      {/* Landing platform, top at `rise`. */}
      <GrayBox
        position={[x0 + run + 1, rise / 2, z]}
        size={[2, rise, 2.4]}
        color={COLOR_PLATFORM}
      />
    </>
  );
}

export function SandboxScene() {
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);

  // The sandbox is a gameplay scene: force the third-person player camera.
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // Dev-only verification bridge (same pattern as the frequency sandbox):
  // `__teleport(x, z, y?)` reaches the carriers room without walking (the
  // embedded-browser rAF throttling makes synthetic-key navigation coarse);
  // `__player()` reads the player snapshot for carry assertions;
  // `__triggers` records TriggerVolume edge events with wall-clock times.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__teleport = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    bridge.__player = () => ({ ...playerRuntime.position, yaw: playerRuntime.yaw });
    const log: Array<{ id: string; entered: boolean; t: number }> = [];
    bridge.__triggers = log;
    const off = [
      gameEvents.on('trigger:entered', ({ id }) => log.push({ id, entered: true, t: Math.round(performance.now() / 100) / 10 })),
      gameEvents.on('trigger:exited', ({ id }) => log.push({ id, entered: false, t: Math.round(performance.now() / 100) / 10 })),
    ];
    return () => {
      delete bridge.__teleport;
      delete bridge.__player;
      delete bridge.__triggers;
      off.forEach((dispose) => dispose());
    };
  }, []);

  return (
    <>
      {/* --- Floor: two slabs leaving a hole for the kill pit (NE corner). --- */}
      <GrayBox position={[-4, -0.25, 0]} size={[52, 0.5, 40]} color={COLOR_GROUND} />
      <GrayBox position={[26, -0.25, -4]} size={[8, 0.5, 32]} color={COLOR_GROUND} />

      {/* --- Perimeter containment (sandbox replaces WorldBounds). ---------- */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.5, 7, 21]} position={[-30.5, 7, 0]} />
        <CuboidCollider args={[0.5, 7, 21]} position={[30.5, 7, 0]} />
        <CuboidCollider args={[31, 7, 0.5]} position={[0, 7, -20.5]} />
        <CuboidCollider args={[31, 7, 0.5]} position={[0, 7, 20.5]} />
      </RigidBody>

      {/* --- Kill pit: walls + floor under the hole, KillVolume at the bottom. */}
      <GrayBox position={[SANDBOX_PIT.minX - 0.25, -SANDBOX_PIT.depth / 2, (SANDBOX_PIT.minZ + SANDBOX_PIT.maxZ) / 2]} size={[0.5, SANDBOX_PIT.depth, SANDBOX_PIT.maxZ - SANDBOX_PIT.minZ]} color={COLOR_GROUND} />
      <GrayBox position={[(SANDBOX_PIT.minX + SANDBOX_PIT.maxX) / 2, -SANDBOX_PIT.depth / 2, SANDBOX_PIT.minZ - 0.25]} size={[SANDBOX_PIT.maxX - SANDBOX_PIT.minX + 1, SANDBOX_PIT.depth, 0.5]} color={COLOR_GROUND} />
      <GrayBox position={[SANDBOX_PIT.maxX + 0.25, -SANDBOX_PIT.depth / 2, (SANDBOX_PIT.minZ + SANDBOX_PIT.maxZ) / 2]} size={[0.5, SANDBOX_PIT.depth, SANDBOX_PIT.maxZ - SANDBOX_PIT.minZ]} color={COLOR_GROUND} />
      <GrayBox position={[(SANDBOX_PIT.minX + SANDBOX_PIT.maxX) / 2, -SANDBOX_PIT.depth / 2, SANDBOX_PIT.maxZ + 0.25]} size={[SANDBOX_PIT.maxX - SANDBOX_PIT.minX + 1, SANDBOX_PIT.depth, 0.5]} color={COLOR_GROUND} />
      <GrayBox position={[(SANDBOX_PIT.minX + SANDBOX_PIT.maxX) / 2, -SANDBOX_PIT.depth - 0.25, (SANDBOX_PIT.minZ + SANDBOX_PIT.maxZ) / 2]} size={[SANDBOX_PIT.maxX - SANDBOX_PIT.minX + 1, 0.5, SANDBOX_PIT.maxZ - SANDBOX_PIT.minZ + 1]} color={COLOR_GROUND} />
      <KillVolume
        id={SANDBOX_KILL_VOLUME.id}
        position={SANDBOX_KILL_VOLUME.position}
        size={SANDBOX_KILL_VOLUME.size}
      />
      {/* Thin gold lip so the pit edge reads visually. */}
      <mesh position={[SANDBOX_PIT.minX, 0.01, (SANDBOX_PIT.minZ + SANDBOX_PIT.maxZ) / 2]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.3, SANDBOX_PIT.maxZ - SANDBOX_PIT.minZ]} />
        <meshBasicMaterial color={COLOR_LIP} />
      </mesh>

      {/* --- Ramps: gentle 15°, medium 30°, steep 45° (max climb limit). --- */}
      <Ramp x0={-24} z={-16} angleDeg={15} />
      <Ramp x0={-24} z={-12} angleDeg={30} />
      <Ramp x0={-24} z={-8} angleDeg={45} />

      {/* --- Staircase: ten 0.3 m steps (autostep 0.35 m climbs them). ----- */}
      {Array.from({ length: 10 }, (_, i) => {
        const height = 0.3 * (i + 1);
        return (
          <GrayBox
            key={`step.${i}`}
            position={[-2 + 0.4 * i + 0.2, height / 2, -4.5]}
            size={[0.4, height, 3]}
            color={COLOR_STEP}
          />
        );
      })}
      {/* Top platform after the stairs. */}
      <GrayBox position={[4.2, 1.5, -4.5]} size={[2, 3, 3]} color={COLOR_PLATFORM} />

      {/* --- Jump gaps: walk-jumpable / run-jumpable / beyond reach. ------
          Platforms are 0.3 m tall (= step height): the lip must be
          climbable so the gaps themselves are the obstacle being tested. */}
      <GrayBox position={[6, 0.15, -12]} size={[4, 0.3, 3]} color={COLOR_PLATFORM} />
      <GrayBox position={[6 + 4 + GAP_WALK + 2, 0.15, -12]} size={[4, 0.3, 3]} color={COLOR_PLATFORM} />
      <GrayBox position={[6 + 4 + GAP_WALK + 4 + GAP_RUN + 2, 0.15, -12]} size={[4, 0.3, 3]} color={COLOR_PLATFORM} />
      <GrayBox position={[6 + 4 + GAP_WALK + 4 + GAP_RUN + 4 + GAP_BEYOND + 2, 0.15, -12]} size={[4, 0.3, 3]} color={COLOR_PLATFORM} />

      {/* --- Thin walls: camera boom collision test corridor. --------------- */}
      <GrayBox position={[11, 1.6, 4.075]} size={[10, 3.2, 0.15]} color={COLOR_WALL} />
      <GrayBox position={[11, 1.6, 7.925]} size={[10, 3.2, 0.15]} color={COLOR_WALL} />

      {/* --- Run straight: gold marker bars every 5 m. ---------------------- */}
      {[-25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25].map((x) => (
        <MarkerBar key={`marker.${x}`} position={[x, 0.25, 16]} />
      ))}

      {/* --- Kinematic carriers test room (RF-134, issue #38 parts 2-3). ----
          Configs live in sandbox.data.ts (validated by the RF-139 tests):
          shuttle = horizontal linear carry, piston = vertical carry with
          dwell, disc = orbit with angular carry. Boarding steps (0.3 m,
          autostep) lead onto both decks. */}
      <GrayBox position={[-18.9, 0.2, 10]} size={[1.6, 0.4, 2.6]} color={COLOR_STEP} />
      {SANDBOX_CARRIERS.map((carrier) => (
        <KinematicCarrier key={carrier.id} {...carrier} />
      ))}
      {/* Landing platform at the shuttle's far end (ride to the end and hop). */}
      <GrayBox position={[-6.4, 0.3, 10]} size={[1.6, 0.6, 2.6]} color={COLOR_PLATFORM} />
      {/* Elevated landing platform level with the piston's top extreme. */}
      <GrayBox position={[2.8, 1.5, 10]} size={[2, 3, 2.6]} color={COLOR_PLATFORM} />

      {/* --- Hazards + triggers test room (RF-133, issue #38 part 4). -------
          All volumes are visible placeholders around z = 0 (teleport to
          [18, 0, 0] via `__teleport`); each shape of SPEC 13 §9 is laid out
          along +X so they can be walked through one after another. Configs
          live in sandbox.data.ts (validated by the RF-139 tests). */}
      {SANDBOX_DAMAGE_VOLUMES.map((volume) => (
        <DamageVolume key={volume.id} {...volume} />
      ))}

      {/* Generic TriggerVolume: crossing the green floor plate fires
          trigger:entered / trigger:exited once each (visible wireframe). */}
      <mesh position={[21, 0.05, 8]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3, 3]} />
        <meshBasicMaterial color="#3fa34d" transparent opacity={0.3} />
      </mesh>
      {SANDBOX_TRIGGER_VOLUMES.map((volume) => (
        <TriggerVolume key={volume.id} {...volume} />
      ))}

      {/* One coordinator for the whole sandbox (mounted after the volumes). */}
      <DamageVolumeCoordinator />

      {/* --- Player ---------------------------------------------------------- */}
      <Player position={SPAWN} />
    </>
  );
}
