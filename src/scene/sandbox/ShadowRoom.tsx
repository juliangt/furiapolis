import { useEffect } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { requestTeleport, WatcherAutomaton } from '@/entities';
import { setReceiverBusy, setReceiverCurrentEffect } from '@/entities/frequencyNodeRuntime';
import { DamageVolumeCoordinator } from '@/entities/DamageVolume';
import { DetectionOccluder } from '@/entities/DetectionOccluder';
import { Player } from '@/entities/Player';
import { HarmonyDeathSystem } from '@/scene/HarmonyDeathSystem';
import { ShadowCaster } from '@/scene/ShadowCaster';
import { ReflectorVolumes } from '@/scene/vision/ReflectorVolumes';
import { WatcherCones } from '@/scene/vision/WatcherCones';
import { useDebugStore, useSettingsStore } from '@/core/store';
import {
  SHADOW_ROOM_BOUNDS,
  SHADOW_ROOM_DISTANT_REFLECTORS,
  SHADOW_ROOM_OCCLUDERS,
  SHADOW_ROOM_REFLECTOR,
  SHADOW_ROOM_REFLECTOR_FREQUENCY,
  SHADOW_ROOM_SPAWN,
  SHADOW_ROOM_WATCHER_ROUTE,
} from './shadowRoom.data';

/**
 * SHADOW VERIFICATION ROOM (E13 part 2, issue #14 — SPEC 09 §N5 + SPEC 04
 * D-17, `?scene=shadow`, dev-gated like the other sandboxes; production
 * never reads the query string).
 *
 * The scenario that closes the shadow-vs-detection loop (see the data file
 * for the full layout):
 *
 * - A ShadowCaster reflector parks aiming WEST over a static occluder wall;
 *   the strip west of the wall is its REAL cast shadow. A player standing
 *   there has the focus→player detection ray blocked → `illuminated: false`
 *   → the patrolling watcher CANNOT confirm detection (its cone and line of
 *   sight are deliberately clear — the ONLY failing condition is
 *   illumination). Verify live: `__watchers['watcher.shadow.alpha']()` while
 *   standing in the strip.
 * - Injecting media into `rx.shadow.main` rotates the rotor (receiver-
 *   governed, no React state): aim EAST and the open floor east of the wall
 *   is lit — standing there, `illuminated: true`, the watcher detects
 *   (shriek + Diapasón lock, same flow as the stealth room).
 * - PROXIMITY BUDGET (SPEC 09 §N5): three more reflectors stand 60 m+ away;
 *   `__shadowPerf()` shows only the near-camera reflector keeps
 *   `castShadow: true` (toggle happens per frame as a plain property write —
 *   no React state, no frame spike from distant shadow maps).
 *
 * Dev bridges: `__reflectors[id]()` (+ `.aim(yaw)` headless aim),
 * `__watchers[id]()` (FSM/detection inputs, mounted by the entity),
 * `__teleport(x, z, y?)`, `__die()`, `__rotor(inject)`, `__shadowPerf()`.
 */

const COLOR_GROUND = '#1c2135';
const COLOR_WALL = '#3a4358';

export function ShadowRoom() {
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
      console.info('[shadow-room] desync death (watcher reset probe)');
    };
    // Headless rotor probe: deliver/remove the receiver's band effect — the
    // REAL path is the player's Diapasón injecting at the node (not drivable
    // headless); same pattern as the stealth room's `__gate`.
    bridge.__rotor = (inject: boolean) => {
      const id = SHADOW_ROOM_REFLECTOR_FREQUENCY.receiverId;
      setReceiverCurrentEffect(id, inject ? { speedScale: 1 } : null);
      setReceiverBusy(id, false);
      return { ok: true, id, inject };
    };
    bridge.__shadowPerf = () => {
      const reflectors = (bridge.__reflectors ?? {}) as Record<string, () => unknown>;
      const { stats } = useDebugStore.getState();
      return {
        fps: stats.fps,
        frameMs: stats.frameMs,
        reflectors: Object.entries(reflectors).map(([id, read]) => ({
          id,
          ...(read() as { castShadow: boolean; yaw: number; governed: boolean }),
        })),
      };
    };
    return () => {
      delete bridge.__teleport;
      delete bridge.__die;
      delete bridge.__rotor;
      delete bridge.__shadowPerf;
    };
  }, []);

  const { halfX, halfZ } = SHADOW_ROOM_BOUNDS;

  return (
    <>
      <color attach="background" args={['#10141f']} />
      {/* Dark room on purpose: the reflector is the only bright zone — the
          shadow must READ dark, not just test dark. */}
      <ambientLight intensity={0.12} />

      {/* Floor + perimeter (the room replaces WorldBounds). */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[halfX, 0.25, halfZ]} position={[0, -0.25, 0]} friction={0.9} />
        <CuboidCollider args={[0.5, 4, halfZ]} position={[-halfX - 0.5, 4, 0]} />
        <CuboidCollider args={[0.5, 4, halfZ]} position={[halfX + 0.5, 4, 0]} />
        <CuboidCollider args={[halfX + 1, 4, 0.5]} position={[0, 4, -halfZ - 0.5]} />
        <CuboidCollider args={[halfX + 1, 4, 0.5]} position={[0, 4, halfZ + 0.5]} />
      </RigidBody>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[halfX * 2, halfZ * 2]} />
        <meshStandardMaterial color={COLOR_GROUND} roughness={0.6} metalness={0.15} />
      </mesh>

      {/* Static occluder wall (level-data def): physical + detection-ray
          blocker + REAL shadow caster — one geometry, both truths. */}
      {SHADOW_ROOM_OCCLUDERS.map((def) => (
        <DetectionOccluder key={def.id} {...def} />
      ))}
      {/* Perimeter wall visuals (colliders above are invisible). */}
      {[
        { p: [-halfX - 0.5, 4, 0] as const, s: [1, 8, halfZ * 2] as const },
        { p: [halfX + 0.5, 4, 0] as const, s: [1, 8, halfZ * 2] as const },
        { p: [0, 4, -halfZ - 0.5] as const, s: [halfX * 2 + 2, 8, 1] as const },
        { p: [0, 4, halfZ + 0.5] as const, s: [halfX * 2 + 2, 8, 1] as const },
      ].map((wall, i) => (
        <mesh key={`wall.shadow.${i}`} position={[...wall.p]} castShadow receiveShadow>
          <boxGeometry args={[...wall.s]} />
          <meshStandardMaterial color={COLOR_WALL} roughness={0.7} />
        </mesh>
      ))}

      {/* THE reflector + its governing receiver (media injection rotates). */}
      <ShadowCaster config={SHADOW_ROOM_REFLECTOR} frequency={SHADOW_ROOM_REFLECTOR_FREQUENCY} />

      {/* Proximity field: three reflectors 60 m+ away — never shadow-casting
          while the camera is in the corridor. */}
      {SHADOW_ROOM_DISTANT_REFLECTORS.map((config) => (
        <ShadowCaster key={config.id} config={config} />
      ))}

      {/* The patrolling watcher (shuttles through the shadow strip). */}
      <WatcherAutomaton id={SHADOW_ROOM_WATCHER_ROUTE.id} route={SHADOW_ROOM_WATCHER_ROUTE} />
      <DamageVolumeCoordinator />
      <HarmonyDeathSystem />

      {/* Schematic Vision layers: watcher cone + the reflector's lit volume
          (D-17 light-volume reveal — the SAME live focus the detection uses). */}
      <WatcherCones />
      <ReflectorVolumes />

      <Player position={SHADOW_ROOM_SPAWN} />
    </>
  );
}
