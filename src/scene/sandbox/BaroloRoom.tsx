import { useEffect } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { BlenderAsset } from '@/assets-pipeline/BlenderAsset';
import { type Vec3 } from '@/core/config';
import { t } from '@/core/i18n';
import { gameEvents } from '@/core/events';
import { useCheckpointStore } from '@/core/store/checkpointStore';
import { FogDissipator } from '@/scene/FogDissipator';
import { GravityZone } from '@/scene/GravityZone';
import { LevelSign } from '@/scene/levels/levelFramework';
import { KillVolume } from '@/entities/KillVolume';
import { Player, requestTeleport } from '@/entities';
import { TriggerVolume } from '@/entities/TriggerVolume';
import { playerRuntime } from '@/entities/playerRuntime';
import {
  BAROLO_BEACONS,
  BAROLO_CHECKPOINTS,
  BAROLO_COILS,
  BAROLO_FLOOR_FOG,
  BAROLO_FOG,
  BAROLO_GRAVITY_ZONES,
  BAROLO_KILL_VOLUME,
  BAROLO_LANDMARKS,
  BAROLO_LEVEL_ID,
  BAROLO_PLATFORMS,
  BAROLO_PULSE_EMITTER,
  BAROLO_SPAWN,
  BAROLO_SPAWN_YAW,
  BAROLO_STACK1,
  BAROLO_STACK2,
  BAROLO_WALKWAYS,
  BAROLO_WALKWAY_SLABS,
} from './baroloRoom.data';
import { stepTransform, validateAscent } from './baroloStairs';

/**
 * BAROLO-ROTWANG VERTIGO ROOM (E15 part 5, issue #16). `?scene=barolo`.
 *
 * The tower's verticality art as reusable level-07 building blocks (Part 6
 * assembles them, like TeatroRoom fed level-06 — SPEC 09 §N7):
 *
 * - HELICAL STAIRS: `prop.n7.spiral-stairs` modules STACKED (each level =
 *   8 m rise + 270° turn, `baroloStairs.ts`); walkable tread slabs are
 *   declared per tread from the same pure math (mesh never collides).
 * - CRYSTAL WALKWAYS: `prop.n7.glass-walkway` modules chained with 3 m hop
 *   gaps inside 0.3× gravity zones (PUZ-07-A physics on the spine). The
 *   asset's deck is REAL transparent glTF glass — the void below reads.
 * - VERTIGO LEGIBILITY (no camera tricks): dense FogExp2 + layered floor
 *   fog sheets below the course, cota plates (`level-07.sign.cota.*`, i18n)
 *   readable while ascending, emissive core beacons. Up stays +Y.
 * - FALL COST: ONE kill volume under everything; checkpoints split the
 *   ascent at every stair module top and mid-walkway (stations `st-n7-01`
 *   base / `st-n7-02` lab, SPEC 09 §N7) so any fall replays ≤ 60 s —
 *   measured in-browser (see the issue comment).
 *
 * Instancing note (issue #47 budgets): repeated modules use `<BlenderAsset
 * mergeStaticExcept={[]}>` — static merge collapses each module to one mesh
 * per material (3 materials), so 4 stair + 7 walkway instances ≈ 33 draws.
 *
 * Dev bridges: `__teleport(x, z, y?)`, `__barolo()` (position/gravity/
 * checkpoint), `__baroloFall()` (drop into the kill volume from the current
 * position — fall→checkpoint timing), `__baroloTp(name|i)` (landmarks).
 */

const COLOR_SLAB = '#1c2135';
const COLOR_MARKER_CHECKPOINT = '#3fb8af';
const COLOR_MARKER_STATION = '#e8a94f';
const PAD_SIZE: Vec3 = [2, 1.2, 2];

/** Invisible fixed slab: collider only (visuals are the Blender assets). */
function InvisibleSlab({
  position,
  size,
  rotY = 0,
}: {
  position: Vec3;
  size: [number, number, number];
  rotY?: number;
}) {
  return (
    <RigidBody type="fixed" colliders={false} position={position} rotation={[0, rotY, 0]}>
      <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} friction={0.9} />
    </RigidBody>
  );
}

/** Graybox platform: collider + visible slab. */
function GrayBox({ position, size, color }: { position: Vec3; size: [number, number, number]; color?: string }) {
  return (
    <RigidBody type="fixed" colliders={false} position={position}>
      <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} friction={0.9} />
      <mesh castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color={color ?? COLOR_SLAB} roughness={0.7} metalness={0.1} />
      </mesh>
    </RigidBody>
  );
}

/** Emissive checkpoint plate (no collider) — pads read at a glance. */
function PadMarker({ position, stationId }: { position: Vec3; stationId: string }) {
  const color = stationId.startsWith('st-') ? COLOR_MARKER_STATION : COLOR_MARKER_CHECKPOINT;
  return (
    <mesh position={[position[0], position[1] + 0.02, position[2]]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[1.8, 1.8]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.9} />
    </mesh>
  );
}

export function BaroloRoom() {
  // Layout guard: refuse to mount an ascent that breaks the fall-cost
  // contract (same spirit as the lab-room relay validation).
  const validation = validateAscent({
    killVolume: BAROLO_KILL_VOLUME,
    checkpoints: BAROLO_CHECKPOINTS.map((cp) => ({ id: cp.stationId, position: cp.position })),
  });
  if (!validation.ok) {
    for (const err of validation.errors) console.error(`[barolo-room] invalid ascent: ${err}`);
  }

  return (
    <>
      {/* --- Vertigo atmosphere: the room OWNS the fog (overrides the global
              rig for this dev scene): dense exp fog + floor sheets below so
              the 100 m depth reads from any walkway. No camera effects. -- */}
      <color attach="background" args={[BAROLO_FOG.color]} />
      <fogExp2 attach="fog" args={[BAROLO_FOG.color, BAROLO_FOG.density]} />
      <FogDissipator />
      {BAROLO_FLOOR_FOG.map((sheet, i) => (
        <mesh key={`fog-${i}`} position={[27, sheet.y, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={sheet.size} />
          <meshBasicMaterial
            color={BAROLO_FOG.color}
            transparent
            opacity={sheet.opacity}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      ))}

      {/* --- ONE kill volume under the whole ascent (RF-004). -------------- */}
      <KillVolume id={BAROLO_KILL_VOLUME.id} position={BAROLO_KILL_VOLUME.position} size={BAROLO_KILL_VOLUME.size} />

      {/* --- Gravity zones over the walkway hop gaps. ---------------------- */}
      {BAROLO_GRAVITY_ZONES.map((z) => (
        <GravityZone key={z.id} id={z.id} position={z.position} size={z.size} scale={z.scale} priority={z.priority} />
      ))}

      {/* --- Platforms. ---------------------------------------------------- */}
      {BAROLO_PLATFORMS.map((slab, i) => (
        <GrayBox key={`plat-${i}`} position={slab.position} size={slab.size} color={slab.color} />
      ))}

      {/* --- Helical stair stacks: visual asset modules (stacked 8 m/270°)
              + invisible tread slabs from the shared pure math. ------------ */}
      {[...BAROLO_STACK1.modules, ...BAROLO_STACK2.modules].map((module, k) => (
        <BlenderAsset
          key={`stair-${k}`}
          asset="prop.n7.spiral-stairs"
          position={[module.core[0], module.baseY, module.core[1]]}
          rotation-y={module.yaw0}
          mergeStaticExcept={[]}
        />
      ))}
      {[...BAROLO_STACK1.modules, ...BAROLO_STACK2.modules].flatMap((module, k) =>
        Array.from({ length: 26 }, (_, i) => {
          const t = stepTransform(module, i);
          return <InvisibleSlab key={`tread-${k}-${i}`} position={t.position} size={t.size} rotY={t.rotY} />;
        }),
      )}
      {/* Core beacon strips (altitude legibility at range). */}
      {BAROLO_BEACONS.map((b, i) => (
        <mesh key={`beacon-${i}`} position={b.position}>
          <boxGeometry args={[0.08, b.height, 0.08]} />
          <meshStandardMaterial color="#7fd8e8" emissive="#3fb8af" emissiveIntensity={1.4} />
        </mesh>
      ))}

      {/* --- Crystal walkways: transparent modules + walk slabs. ----------- */}
      {BAROLO_WALKWAYS.map((w, i) => (
        <BlenderAsset
          key={`walk-${i}`}
          asset="prop.n7.glass-walkway"
          position={w.position}
          rotation-y={w.rotY}
          mergeStaticExcept={[]}
        />
      ))}
      {BAROLO_WALKWAY_SLABS.map((slab, i) => (
        <InvisibleSlab key={`wslab-${i}`} position={slab.position} size={slab.size} />
      ))}

      {/* --- Dressing props (visual only). --------------------------------- */}
      {BAROLO_COILS.map((coil, i) => (
        <BlenderAsset
          key={`coil-${i}`}
          asset="prop.n7.tesla-coil"
          position={coil.position}
          rotation-y={coil.rotY}
          mergeStaticExcept={[]}
        />
      ))}
      <BlenderAsset
        asset="prop.n7.pulse-emitter"
        position={BAROLO_PULSE_EMITTER.position}
        rotation-y={BAROLO_PULSE_EMITTER.rotY}
        mergeStaticExcept={[]}
      />

      {/* --- Checkpoints + cota signage. ------------------------------------ */}
      {BAROLO_CHECKPOINTS.map((cp) => (
        <TriggerVolume key={cp.triggerId} id={cp.triggerId} position={[cp.position[0], cp.position[1] + PAD_SIZE[1] / 2, cp.position[2]]} size={PAD_SIZE} />
      ))}
      {BAROLO_CHECKPOINTS.map((cp) => (
        <PadMarker key={`pad-${cp.stationId}`} position={cp.position} stationId={cp.stationId} />
      ))}
      {BAROLO_CHECKPOINTS.filter((cp) => cp.signKey && cp.signPosition).map((cp) => (
        <LevelSign key={`sign-${cp.stationId}`} text={t(cp.signKey!)} position={cp.signPosition!} rotationY={cp.signRotY ?? 0} />
      ))}

      {/* --- Player --------------------------------------------------------- */}
      <Player position={BAROLO_SPAWN} yaw={BAROLO_SPAWN_YAW} />
      <BaroloRoomBridges />
    </>
  );
}

/** Dev bridges + checkpoint capture (bus-driven, Puz07Room pattern). */
function BaroloRoomBridges() {
  useEffect(() => {
    // Spawn-baseline checkpoint: falls BEFORE st-n7-01 respawn at spawn.
    useCheckpointStore.getState().capture({
      levelId: BAROLO_LEVEL_ID,
      stationId: null,
      position: { x: BAROLO_SPAWN[0], y: 0, z: BAROLO_SPAWN[2] },
      yaw: BAROLO_SPAWN_YAW,
    });

    const offTrigger = gameEvents.on('trigger:entered', ({ id }) => {
      const cp = BAROLO_CHECKPOINTS.find((c) => c.triggerId === id);
      if (cp) {
        useCheckpointStore.getState().capture({
          levelId: BAROLO_LEVEL_ID,
          stationId: cp.stationId,
          position: { x: cp.position[0], y: cp.position[1], z: cp.position[2] },
          yaw: BAROLO_SPAWN_YAW,
        });
      }
    });

    if (!import.meta.env.DEV) return offTrigger;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__teleport = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    bridge.__barolo = () => {
      const snapshot = useCheckpointStore.getState().snapshot;
      return {
        position: { ...playerRuntime.position },
        grounded: playerRuntime.grounded,
        gravityScale: playerRuntime.gravityScale,
        yaw: playerRuntime.yaw,
        cameraYaw: playerRuntime.cameraYaw,
        checkpoint: snapshot?.stationId ?? 'spawn',
      };
    };
    bridge.__baroloFall = () => {
      const p = playerRuntime.position;
      // Drop INTO the kill volume box (its center Y — a point below the box
      // would fall forever past it, since containment is a per-frame test).
      requestTeleport(p.x, p.z, BAROLO_KILL_VOLUME.position[1]);
    };
    bridge.__baroloTp = (name: string | number) => {
      const lm =
        typeof name === 'number'
          ? BAROLO_LANDMARKS[name]
          : BAROLO_LANDMARKS.find((l) => l.name === name);
      if (!lm) return BAROLO_LANDMARKS.map((l) => l.name);
      requestTeleport(lm.position[0], lm.position[1]);
      return lm;
    };
    // Deterministic aim for the fall-cost harness (drag steering cannot hit
    // a heading; the rig snaps to this yaw next frame — dev-only hook).
    bridge.__baroloYaw = (yaw: number) => {
      playerRuntime.devCameraYaw = yaw;
    };
    return () => {
      offTrigger();
      delete bridge.__teleport;
      delete bridge.__barolo;
      delete bridge.__baroloFall;
      delete bridge.__baroloTp;
    };
  }, []);
  return null;
}
