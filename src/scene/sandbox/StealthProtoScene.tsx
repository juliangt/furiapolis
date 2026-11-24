import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, MeshStandardMaterial, Object3D } from 'three';
import { ConeGeometry, Quaternion, Vector3 } from 'three';
import type { RapierRigidBody } from '@react-three/rapier';
import { CuboidCollider, RigidBody, useRapier } from '@react-three/rapier';
import { registerDetectionOccluder } from '@/core/systems';
import { gameEvents } from '@/core/events';
import {
  SPAWN_CONFIG,
  WATCHER_DETECTION_CONFIG,
  WORLD_PALETTE,
  type DetectionOccluderDef,
  type LightFocusParams,
  type Vec3,
  type WatcherRouteDef,
} from '@/core/config';
import {
  createHysteresisState,
  evaluateDetection,
  stepDetectionHysteresis,
  type DetectionEval,
  type HysteresisState,
} from '@/core/systems/detection';
import { playerRuntime, requestTeleport } from '@/entities';
import { DamageVolumeCoordinator } from '@/entities/DamageVolume';
import { Player } from '@/entities/Player';
import { createOcclusionQuery } from '@/entities/detectionOcclusion';
import { DetectionOccluder } from '@/entities/DetectionOccluder';
import { WatcherCones } from '@/scene/vision/WatcherCones';
import { HarmonyDeathSystem } from '@/scene/HarmonyDeathSystem';
import { useHarmonyStore, useSettingsStore, useToolStore } from '@/core/store';
import { WatcherAutomaton } from '@/entities';
import { WatcherClipViewer } from './WatcherClipViewer';

/**
 * Part 2 (issue #10): the REAL Watcher Automaton patrols this route (east
 * loop, lit by focus F1/F2) and drives the full FSM — watch it transition
 * patrol → alert → chase → search via `__watchers['watcher.proto']()`.
 */
const WATCHER_ROUTE: WatcherRouteDef = {
  id: 'watcher.proto',
  waypoints: [
    [4, -4],
    [12, -4],
    [12, 6],
    [4, 6],
  ],
  groundY: 0,
};

/**
 * Second Watcher (E09 part 4): patrols the west loop ~10 m from the east one
 * — within `chainAlertRadiusM` (15 m), so a shriek from either chains the
 * other to `alert`. Also a second damage/cone demo source.
 */
const WATCHER_ROUTE_WEST: WatcherRouteDef = {
  id: 'watcher.proto.west',
  waypoints: [
    [-13, -4],
    [-7, -4],
    [-7, 6],
    [-13, 6],
  ],
  groundY: 0,
};

/**
 * Dev-only stealth DETECTION-MODEL prototype room (SPEC 07 §0.1, D-17;
 * E09 part 0, issue #10). Entered via `?scene=stealth` (dev-gated in
 * Experience.tsx like the other sandboxes; production never reads the
 * query string).
 *
 * Purpose: validate the THREE-CONDITION detection model BEFORE building the
 * Watcher entity/FSM (later parts consume the same pure functions from
 * `core/systems/detection.ts`):
 *
 * 1. CONE — a graybox Watcher sweeps its 60° × 20 m vision cone (the drawn
 *    cone mesh is built from the SAME params the detection uses, RF-065).
 * 2. LINE OF SIGHT — a freestanding occluder wall in the middle of the cone:
 *    hiding behind it breaks detection even inside the cone.
 * 3. ILLUMINATED — one zone reflector lights the east/center of the room;
 *    its lit volume is drawn as a translucent yellow cone. Inside the
 *    Watcher cone + clear line but OUTSIDE the reflector volume (west
 *    corridor) the player is NOT detected. `__setFocus(false)` turns the
 *    reflector off and the whole room goes dark → never detected.
 *
 * Detection needs the three conditions to hold CONTINUOUSLY for 0.3 s
 * (hysteresis accumulator — no flicker on cone borders).
 *
 * Reading the state (dev bridges):
 * - `__stealthProto()` → latest per-frame evaluation
 *   `{ inCone, lineOfSight, illuminated, conditionsMet, detected, confirmedS, playerPos, focusActive, gateClosed }`.
 * - `__setFocus(active)` → toggles the reflector (condition 3 on/off).
 * - `__setGate(closed)` → slides the DYNAMIC detection gate (E09 part 3:
 *   blocks rays only while closed — declared-occluder semantics).
 * - `__teleport(x, z, y?)` → same player teleport as the other sandboxes.
 * - `__tpTest(inCone, lit, occluded)` → teleports to the matching probe
 *   spot (see PROBE_SPOTS) for repeatable three-condition checks.
 * - `__die()` → desync death (E09 part 4): `player:died` resets BOTH
 *   Watchers to patrol and respawns the player; `__watchers[id]()` reads
 *   each Watcher FSM (`damaging` = cone damage currently applied).
 *
 * Visual feedback: the Watcher's eye glows dim slate normally and switches
 * to bright amber while `detected`; its physical cone is always visible.
 */

const SPAWN: Vec3 = [0, SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 8];

const COLOR_GROUND = '#1c2135';

/** Watcher graybox placement (eye anchor = config eye height). */
const WATCHER_POS: Vec3 = [0, 0, -6];
/** Yaw sweep half-range around the base facing (+Z), radians. */
const SWEEP_HALF_ANGLE = (20 * Math.PI) / 180;
/** Full sweep period in seconds (patrol-like scan). */
const SWEEP_PERIOD_S = 8;

/** Freestanding occluder wall that breaks condition 2 (mid-cone). */
/**
 * Occluders (E09 part 3 — level-data semantics, `DetectionOccluderDef`):
 * - `occluder.proto`: STATIC freestanding wall (fixed collider — blocks
 *   detection rays by default, no registration) that breaks condition 2
 *   mid-cone. Its mesh casts real shadows: the geometry that blocks the
 *   raycast is the geometry the player sees shade the room.
 * - `gate.proto`: DYNAMIC gate on a kinematic body — it blocks detection
 *   ONLY because level data declares `dynamic: true` and the component
 *   registers the handle in `core/systems/detectionOccluders.ts`. Toggle
 *   with `__setGate(false)` (slides up; loose dynamic props never occlude).
 */
const OCCLUDER_DEF: DetectionOccluderDef = {
  id: 'occluder.proto',
  position: [0, 1.25, 3],
  size: [6, 2.5, 0.8],
};
const GATE_DEF: DetectionOccluderDef = {
  id: 'gate.proto',
  position: [8, 1.25, 1],
  size: [3, 2.5, 0.4],
  dynamic: true,
};
/** Gate Y: closed (blocking) vs open (raised out of sight-lines). */
const GATE_Y_CLOSED = 1.25;
const GATE_Y_OPEN = 3.75;

/**
 * Zone reflectors (condition 3). Each is a local light pool (the prototype
 * room is dark everywhere else): F1 covers the open cone area in front of
 * the occluder; F2 covers the pocket south of it. The west corridor stays
 * dark. Params feed BOTH the visual volumes and `isIlluminated` — same
 * data, RF-065 discipline.
 */
const FOCI_BASE: LightFocusParams[] = [
  { origin: [-2, 5, -1], direction: [0, -1, 0.2], angle: (100 * Math.PI) / 180, distance: 10, active: true },
  { origin: [3, 5, 7], direction: [-0.2, -1, -0.1], angle: (60 * Math.PI) / 180, distance: 10, active: true },
];

/**
 * Repeatable probe spots for `__tpTest(inCone, lit, occluded)`:
 * - `detected` (0,2): in cone, lit by F1, clear line → DETECTED after 0.3 s.
 * - `occluded` (0,5): in cone, lit by F2, behind the occluder → LOS false → NOT.
 * - `unlit` (-8,4): inside the cone reach, west DARK corridor → illuminated
 *   false → NOT.
 * - `outCone` (0,-9): behind the watcher → inCone false → NOT.
 */
const PROBE_SPOTS: Record<string, Vec3> = {
  detected: [0, SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 2],
  occluded: [0, SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 5],
  unlit: [-8, SPAWN_CONFIG.capsuleHeight / 2 + 0.1, 4],
  outCone: [0, SPAWN_CONFIG.capsuleHeight / 2 + 0.1, -9],
};

const COLOR_EYE_IDLE = '#56648f';
const COLOR_EYE_DETECT = '#ffb03d';
const COLOR_CONE = '#ffd27a';
const COLOR_FOCUS_VOLUME = '#ffe08a';

/** Dev-bridge payload (mutated in place per frame — never React state). */
interface StealthProtoState extends DetectionEval {
  detected: boolean;
  confirmedS: number;
  playerPos: { x: number; y: number; z: number };
  focusActive: boolean;
  gateClosed: boolean;
}

export function StealthProtoScene() {
  // Gameplay scene: same third-person player camera as the other sandboxes.
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    setCameraModeId('orbit-player');
  }, [setCameraModeId]);

  // Room-level mutable focus params (toggled by __setFocus; read per frame).
  // Stable array identity so the Watcher FSM reads the same live flags.
  const foci = useMemo<LightFocusParams[]>(() => FOCI_BASE.map((f) => ({ ...f })), []);
  const fociRef = useRef<LightFocusParams[]>(foci);
  // Visual mirror of the focus flag, event-driven (dev bridge only — NEVER
  // touched in useFrame; AGENTS rule 1 concerns per-frame state).
  const [focusActive, setFocusActive] = useState(FOCI_BASE[0].active);
  // Dynamic gate (E09 part 3): visual/mount toggle only — the occlusion
  // registry follows the body mount/unmount, never React state per frame.
  const [gateClosed, setGateClosed] = useState(true);
  const stateRef = useRef<StealthProtoState>({
    inCone: false,
    lineOfSight: false,
    illuminated: false,
    conditionsMet: false,
    detected: false,
    confirmedS: 0,
    playerPos: { ...playerRuntime.position },
    focusActive: FOCI_BASE[0].active,
    gateClosed: true,
  });

  // Dev bridges (mount-scoped, like the other sandboxes).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = globalThis as unknown as Record<string, unknown>;
    bridge.__stealthProto = () => ({ ...stateRef.current });
    bridge.__teleport = (x: number, z: number, y?: number) => requestTeleport(x, z, y);
    bridge.__setFocus = (active: boolean) => {
      fociRef.current.forEach((focus) => {
        focus.active = active;
      });
      stateRef.current.focusActive = active;
      setFocusActive(active);
    };
    bridge.__setGate = (closed: boolean) => {
      stateRef.current.gateClosed = closed;
      setGateClosed(closed);
    };
    bridge.__tpTest = (inCone: boolean, lit: boolean, occluded: boolean) => {
      const spot = !inCone
        ? PROBE_SPOTS.outCone
        : occluded
          ? PROBE_SPOTS.occluded
          : lit
            ? PROBE_SPOTS.detected
            : PROBE_SPOTS.unlit;
      requestTeleport(spot[0], spot[2], spot[1]);
    };
    // E09 part 4: desync death through the REAL pipeline — HarmonyDeathSystem
    // emits `player:died` → every Watcher resets to patrol + player respawns.
    bridge.__die = () => {
      console.info('[stealth-proto] desync death (player:died → watcher reset + respawn)');
      useHarmonyStore.getState().setStability(0, 'debug');
    };
    // E09 part 4: release a Resonance Pulse at the player's position (same
    // typed event PulseSystem emits on a real hold) — watcher stun probe
    // (the real input path needs the charged hold, not drivable headless).
    bridge.__pulse = () => {
      const p = playerRuntime.position;
      console.info('[stealth-proto] pulse:released @', p.x.toFixed(1), p.z.toFixed(1));
      gameEvents.emit('pulse:released', { origin: { x: p.x, y: p.y, z: p.z }, radius: 8 });
    };
    // E09 part 4: Diapasón lock observability (RF-060/RF-008) + a small bus
    // event log for the watcher/tool channels.
    bridge.__tool = () => {
      const { lock } = useToolStore.getState();
      return { lock, events: toolEventLog };
    };
    const toolEventLog: string[] = [];
    const offs = [
      gameEvents.on('tool:locked', (p) => toolEventLog.push(`tool:locked ${JSON.stringify(p)}`)),
      gameEvents.on('tool:unlocked', () => toolEventLog.push('tool:unlocked')),
      gameEvents.on('watcher:shrieked', (p) => toolEventLog.push(`watcher:shrieked ${JSON.stringify(p)}`)),
    ];
    return () => {
      for (const off of offs) off();
      delete bridge.__stealthProto;
      delete bridge.__teleport;
      delete bridge.__setFocus;
      delete bridge.__setGate;
      delete bridge.__tpTest;
      delete bridge.__die;
      delete bridge.__pulse;
      delete bridge.__tool;
    };
  }, []);

  return (
    <>
      <color attach="background" args={['#10141f']} />
      {/* Dark room on purpose: the reflector must be the only bright zone. */}
      <ambientLight intensity={0.25} />
      <directionalLight position={[6, 12, 8]} intensity={0.5} />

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

      {/* Condition 2 STATIC occluder (level-data def): physical + shadow
          casting — the same geometry blocks the ray and shades the room. */}
      <DetectionOccluder {...OCCLUDER_DEF} />
      {/* DYNAMIC gate demo (E09 part 3): blocks detection only while closed
          (declared occluder on a kinematic body). */}
      <DetectionGate def={GATE_DEF} closed={gateClosed} />

      <ProtoWatcher stateRef={stateRef} fociRef={fociRef} />

      {/* ENM-01 asset viewer (E09 part 1): six clips playable via
          `__watcherClip(name)` — NW corner pedestal. */}
      <WatcherClipViewer />

      {/* E09 part 2: ENM-01 with the real FSM, patrolling the east loop. */}
      <WatcherAutomaton id={WATCHER_ROUTE.id} route={WATCHER_ROUTE} foci={foci} />
      {/* E09 part 4: second Watcher (west loop, within the 15 m chain-alert
          radius) + the harmony coordinator that applies `watcher-cone`
          damage from the shared damage registry. Mounted AFTER the watchers
          so the coordinator reads this frame's containment writes. */}
      <WatcherAutomaton id={WATCHER_ROUTE_WEST.id} route={WATCHER_ROUTE_WEST} foci={foci} />
      <DamageVolumeCoordinator />
      {/* E09 part 4: desync death → `player:died` → all Watchers reset. */}
      <HarmonyDeathSystem />
      {/* E09 part 5: the Watchers' detection cones drawn in Schematic Vision
          (RF-065) — registered from the SAME detection params/pose. */}
      <WatcherCones />

      {/* Zone reflector: pole + lamp head + real spotlight + lit-volume cone. */}
      <ZoneFocus active={focusActive} />

      <Player position={SPAWN} />
    </>
  );
}

/**
 * DYNAMIC detection gate (E09 part 3 — declared-occluder demo): a kinematic
 * body registered in `core/systems/detectionOccluders.ts`. Slides up when
 * open (out of every sight-line); while closed it blocks detection rays
 * exactly like static geometry. Loose dynamic bodies never occlude — this
 * one does only because level data marks `dynamic: true`.
 */
function DetectionGate({ def, closed }: { def: DetectionOccluderDef; closed: boolean }) {
  const bodyRef = useRef<RapierRigidBody>(null);
  // Declared dynamic occluder: register the body handle (core semantics).
  useEffect(() => {
    const handle = bodyRef.current?.handle;
    if (handle === undefined) return;
    return registerDetectionOccluder(handle);
  }, [def.id]);
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    body.setNextKinematicTranslation({
      x: def.position[0],
      y: closed ? GATE_Y_CLOSED : GATE_Y_OPEN,
      z: def.position[2],
    });
  }, [closed, def]);

  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" colliders={false} position={def.position}>
      <CuboidCollider args={[def.size[0] / 2, def.size[1] / 2, def.size[2] / 2]} />
      <mesh castShadow receiveShadow>
        <boxGeometry args={def.size} />
        <meshStandardMaterial color="#5a6a95" roughness={0.6} metalness={0.3} />
      </mesh>
    </RigidBody>
  );
}

/** Builds a cone geometry with its APEX at the group origin opening +Z. */
function apexConeGeometry(angle: number, distance: number): ConeGeometry {
  const radius = distance * Math.tan(angle / 2);
  const geometry = new ConeGeometry(radius, distance, 32, 1, true);
  geometry.translate(0, -distance / 2, 0); // apex at origin, opens -Y
  geometry.rotateX(-Math.PI / 2); // opens toward +Z
  return geometry;
}

/** Quaternion mapping +Z onto `direction` (cone orientation helper). */
function directionQuaternion(direction: [number, number, number]): Quaternion {
  return new Quaternion().setFromUnitVectors(
    new Vector3(0, 0, 1),
    new Vector3(...direction).normalize(),
  );
}

/**
 * Graybox Watcher: body + head + glowing eye + physical light cone. Runs the
 * full three-condition evaluation EVERY FRAME against `playerRuntime` (no
 * React state — refs and materials only).
 */
function ProtoWatcher({
  stateRef,
  fociRef,
}: {
  stateRef: React.RefObject<StealthProtoState>;
  fociRef: React.RefObject<LightFocusParams[]>;
}) {
  const { world } = useRapier();
  const headRef = useRef<Group>(null);
  const coneRef = useRef<Group>(null);
  const eyeMaterialRef = useRef<MeshStandardMaterial>(null);

  // Drawn cone = detection cone (RF-065): same params as the pure system.
  const coneGeometry = useMemo(
    () => apexConeGeometry(WATCHER_DETECTION_CONFIG.coneAngle, WATCHER_DETECTION_CONFIG.coneDistance),
    [],
  );
  useEffect(() => () => coneGeometry.dispose(), [coneGeometry]);

  // Scratch container (useRef — the react-hooks compiler forbids mutating
  // useMemo-created objects; ref contents mutated inside useFrame only).
  const hysteresisRef = useRef<HysteresisState>(createHysteresisState());
  const scratchRef = useRef({
    eye: new Vector3(),
    forward: new Vector3(),
    target: new Vector3(),
    dir: { x: 0, y: 0, z: 1 },
  });

  /**
   * Occlusion query injected into the pure detection system — the SHARED
   * Rapier filter (E09 part 3): static geometry + declared dynamic
   * occluders block; the player body and loose dynamic props do not.
   */
  const isBlocked = useMemo(() => createOcclusionQuery(world), [world]);

  useFrame((_, delta) => {
    const state = stateRef.current;
    const foci = fociRef.current;
    if (!state || !foci) return;

    const scratch = scratchRef.current;
    const time = (performance.now() / 1000) % SWEEP_PERIOD_S;
    // Triangle-wave sweep: the watcher scans ±SWEEP_HALF_ANGLE around +Z.
    const phase = (time / SWEEP_PERIOD_S) * 4;
    const tri = phase < 2 ? phase : 4 - phase; // 0 → 2 → 0
    const yaw = (tri - 1) * SWEEP_HALF_ANGLE;

    scratch.eye.set(WATCHER_POS[0], WATCHER_POS[1] + WATCHER_DETECTION_CONFIG.eyeHeight, WATCHER_POS[2]);
    scratch.forward.set(Math.sin(yaw), 0, Math.cos(yaw));
    scratch.target.set(playerRuntime.position.x, playerRuntime.position.y, playerRuntime.position.z);
    scratch.dir.x = scratch.forward.x;
    scratch.dir.y = scratch.forward.y;
    scratch.dir.z = scratch.forward.z;

    // Head + cone follow the sweep yaw (refs only — no React state).
    if (headRef.current) headRef.current.rotation.y = yaw;
    if (coneRef.current) coneRef.current.rotation.y = yaw;

    // THREE-CONDITION EVALUATION (pure system, SPEC 07 §0.1; capsule-aware
    // LOS + edge-stable hysteresis — E09 part 3).
    const evalResult = evaluateDetection(scratch.eye, scratch.dir, scratch.target, foci, isBlocked);
    const hyst = stepDetectionHysteresis(
      hysteresisRef.current,
      evalResult.conditionsMet,
      delta,
      WATCHER_DETECTION_CONFIG.hysteresisS,
      WATCHER_DETECTION_CONFIG.hysteresisReleaseGraceS,
    );
    hysteresisRef.current = hyst.state;

    state.inCone = evalResult.inCone;
    state.lineOfSight = evalResult.lineOfSight;
    state.illuminated = evalResult.illuminated;
    state.conditionsMet = evalResult.conditionsMet;
    state.detected = hyst.detected;
    state.confirmedS = hyst.state.confirmedS;
    state.playerPos.x = playerRuntime.position.x;
    state.playerPos.y = playerRuntime.position.y;
    state.playerPos.z = playerRuntime.position.z;

    // Eye glow: idle slate → amber once detection confirms.
    if (eyeMaterialRef.current) {
      eyeMaterialRef.current.emissive.set(hyst.detected ? COLOR_EYE_DETECT : COLOR_EYE_IDLE);
      eyeMaterialRef.current.emissiveIntensity = hyst.detected ? 3 : 1;
    }
  });

  return (
    <group position={WATCHER_POS}>
      {/* Body: plinth + column (graybox for ENM-01, which arrives in part 1). */}
      <mesh position={[0, 0.3, 0]} castShadow>
        <cylinderGeometry args={[0.55, 0.7, 0.6, 10]} />
        <meshStandardMaterial color="#2a2620" roughness={0.7} metalness={0.4} />
      </mesh>
      <mesh position={[0, 1.3, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.35, 1.4, 10]} />
        <meshStandardMaterial color={WORLD_PALETTE.accentSteel} roughness={0.5} metalness={0.5} />
      </mesh>
      {/* Head + eye sweep together (group rotates around Y). */}
      <group ref={headRef} position={[0, WATCHER_DETECTION_CONFIG.eyeHeight, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.32, 16, 12]} />
          <meshStandardMaterial color="#3a4468" roughness={0.4} metalness={0.6} />
        </mesh>
        <mesh position={[0, 0, 0.3]}>
          <boxGeometry args={[0.22, 0.14, 0.12]} />
          <meshStandardMaterial
            ref={eyeMaterialRef}
            color={COLOR_EYE_IDLE}
            emissive={COLOR_EYE_IDLE}
            emissiveIntensity={1}
          />
        </mesh>
      </group>
      {/* Physical light cone: apex at the eye, sweeps with the head. */}
      <group ref={coneRef} position={[0, WATCHER_DETECTION_CONFIG.eyeHeight, 0]}>
        <mesh geometry={coneGeometry}>
          <meshBasicMaterial
            color={COLOR_CONE}
            transparent
            opacity={0.14}
            depthWrite={false}
            side={2 /* DoubleSide */}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Zone reflectors (condition 3 sources): pole + lamp head + SpotLight for
 * the lit look + translucent volume cone reading the SAME params the
 * illumination test uses. Toggling `__setFocus(false)` dims the spotlights
 * and lamp heads (the logical `active` flag drives detection, the visual
 * follows it).
 */
function ZoneFocus({ active }: { active: boolean }) {
  return (
    <>
      {FOCI_BASE.map((focus, i) => (
        <FocusFixture key={`focus.${i}`} focus={focus} active={active} />
      ))}
    </>
  );
}

/** One reflector fixture from its pure params. */
function FocusFixture({ focus, active }: { focus: LightFocusParams; active: boolean }) {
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
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      {/* Lit-volume preview: always-visible translucent cone (the player must
          READ where it is lit — SPEC 07 §0.1 light-volume idea; the E09
          schematic layer later reuses this same data). */}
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
