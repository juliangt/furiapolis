import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { SPAWN_CONFIG, WORLD_PALETTE, type Vec3 } from '@/core/config';
import { useSettingsStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import {
  FrequencyNode,
  Player,
  requestTeleport,
  setReceiverBusy,
  setReceiverCurrentEffect,
} from '@/entities';
import { getFrequencyNode } from '@/entities/frequencyNodeRuntime';
import { playerRuntime } from '@/entities/playerRuntime';
import { TargetingSystem } from '@/scene/TargetingSystem';
import { AbsorbSystem } from '@/scene/AbsorbSystem';
import { InjectSystem } from '@/scene/InjectSystem';
import { InvertSystem } from '@/scene/InvertSystem';
import { DiscardSystem } from '@/scene/DiscardSystem';
import { MovingPlatform, type MovingPlatformConfig } from '@/scene/MovingPlatform';

/**
 * Dev-only MovingPlatform verification room (E11 N3 / issue #12 part 1).
 * Entered via `?scene=platforms` (see Experience.tsx). Graybox only.
 *
 * Validates the reusable frequency-governed platform system over the
 * KinematicCarrier contract (SPEC 13 §5 / RF-134 / RF-016):
 *
 * - LINEAR `barquilla`: ping-pong shuttle across a 10 m channel (dock A and
 *   dock B slabs) — board/ride/disembark without sliding (the E07c carry
 *   contract, frame-exact delta comparison via `__platforms()`).
 * - ROTOR: spinning disc (grúa pórtico stand-in) — rigid angular carry.
 * - RING: box container riding a circle, orientation kept (contenedor
 *   suspendido) — arc carry + tangent velocity, no yaw.
 * - GOVERNANCE: injecting a MEDIA sample into `rx.n3.plataforma` slows ALL
 *   three platforms to 25 % (0 = full stop also testable by editing the
 *   config below); the receiver clears `busy`/`currentEffect` after
 *   `EFFECT_HOLD_S` so repeat injections are possible.
 *
 * Dev bridges: `__teleport(x, z, y?)`, `__player()`, `__platforms()` (per
 * platform telemetry from the carrier registry + governance state).
 */

const SPAWN: Vec3 = [0, SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 14];

/** Seconds an injected effect stays active before the room clears it. */
const EFFECT_HOLD_S = 5;
/** Governance slowdown applied while the receiver holds an effect. */
const SLOW_SPEED_SCALE = 0.25;

const COLOR_GROUND = '#1c2135';
const COLOR_DOCK = '#2c3856';

/** Platform layouts (plain data — the room mounts exactly these). */
const PLATFORMS: MovingPlatformConfig[] = [
  {
    id: 'platform.n3.barquilla',
    mode: 'linear',
    axis: 'x',
    // Deck top flush with the dock tops (0.3); extremes stay clear of the
    // dock slabs (deck edge reaches exactly the dock edge, no overlap).
    origin: [-4.5, 0.15, -4],
    target: [4.5, 0.15, -4],
    size: [3, 0.3, 3],
    cruiseSpeed: 2,
    accel: 1.5,
    dwellS: 2,
    color: '#4d5f8f',
  },
  {
    id: 'platform.n3.rotor',
    mode: 'rotor',
    origin: [-16, 0.3, -12],
    size: [6, 0.3, 6],
    angularSpeed: 0.8,
    color: '#3f6f5f',
  },
  {
    id: 'platform.n3.contenedor',
    mode: 'ring',
    origin: [16, 0.3, -12],
    radius: 5,
    size: [3, 0.3, 3],
    angularSpeed: 0.5,
    color: '#7a5c3f',
  },
];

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

/**
 * Effect-hold timer for the governance receiver: the room clears `busy` +
 * `currentEffect` EFFECT_HOLD_S after each accepted injection (same
 * placeholder-mechanism contract the frequency sandbox uses) so slowdown
 * windows are finite and repeat injections are possible. Game-clock delta
 * (RF-137): the hold freezes while paused.
 */
function GovernanceEffectTimer({ receiverId }: { receiverId: string }) {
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

export function MovingPlatformRoom() {
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);

  // Gameplay scene: force the third-person player camera (sandbox pattern).
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // Dev bridges (same pattern as the E02/E07c sandboxes): teleport + player
  // snapshot + per-platform telemetry for frame-exact carry verification.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__teleport = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    bridge.__player = () => ({ ...playerRuntime.position, grounded: playerRuntime.grounded });
    bridge.__platforms = () => ({
      slowSpeedScale: SLOW_SPEED_SCALE,
      governed: !!getFrequencyNode('rx.n3.plataforma')?.currentEffect,
      carriers: bridge.__carriers ?? {},
      governance: bridge.__platformGovernance ?? {},
    });
    // Dev-only governance trigger: applies the SAME accepted-injection write
    // the InjectSystem pipeline performs (busy + currentEffect) without the
    // aim/cast interaction — verifies the MovingPlatform slowdown read path.
    bridge.__slowdown = (on: boolean) => {
      if (on) {
        setReceiverBusy('rx.n3.plataforma', true);
        setReceiverCurrentEffect('rx.n3.plataforma', { speedScale: 1 });
      } else {
        setReceiverCurrentEffect('rx.n3.plataforma', null);
        setReceiverBusy('rx.n3.plataforma', false);
      }
    };
    return () => {
      delete bridge.__teleport;
      delete bridge.__player;
      delete bridge.__platforms;
      delete bridge.__slowdown;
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

      {/* --- Floor + perimeter (self-contained room). ---------------------- */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[24, 0.25, 18]} position={[0, -0.25, 0]} friction={0.9} />
        <CuboidCollider args={[0.5, 6, 18]} position={[-24.5, 6, 0]} />
        <CuboidCollider args={[0.5, 6, 18]} position={[24.5, 6, 0]} />
        <CuboidCollider args={[25, 6, 0.5]} position={[0, 6, -18.5]} />
        <CuboidCollider args={[25, 6, 0.5]} position={[0, 6, 18.5]} />
      </RigidBody>
      <mesh position={[0, -0.5, 0]} receiveShadow rotation-x={-Math.PI / 2}>
        <planeGeometry args={[49, 37]} />
        <meshStandardMaterial color={COLOR_GROUND} roughness={0.7} metalness={0.1} />
      </mesh>

      {/* --- Channel docks (10 m gap the barquilla shuttles across). ------- */}
      <GrayBox position={[-9.5, 0.15, -4]} size={[7, 0.3, 6]} color={COLOR_DOCK} />
      <GrayBox position={[9.5, 0.15, -4]} size={[7, 0.3, 6]} color={COLOR_DOCK} />

      {/* --- The platforms (all governed by the same receiver). ------------ */}
      {PLATFORMS.map((config) => (
        <MovingPlatform
          key={config.id}
          config={config}
          frequency={{ receiverId: 'rx.n3.plataforma', slowSpeedScale: SLOW_SPEED_SCALE }}
        />
      ))}

      {/* --- Governance loop: MEDIA emitter + receiver + hold timer. ------- */}
      <FrequencyNode
        id="em.n3.media"
        kind="emitter"
        bands={['media']}
        hz={45}
        position={[-6, 1.2, 2]}
      />
      <FrequencyNode
        id="rx.n3.plataforma"
        kind="receiver"
        bands={['media']}
        effects={{ media: { speedScale: 1 } }}
        position={[0, 1.2, 2]}
      />
      <GovernanceEffectTimer receiverId="rx.n3.plataforma" />
      {/* Gold marker tile under the receiver (aim legibility). */}
      <mesh position={[0, 0.01, 3.2]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.5, 0.5]} />
        <meshBasicMaterial color={WORLD_PALETTE.accentGold} />
      </mesh>

      {/* --- Player ---------------------------------------------------------- */}
      <Player position={SPAWN} />
    </>
  );
}
