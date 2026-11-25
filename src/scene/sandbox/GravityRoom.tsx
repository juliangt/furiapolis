import { useEffect } from 'react';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { SPAWN_CONFIG, type Band, type Vec3 } from '@/core/config';
import { useSettingsStore } from '@/core/store';
import { setGravityZoneEnabled } from '@/core/systems/gravityZones';
import { getFrequencyNode, setEmitterActive } from '@/entities/frequencyNodeRuntime';
import { playerRuntime } from '@/entities/playerRuntime';
import { Player, requestTeleport } from '@/entities';
import { FrequencyNode } from '@/entities/FrequencyNode';
import { GravityZone } from '@/scene/GravityZone';
import { TargetingSystem } from '@/scene/TargetingSystem';
import { AbsorbSystem } from '@/scene/AbsorbSystem';
import { InjectSystem } from '@/scene/InjectSystem';
import { InvertSystem } from '@/scene/InvertSystem';
import { DiscardSystem } from '@/scene/DiscardSystem';

/**
 * Dev-only GravityZone verification room (E15 N7, issue #16 part 1).
 * Entered via `?scene=gravity` (see Experience.tsx). Graybox only.
 *
 * Validates the altered-gravity system (SPEC 06 §1.1, RF-054):
 *
 * - LOW-G ZONE (west half, scale 0.3, priority 5): floaty jumps (~2×
 *   airtime), lerped entry/exit ≤ 0.5 s (walk the boundary edge while
 *   watching `__gz().gravityScale`).
 * - HEAVY ZONE (center strip, scale 2, priority 3): falls snap back fast.
 *   Overlaps the low-g zone: priority resolves to 0.3× inside both
 *   (documented tie-break is equal priority only — higher priority wins).
 * - COIL-GATED ZONE (east alcove, scale 0.6, priority 8): starts disabled;
 *   the `em.n7.bobina` coil emitter enables it when injected (high
 *   frequency), mirroring the Part 2/3 coil → zone wiring.
 * - AIR CONTROL (RF-054): jump inside the low-g zone and steer mid-air —
 *   horizontal acceleration is not scaled, so control stays proportional.
 *
 * Dev bridges: `__teleport(x, z, y?)`, `__gz()` (applied gravity scale +
 * zone occupancy), `__coil(active)` (same `frequency:emitter-changed`
 * write the FrequencyNode pipeline performs, without aiming).
 */

const SPAWN: Vec3 = [-12, SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 6];

const COIL_EMITTER_ID = 'em.n7.bobina';
const COIL_GATED_ZONE_ID = 'gz.gravity.sandbox.coil';

const COLOR_GROUND = '#1c2135';
const COLOR_LEDGE = '#3a4a6f';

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

export function GravityRoom() {
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);

  // Gameplay scene: force the third-person player camera (sandbox pattern).
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // Dev bridges (same pattern as the E12/E14 sandboxes).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__teleport = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    bridge.__gz = () => ({
      gravityScale: playerRuntime.gravityScale,
      grounded: playerRuntime.grounded,
      position: { ...playerRuntime.position },
    });
    bridge.__coil = (active: boolean) => {
      // Official emitter toggle: updates the runtime registry AND emits
      // `frequency:emitter-changed` (the event GravityZone listens to).
      setEmitterActive(COIL_EMITTER_ID, active);
    };
    bridge.__coilState = () => getFrequencyNode(COIL_EMITTER_ID)?.currentEffect ?? null;
    return () => {
      delete bridge.__teleport;
      delete bridge.__gz;
      delete bridge.__coil;
      delete bridge.__coilState;
      // Drop this room's gated registration so re-entry starts clean.
      setGravityZoneEnabled(COIL_GATED_ZONE_ID, false);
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

      {/* --- Floor + tall perimeter (floaty jumps need headroom). ---------- */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[20, 0.25, 14]} position={[0, -0.25, 0]} friction={0.9} />
        <CuboidCollider args={[0.5, 12, 14]} position={[-20.5, 12, 0]} />
        <CuboidCollider args={[0.5, 12, 14]} position={[20.5, 12, 0]} />
        <CuboidCollider args={[21, 12, 0.5]} position={[0, 12, -14.5]} />
        <CuboidCollider args={[21, 12, 0.5]} position={[0, 12, 14.5]} />
      </RigidBody>
      <mesh position={[0, -0.5, 0]} receiveShadow rotation-x={-Math.PI / 2}>
        <planeGeometry args={[41, 29]} />
        <meshStandardMaterial color={COLOR_GROUND} roughness={0.7} metalness={0.1} />
      </mesh>

      {/* --- LOW-G ZONE: west half, tall column (scale 0.3). --------------- */}
      <GravityZone
        id="gz.gravity.sandbox.low"
        position={[-10, 10, 0]}
        size={[20, 24, 28]}
        scale={0.3}
        priority={5}
      />

      {/* --- HEAVY ZONE: center strip (scale 2, priority 3). Overlaps the
             low-g zone: higher priority keeps 0.3× inside both. ---------- */}
      <GravityZone
        id="gz.gravity.sandbox.heavy"
        position={[0, 5, 0]}
        size={[6, 14, 20]}
        scale={2}
        priority={3}
      />

      {/* --- COIL-GATED ZONE: east alcove (scale 0.6, priority 8), enabled
             by the coil emitter below (Part 2/3 wiring preview). --------- */}
      <GravityZone
        id={COIL_GATED_ZONE_ID}
        position={[16, 6, -8]}
        size={[8, 16, 12]}
        scale={0.6}
        priority={8}
        enabledBy={COIL_EMITTER_ID}
        startDisabled
      />

      {/* Alcove walls so the gated zone reads as a place. */}
      <GrayBox position={[16, 6, -14.2]} size={[8, 12, 0.4]} color={COLOR_LEDGE} />
      <GrayBox position={[19.9, 6, -8]} size={[0.4, 12, 12]} color={COLOR_LEDGE} />

      {/* --- Coil emitter (high frequency): inject to open the alcove. ----- */}
      <FrequencyNode
        id={COIL_EMITTER_ID}
        kind="emitter"
        bands={['alta'] satisfies Band[]}
        hz={880}
        position={[16, 1.2, -8]}
      />

      {/* --- Player -------------------------------------------------------- */}
      <Player position={SPAWN} />
    </>
  );
}
