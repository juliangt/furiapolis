import { useEffect } from 'react';
import { DoubleSide } from 'three';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { SPAWN_CONFIG, type Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useSettingsStore } from '@/core/store';
import { useCheckpointStore } from '@/core/store/checkpointStore';
import { useSaveStore } from '@/core/store/saveStore';
import { playerRuntime } from '@/entities/playerRuntime';
import { KillVolume } from '@/entities/KillVolume';
import { Player, requestTeleport } from '@/entities';
import { TriggerVolume } from '@/entities/TriggerVolume';
import { GravityZone } from '@/scene/GravityZone';
import {
  PUZ07_A_PITCH_M,
  PUZ07_HOP,
  stretchAPlatforms,
  stretchBLandingX,
  stretchBPads,
  summitTopY,
} from './puz07JumpMath';

/**
 * PUZ-07-A/B VALIDATION ROOM (E15 N7, issue #16 part 2). `?scene=puz07`.
 * Graybox prototype of Level 7's first two puzzles (SPEC 09 §N7):
 *
 * - PUZ-07-A — long vertical jumps at 0.3× gravity: 7 rising platforms
 *   spaced by the measured/derived jump math (`puz07JumpMath.ts` — the room
 *   mounts EXACTLY the transforms the unit tests validate). A summit latch
 *   + checkpoint pad close the stretch.
 * - PUZ-07-B — "inverted-gravity" walkway stretch: the glass walkway is
 *   rendered INVERTED overhead (slab + hanging ribs read as a ceiling
 *   walkway) while the zone below is declared `inverted: true`.
 *
 * INVERTED-GRAVITY DECISION (documented, plan-approved fallback — issue #16
 * Risks + this issue's part-2 comment): the character controller is
 * up-fixed (+Y): gravity is integrated downward, grounding comes from
 * Rapier's `computedGrounded()` with snap-to-ground and a 45° slope limit,
 * and the camera rig keeps +Y up. True ceiling-walking would mean
 * controller surgery (dynamic `setUp`, re-signed gravity/animation/camera)
 * that the plan explicitly allows deferring. So the inverted zone resolves
 * to "strong low gravity" (`GRAVITY_ZONE_CONFIG.invertedFallback*`, part 1)
 * and the player crosses UNDER the flipped walkway with floaty 0.3× hops.
 * Legibility-first consequences: the camera never rolls (up stays +Y, the
 * horizon stays readable), and the inversion is conveyed by art (flipped
 * walkway) rather than by deforming the controller. Flipping to true
 * inversion later is a config switch (`invertedFallbackEnabled = false`)
 * plus controller work, per the part-1 mapping point in
 * `core/systems/gravityZones.ts`.
 *
 * Falls: the whole course is over a kill volume → `player:fell` → the
 * standard respawn teleports to the LAST checkpoint pad (or the spawn
 * baseline). Checkpoint pads are `TriggerVolume`s that capture
 * `useCheckpointStore` snapshots on entry — respawn-safe (SPEC 05 §3
 * snapshot flow), seconds-cheap by construction (dead window 0.5 s +
 * teleport).
 *
 * Latches: crossing each stretch latches `PUZ-07-A` / `PUZ-07-B` via
 * `saveStore.markPuzzleSolved` (persisted, respawn-safe, announced on the
 * bus). Dev-only room, so this only ever writes the DEV browser's save.
 *
 * Dev bridges: `__teleport(x, z, y?)`, `__puz07()` (gravity/ground/position
 * + latched PUZ-07 ids + current checkpoint id), `__puz07Fall()` → drops
 * the player off the current platform by teleporting into the kill volume
 * (fall→checkpoint cost measurement).
 */

const SPAWN: Vec3 = [0, PUZ07_HOP.startTopM + SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 0];
const SPAWN_YAW = -Math.PI / 2; // face +X (down-course)

const COLOR_PLATFORM = '#3a4a6f';
const COLOR_START = '#1c2135';
const COLOR_WALKWAY = '#274a56';
const COLOR_CHECKPOINT = '#3fb8af';
const COLOR_LATCH = '#e8a94f';

/** Trigger/checkpoint pad footprint (m) — a plate above the platform top. */
const PAD_SIZE: Vec3 = [1.8, 1.2, 1.8];

/** Graybox block: fixed cuboid collider + flat mesh. */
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

/** Emissive plate marker (no collider) — checkpoints / latches read at a glance. */
function PadMarker({ position, size, color }: { position: Vec3; size: Vec3; color: string }) {
  return (
    <mesh position={position} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[size[0], size[2]]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.9} />
    </mesh>
  );
}

const SUMMIT_TOP = summitTopY();
const A_PADS = stretchAPlatforms();
const B_PADS = stretchBPads();
const LANDING_X = stretchBLandingX();

/** Inverted walkway slab: spans the whole B stretch, high enough that apex
    jumps (head at summitTop + 3.0) never clip it. */
const WALKWAY = {
  x0: (PUZ07_HOP.aHops - 0.5) * PUZ07_A_PITCH_M,
  x1: LANDING_X - 1,
  /** Bottom face 3.8 m above the pad tops (1.8 capsule + 1.2 apex + margin). */
  bottomY: SUMMIT_TOP + 3.8,
  thickness: 0.6,
};

export function Puz07Room() {
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);

  // Gameplay scene: force the third-person player camera (sandbox pattern).
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  useEffect(() => {
    // Spawn-baseline checkpoint (SPEC 03 §7 case 5): falls BEFORE the first
    // pad respawn at the start pedestal instead of the raw scene spawn.
    useCheckpointStore.getState().capture({
      levelId: 'sandbox-puz07',
      stationId: null,
      position: { x: SPAWN[0], y: PUZ07_HOP.startTopM, z: SPAWN[2] },
      yaw: SPAWN_YAW,
    });

    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__teleport = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    bridge.__puz07 = () => {
      const snapshot = useCheckpointStore.getState().snapshot;
      return {
        gravityScale: playerRuntime.gravityScale,
        grounded: playerRuntime.grounded,
        position: { ...playerRuntime.position },
        latched: useSaveStore
          .getState()
          .puzzlesSolved.filter((id) => id.startsWith('PUZ-07')),
        checkpoint: snapshot?.stationId ?? 'spawn',
      };
    };
    bridge.__puz07Fall = () => {
      // Drop into the kill volume from the current position (fall→checkpoint
      // cost measurement without walking off).
      const p = playerRuntime.position;
      requestTeleport(p.x, p.z, -2);
    };
    return () => {
      delete bridge.__teleport;
      delete bridge.__puz07;
      delete bridge.__puz07Fall;
    };
  }, []);

  // Trigger semantics (bus-driven, same pattern as level bridges):
  // checkpoint pads capture snapshots; latch volumes mark puzzles solved.
  useEffect(() => {
    const captureAt = (stationId: string, x: number, y: number) => {
      useCheckpointStore.getState().capture({
        levelId: 'sandbox-puz07',
        stationId,
        position: { x, y, z: 0 },
        yaw: SPAWN_YAW,
      });
    };
    const offTrigger = gameEvents.on('trigger:entered', ({ id }) => {
      if (id === 'tv.n7.a-summit') {
        // Stretch A complete: latch (persisted + announced once) AND give the
        // player the pre-B checkpoint (falls in B cost seconds, not the climb).
        useSaveStore.getState().markPuzzleSolved('PUZ-07-A');
        captureAt('cp.n7.a-summit', A_PADS[A_PADS.length - 1].position[0], SUMMIT_TOP);
      } else if (id === 'tv.n7.b-mid') {
        captureAt('cp.n7.b-mid', B_PADS[2].position[0], SUMMIT_TOP);
      } else if (id === 'tv.n7.b-ledge') {
        useSaveStore.getState().markPuzzleSolved('PUZ-07-B');
        captureAt('cp.n7.b-ledge', LANDING_X, SUMMIT_TOP);
      }
    });
    return offTrigger;
  }, []);

  return (
    <>
      {/* --- Kill volume under the whole course (RF-004: fall = respawn). -- */}
      <KillVolume
        id="volume.puz07.void"
        position={[40, -1.2, 0]}
        size={[96, 2, 16]}
      />
      {/* Void floor: visual only, below the kill volume. */}
      <mesh position={[40, -3.2, 0]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[96, 16]} />
        <meshStandardMaterial color="#0c1018" roughness={1} />
      </mesh>

      {/* --- Gravity zones ------------------------------------------------- */}
      {/* Stretch A: pure 0.3× column over the climb. */}
      <GravityZone
        id="gz.n7.puz07a"
        position={[23, 5, 0]}
        size={[52, 14, 12]}
        scale={0.3}
        priority={5}
      />
      {/* Stretch B: TRUE inverted gravity since #132 — the player rises
          from the pads and ceiling-walks the slab underside (the zone spans
          the walkway exactly and is only slab-deep in Z, so stepping off
          the underside drops the player back DOWN). The legacy strong-low
          fallback remains reachable via the single
          GRAVITY_ZONE_CONFIG.invertedFallbackEnabled switch. */}
      <GravityZone
        id="gz.n7.puz07b"
        position={[(WALKWAY.x0 - 0.5 + WALKWAY.x1) / 2, 6, 0]}
        size={[WALKWAY.x1 - WALKWAY.x0 + 0.5, 16, 4.8]}
        inverted
        priority={6}
      />

      {/* --- Start pedestal (baseline checkpoint). ------------------------- */}
      <GrayBox
        position={[0, PUZ07_HOP.startTopM / 2, 0]}
        size={[PUZ07_HOP.platformSize[0], PUZ07_HOP.startTopM, PUZ07_HOP.platformSize[2]]}
        color={COLOR_START}
      />

      {/* --- PUZ-07-A: rising platforms (mounts the tested math). ---------- */}
      {A_PADS.map((pad, i) => (
        <group key={`a-${i}`}>
          <GrayBox position={pad.position} size={PUZ07_HOP.platformSize} color={COLOR_PLATFORM} />
        </group>
      ))}

      {/* Summit pad: checkpoint capture + PUZ-07-A latch. */}
      <TriggerVolume
        id="tv.n7.a-summit"
        position={[A_PADS[A_PADS.length - 1].position[0], SUMMIT_TOP + PAD_SIZE[1] / 2, 0]}
        size={PAD_SIZE}
      />
      <PadMarker
        position={[A_PADS[A_PADS.length - 1].position[0], SUMMIT_TOP + 0.01, 0]}
        size={[2, 0.01, 2]}
        color={COLOR_LATCH}
      />

      {/* --- PUZ-07-B: flat pads under the inverted walkway. --------------- */}
      {B_PADS.map((pad, i) => (
        <GrayBox key={`b-${i}`} position={pad.position} size={PUZ07_HOP.platformSize} color={COLOR_PLATFORM} />
      ))}
      {/* Mid-B checkpoint (fall cost splitter) — on the walkway UNDERSIDE
          since #132: the ceiling-walk route passes through it; a respawn
          here drops the player back onto the pads below. */}
      <TriggerVolume
        id="tv.n7.b-mid"
        position={[B_PADS[2].position[0], WALKWAY.bottomY - 0.9, 0]}
        size={PAD_SIZE}
      />
      <PadMarker
        position={[B_PADS[2].position[0], SUMMIT_TOP + 0.01, 0]}
        size={[2, 0.01, 2]}
        color={COLOR_CHECKPOINT}
      />

      {/* The INVERTED walkway: rendered overhead, ribs hanging "up" toward
          what would be its floor in true inversion — art carries the
          inversion, the controller stays +Y (documented fallback). */}
      <RigidBody type="fixed" colliders={false} position={[(WALKWAY.x0 + WALKWAY.x1) / 2, WALKWAY.bottomY + WALKWAY.thickness / 2, 0]}>
        <CuboidCollider
          args={[(WALKWAY.x1 - WALKWAY.x0) / 2, WALKWAY.thickness / 2, 2.4]}
        />
        <mesh castShadow receiveShadow>
          <boxGeometry args={[WALKWAY.x1 - WALKWAY.x0, WALKWAY.thickness, 4.8]} />
          <meshStandardMaterial color={COLOR_WALKWAY} roughness={0.35} metalness={0.4} />
        </mesh>
      </RigidBody>
      {/* Hanging ribs + underside light strip (the inverted surface reads
          as a ceiling walkway from below). */}
      {Array.from({ length: 6 }, (_, i) => {
        const x = WALKWAY.x0 + 2 + ((WALKWAY.x1 - WALKWAY.x0) - 4) * (i / 5);
        return (
          <mesh key={`rib-${i}`} position={[x, WALKWAY.bottomY - 0.4, 0]}>
            <boxGeometry args={[0.3, 0.8, 3.2]} />
            <meshStandardMaterial color={COLOR_WALKWAY} roughness={0.5} metalness={0.3} />
          </mesh>
        );
      })}
      <mesh position={[(WALKWAY.x0 + WALKWAY.x1) / 2, WALKWAY.bottomY - 0.01, 0]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[WALKWAY.x1 - WALKWAY.x0, 4.4]} />
        <meshStandardMaterial
          color="#7fd8e8"
          emissive="#3fb8af"
          emissiveIntensity={0.6}
          side={DoubleSide}
        />
      </mesh>

      {/* --- B landing ledge: PUZ-07-B latch + checkpoint. ----------------- */}
      <GrayBox
        position={[LANDING_X, SUMMIT_TOP - PUZ07_HOP.platformSize[1] / 2, 0]}
        size={[PUZ07_HOP.platformSize[0] + 1, PUZ07_HOP.platformSize[1], PUZ07_HOP.platformSize[2]]}
        color={COLOR_START}
      />
      <TriggerVolume
        id="tv.n7.b-ledge"
        position={[LANDING_X, SUMMIT_TOP + PAD_SIZE[1] / 2, 0]}
        size={PAD_SIZE}
      />
      <PadMarker
        position={[LANDING_X, SUMMIT_TOP + 0.01, 0]}
        size={[2.4, 0.01, 2]}
        color={COLOR_LATCH}
      />

      {/* --- Player --------------------------------------------------------- */}
      <Player position={SPAWN} yaw={SPAWN_YAW} />
    </>
  );
}
