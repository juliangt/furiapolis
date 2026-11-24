import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { ConeGeometry, Quaternion as ThreeQuaternion, Vector3, type Object3D } from 'three';
import type { RapierRigidBody } from '@react-three/rapier';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { registerDetectionOccluder } from '@/core/systems';
import { gameEvents } from '@/core/events';
import type { LightFocusParams } from '@/core/config';
import { playerRuntime, requestTeleport } from '@/entities';
import { DamageVolumeCoordinator } from '@/entities/DamageVolume';
import { Player } from '@/entities/Player';
import { DetectionOccluder } from '@/entities/DetectionOccluder';
import { FrequencyNode, type FrequencyNodeProps } from '@/entities/FrequencyNode';
import { getFrequencyNode, setReceiverBusy, setReceiverCurrentEffect } from '@/entities/frequencyNodeRuntime';
import { WatcherCones } from '@/scene/vision/WatcherCones';
import { HarmonyDeathSystem } from '@/scene/HarmonyDeathSystem';
import { useDebugStore, useHarmonyStore, useSettingsStore, useToolStore } from '@/core/store';
import { WatcherAutomaton } from '@/entities';
import { WatcherClipViewer } from './WatcherClipViewer';
import {
  STEALTH_ROOM_BOUNDS,
  STEALTH_ROOM_FOCI,
  STEALTH_ROOM_GATES,
  STEALTH_ROOM_GOAL,
  STEALTH_ROOM_KEY_FOCUS_INDEX,
  STEALTH_ROOM_OCCLUDERS,
  STEALTH_ROOM_SPAWN,
  STEALTH_ROOM_WATCHER_ROUTES,
  type StealthGateDef,
} from './stealthRoom.data';

/**
 * FINAL stealth TEST ROOM (E09 part 6, issue #10 — SPEC 07 §0.1/§5,
 * `?scene=stealth`, dev-gated like the other sandboxes; production never
 * reads the query string).
 *
 * The proving ground for the dodgeable-by-design claim AND the 4-Watcher
 * perf target (SPEC 07 §5: N5 ships 4 Vigías):
 *
 * - FOUR `WatcherAutomaton` instances patrol loops in the lit central hall;
 *   routes overlap pairwise well inside `chainAlertRadiusM` (15 m) — the
 *   part-4 finding: the part-4 proto routes never actually chained.
 * - Static occluder walls (`DetectionOccluderDef`) carve dark corridor
 *   strips (south + west perimeter) OUT of every light focus: detection
 *   condition 3 fails there by construction — a dark corridor path that
 *   genuinely avoids detection, end to end (spawn SE → goal alcove NW).
 * - TWO player-rotatable occluder gates (frequency-driven, SPEC 03): the
 *   receiver next to each wall breach accepts `media`; injecting swings the
 *   kinematic panel 90° open; when the effect expires it swings closed and
 *   re-blinds the Watchers (declared dynamic occluders, E09 part 3).
 * - Light rule respected: exactly ONE shadowed light per view (the hall key
 *   focus, whose gate/occluder shadows the player reads); the other two
 *   foci are shadow-free pools like the E08 art pass. Detection truth is
 *   raycast-based (§0.1), never the shadow map.
 *
 * Dev bridges:
 * - `__watchers[id]()` → per-Watcher FSM/detection state (4 instances).
 * - `__stealthPerf()` → DebugPanel snapshot: fps, frame ms, draw calls,
 *   physics budget (colliders / kinematic bodies / physicsMs / raycasts)
 *   + watcher/gate counts — the part-6 measurement probe.
 * - `__teleport(x, z, y?)`, `__setFocus(active)` (dark-room toggle),
 *   `__die()` (desync death → all Watchers reset), `__pulse()` (stun
 *   probe), `__tool()` (Diapasón lock + bus event log) — same as before.
 */

const COLOR_GROUND = '#1c2135';
const COLOR_FOCUS_VOLUME = '#ffe08a';
const COLOR_GATE = '#5a6a95';

/** Builds a cone geometry with its APEX at the group origin opening +Z. */
function apexConeGeometry(angle: number, distance: number): ConeGeometry {
  const radius = distance * Math.tan(angle / 2);
  const geometry = new ConeGeometry(radius, distance, 32, 1, true);
  geometry.translate(0, -distance / 2, 0); // apex at origin, opens -Y
  geometry.rotateX(-Math.PI / 2); // opens toward +Z
  return geometry;
}

/** Quaternion mapping +Z onto `direction` (cone orientation helper). */
function directionQuaternion(direction: [number, number, number]): ThreeQuaternion {
  return new ThreeQuaternion().setFromUnitVectors(
    new Vector3(0, 0, 1),
    new Vector3(...direction).normalize(),
  );
}

export function StealthProtoScene() {
  // Gameplay scene: same third-person player camera as the other sandboxes.
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // Room-level mutable focus params (toggled by __setFocus; read per frame).
  // Stable array identity so the Watcher FSM reads the same live flags.
  const foci = useMemo<LightFocusParams[]>(() => STEALTH_ROOM_FOCI.map((f) => ({ ...f })), []);
  const fociRef = useRef<LightFocusParams[]>(foci);
  // Visual mirror of the focus flag, event-driven (dev bridge only — NEVER
  // touched in useFrame; AGENTS rule 1 concerns per-frame state).
  const [focusActive, setFocusActive] = useState(STEALTH_ROOM_FOCI[0].active);

  // Dev bridges (mount-scoped, like the other sandboxes).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__teleport = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    bridge.__setFocus = (active: boolean) => {
      fociRef.current.forEach((focus) => {
        focus.active = active;
      });
      setFocusActive(active);
    };
    bridge.__die = () => {
      console.info('[stealth-room] desync death (player:died → watcher reset + respawn)');
      useHarmonyStore.getState().setStability(0, 'debug');
    };
    bridge.__pulse = () => {
      const p = playerRuntime.position;
      console.info('[stealth-room] pulse:released @', p.x.toFixed(1), p.z.toFixed(1));
      gameEvents.emit('pulse:released', { origin: { x: p.x, y: p.y, z: p.z }, radius: 8 });
    };
    bridge.__tool = () => {
      const { lock } = useToolStore.getState();
      return { lock, events: toolEventLog };
    };
    // E09 part 6 measurement probe: DebugPanel numbers + room composition
    // in one call (used to record the 4-Watcher perf comment on issue #10).
    bridge.__stealthPerf = () => {
      const { stats, physicsStats } = useDebugStore.getState();
      return {
        fps: stats.fps,
        frameMs: stats.frameMs,
        drawCalls: stats.drawCalls,
        physics: { ...physicsStats },
        watchers: STEALTH_ROOM_WATCHER_ROUTES.length,
        gates: STEALTH_ROOM_GATES.length,
        foci: STEALTH_ROOM_FOCI.length,
      };
    };
    // Dev probe for the rotatable gates (same spirit as part 3's __setGate):
    // deliver/remove the receiver's band effect headlessly — the REAL path is
    // the player's Diapasón injecting at the node (not drivable headless).
    bridge.__gate = (id: string, open: boolean) => {
      const gate = STEALTH_ROOM_GATES.find((candidate) => candidate.id === id || candidate.receiver.id === id);
      if (!gate) return { ok: false, ids: STEALTH_ROOM_GATES.map((candidate) => candidate.id) };
      setReceiverCurrentEffect(gate.receiver.id, open ? { speedScale: 1 } : null);
      setReceiverBusy(gate.receiver.id, false);
      return { ok: true, id: gate.id, open };
    };
    const toolEventLog: string[] = [];
    const offs = [
      gameEvents.on('tool:locked', (p) => toolEventLog.push(`tool:locked ${JSON.stringify(p)}`)),
      gameEvents.on('tool:unlocked', () => toolEventLog.push('tool:unlocked')),
      gameEvents.on('watcher:shrieked', (p) => toolEventLog.push(`watcher:shrieked ${JSON.stringify(p)}`)),
    ];
    return () => {
      for (const off of offs) off();
      delete bridge.__teleport;
      delete bridge.__setFocus;
      delete bridge.__die;
      delete bridge.__pulse;
      delete bridge.__tool;
      delete bridge.__gate;
      delete bridge.__stealthPerf;
    };
  }, []);

  const { halfX, halfZ } = STEALTH_ROOM_BOUNDS;

  return (
    <>
      <color attach="background" args={['#10141f']} />
      {/* Dark room on purpose: the foci must be the only bright zones (the
          dark corridor strips must READ dark, not just test dark). */}
      <ambientLight intensity={0.15} />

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

      {/* Static corridor walls (level-data defs): physical + shadow casting
          — the same geometry blocks the ray and shades the room. */}
      {STEALTH_ROOM_OCCLUDERS.map((def) => (
        <DetectionOccluder key={def.id} {...def} />
      ))}

      {/* Frequency-driven rotatable occluder gates (media → swing open). */}
      {STEALTH_ROOM_GATES.map((def) => (
        <RotatableGate key={def.id} def={def} />
      ))}

      {/* Goal alcove marker (walk-in target of the dark run; no mechanic). */}
      <mesh position={[STEALTH_ROOM_GOAL[0], 1.5, STEALTH_ROOM_GOAL[2]]}>
        <cylinderGeometry args={[0.4, 0.4, 3, 12]} />
        <meshStandardMaterial color="#3fd2c7" emissive="#3fd2c7" emissiveIntensity={1.2} />
      </mesh>

      {/* E09 parts 2/4/6: the FOUR Watchers (SPEC 07 §5 N5 count) with the
          real FSM, overlapping chain-alert coverage. */}
      {STEALTH_ROOM_WATCHER_ROUTES.map((route) => (
        <WatcherAutomaton key={route.id} id={route.id} route={route} foci={foci} />
      ))}
      {/* Mounted AFTER the watchers so the coordinator reads this frame's
          containment writes (`watcher-cone` damage, 15/s). */}
      <DamageVolumeCoordinator />
      {/* Desync death → `player:died` → all Watchers reset. */}
      <HarmonyDeathSystem />
      {/* The Watchers' detection cones drawn in Schematic Vision (RF-065). */}
      <WatcherCones />

      {/* Zone foci: ONE shadowed key (hall) + shadow-free pools. */}
      {STEALTH_ROOM_FOCI.map((focus, i) => (
        <FocusFixture
          key={`focus.stealth.${i}`}
          focus={focus}
          active={focusActive}
          castShadows={i === STEALTH_ROOM_KEY_FOCUS_INDEX}
        />
      ))}

      {/* ENM-01 asset viewer (E09 part 1): six clips playable via
          `__watcherClip(name)` — SE corner pedestal. */}
      <WatcherClipViewer />

      <Player position={STEALTH_ROOM_SPAWN} />
    </>
  );
}

/**
 * Frequency-driven ROTATABLE occluder gate (E09 part 6): kinematic body +
 * DECLARED dynamic occluder registration (E09 part 3 semantics — blocks
 * detection rays because level data says `dynamic: true`). The paired
 * FrequencyNode receiver swings the panel to `openYawRad` while its band's
 * effect is active and eases it back to closed (yaw 0) after
 * `openDurationS`, owning the effect expiry exactly like the E03
 * placeholder mechanisms (`setReceiverCurrentEffect(null)` + busy release).
 * Panel pose is mutated via `setNextKinematicRotation` inside `useFrame`
 * — no React state per frame (AGENTS rule 1).
 */
function RotatableGate({ def }: { def: StealthGateDef }) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const yawRef = useRef(0);
  const expiryRef = useRef(0);
  const scratchRef = useRef({ q: new ThreeQuaternion(), axis: new Vector3(0, 1, 0) });

  // Declared dynamic occluder: register the body handle (core semantics).
  useEffect(() => {
    const handle = bodyRef.current?.handle;
    if (handle === undefined) return;
    // Dev observability: current panel yaw (rad; 0 = closed/breach filled).
    const gates = (globalThis as unknown as Record<string, unknown>).__gateState ??=
      {} as Record<string, unknown>;
    (gates as Record<string, unknown>)[def.id] = () => yawRef.current;
    return registerDetectionOccluder(handle);
  }, [def.id]);

  const receiverProps = useMemo<FrequencyNodeProps>(
    () => ({
      id: def.receiver.id,
      kind: 'receiver',
      bands: [def.receiver.band],
      effects: { [def.receiver.band]: { speedScale: 1 } },
      position: def.receiver.position,
    }),
    [def],
  );

  useFrame((_, delta) => {
    const body = bodyRef.current;
    if (!body) return;
    const runtime = getFrequencyNode(def.receiver.id);
    const open = runtime?.currentEffect != null;
    // One injected sample = ONE open window (E03 placeholder contract): the
    // countdown runs regardless of the effect still being set, and when it
    // expires the gate owns clearing the effect (busy release included).
    if (open && expiryRef.current <= 0) expiryRef.current = def.openDurationS;
    expiryRef.current = Math.max(0, expiryRef.current - delta);
    const targetYaw = expiryRef.current > 0 ? def.openYawRad : 0;
    const step = def.swingSpeedRadS * delta;
    const yaw = yawRef.current;
    const next =
      Math.abs(targetYaw - yaw) <= step
        ? targetYaw
        : yaw + Math.sign(targetYaw - yaw) * step;
    if (next !== yaw) {
      yawRef.current = next;
      const scratch = scratchRef.current;
      body.setNextKinematicRotation(scratch.q.setFromAxisAngle(scratch.axis, next));
    }
    if (open && expiryRef.current <= 0) {
      // One injected sample = one open window (E03 placeholder contract).
      setReceiverCurrentEffect(def.receiver.id, null);
      setReceiverBusy(def.receiver.id, false);
    }
  });

  return (
    <>
      <RigidBody ref={bodyRef} type="kinematicPosition" colliders={false} position={def.occluder.position}>
        <CuboidCollider args={[def.occluder.size[0] / 2, def.occluder.size[1] / 2, def.occluder.size[2] / 2]} />
        <mesh castShadow receiveShadow>
          <boxGeometry args={def.occluder.size} />
          <meshStandardMaterial color={COLOR_GATE} roughness={0.6} metalness={0.3} />
        </mesh>
      </RigidBody>
      <FrequencyNode {...receiverProps} />
    </>
  );
}

/**
 * Zone focus fixture (condition 3 source): pole + lamp head + spotlight +
 * translucent lit-volume cone reading the SAME params the illumination test
 * uses. Exactly ONE fixture per view casts real shadows (E08 rule);
 * `castShadows=false` pools read through the fog like the art pass —
 * detection truth is the raycast per focus, never the shadow map.
 */
function FocusFixture({
  focus,
  active,
  castShadows,
}: {
  focus: LightFocusParams;
  active: boolean;
  castShadows: boolean;
}) {
  const lampPos = focus.origin;
  const dir = new Vector3(...focus.direction).normalize();
  const aim: [number, number, number] = [
    lampPos[0] + dir.x * 10,
    lampPos[1] + dir.y * 10,
    lampPos[2] + dir.z * 10,
  ];

  // Lit-volume cone: apex at the lamp, oriented along the focus direction.
  const volumeGeometry = useMemo(() => apexConeGeometry(focus.angle, focus.distance), [focus.angle, focus.distance]);
  useEffect(() => () => volumeGeometry.dispose(), [volumeGeometry]);
  const volumeQuaternion = useMemo(() => directionQuaternion(focus.direction), [focus.direction]);

  // Wire the aim point imperatively: spotlight.target must reference an
  // Object3D in the scene graph (same convention as LevelAmbience, E08).
  const lightRef = useRef<Object3D>(null);
  const targetRef = useRef<Object3D>(null);
  useLayoutEffect(() => {
    const light = lightRef.current as { target?: Object3D } | null;
    if (light && targetRef.current) light.target = targetRef.current;
  }, []);

  return (
    <group>
      <object3D ref={targetRef} position={aim} />
      <mesh position={[lampPos[0], 2.5, lampPos[2]]} castShadow>
        <cylinderGeometry args={[0.1, 0.14, 5, 8]} />
        <meshStandardMaterial color="#2a2620" roughness={0.7} metalness={0.4} />
      </mesh>
      {/* Lamp head + real spotlight aimed along the focus direction. */}
      <mesh position={[lampPos[0], lampPos[1], lampPos[2]]}>
        <boxGeometry args={[0.5, 0.3, 0.5]} />
        <meshStandardMaterial
          color={COLOR_FOCUS_VOLUME}
          emissive={COLOR_FOCUS_VOLUME}
          emissiveIntensity={active ? 2.2 : 0.05}
        />
      </mesh>
      <spotLight
        ref={lightRef}
        position={lampPos}
        angle={focus.angle / 2}
        distance={focus.distance * 1.2}
        intensity={active ? 200 : 0}
        color={COLOR_FOCUS_VOLUME}
        penumbra={0.4}
        castShadow={castShadows}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      {/* Lit-volume preview: always-visible translucent cone (the player must
          READ where it is lit — SPEC 07 §0.1; the schematic light-volume
          layer, deferred to part 7, reuses this same data). */}
      <group position={lampPos} quaternion={volumeQuaternion}>
        <mesh geometry={volumeGeometry}>
          <meshBasicMaterial
            color={COLOR_FOCUS_VOLUME}
            transparent
            opacity={active ? 0.07 : 0.015}
            depthWrite={false}
            side={2 /* DoubleSide */}
          />
        </mesh>
      </group>
    </group>
  );
}