import { useEffect, useMemo, useRef } from 'react';
import {
  AnimationMixer,
  Color,
  DoubleSide,
  LoopOnce,
  LoopRepeat,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
  type AnimationAction,
} from 'three';
import type { RapierRigidBody } from '@react-three/rapier';
import { useRapier } from '@react-three/rapier';
import { BlenderAsset, useBlenderModel, type NamedNodeMap } from '@/assets-pipeline';
import {
  WATCHER_DETECTION_CONFIG,
  WATCHER_FSM_CONFIG,
  WATCHER_TELEGRAPH_CONFIG,
  type LightFocusParams,
  type WatcherRouteDef,
} from '@/core/config';
import type { WatcherPoint } from '@/core/systems/watcherFsm';
import { isWatcherAcquired } from '@/core/systems/watcherFsm';
import { gameEvents } from '@/core/events';
import { useToolStore } from '@/core/store';

import {
  createHysteresisState,
  evaluateDetection,
  stepDetectionHysteresis,
  type HysteresisState,
} from '@/core/systems/detection';
import { collectIlluminationFoci } from '@/core/systems/reflectorFocus';
import { createOcclusionQuery } from './detectionOcclusion';
import { detectionSuppressed } from './detectionSuppression';
import {
  createWatcherFsmState,
  resolveWatcherClip,
  resetWatcherFsm,
  stepWatcherFsm,
  type WatcherClipDecision,
  type WatcherFsmState,
} from '@/core/systems/watcherFsm';
import { gameNowMs, getGameDelta } from '@/core/time';
import {
  registerWatcherCone,
  suspicionRatio,
  watcherTelegraphVisual,
  type WatcherConeFrameState,
} from '@/core/systems';
import { BaseActor } from './BaseActor';
import { stepSearchYaw } from './watcherSearchMotion';
import { playerRuntime } from './playerRuntime';
import {
  registerDamageVolume,
  setDamageVolumeInside,
  unregisterDamageVolume,
} from './damageVolumeRuntime';

/**
 * Watcher Automaton (ENM-01) — SPEC 07 §1, E09 part 2 (issue #10).
 *
 * A `kinematicPosition` body on `BaseActor` whose whole behavior lives in the
 * `onTick(body, delta)` extension point (SPEC 02 §2 pattern): per frame it
 *
 * 1. evaluates the D-17 detection model (`core/systems/detection.ts`)
 *    against the player, injecting a Rapier raycast as the occlusion query
 *    (core stays scene-free; the entity is where Rapier lives),
 * 2. steps the PURE transition table (`core/systems/watcherFsm.ts`) — the
 *    unit-tested source of truth for states and timers —,
 * 3. applies the result as kinematic movement (patrol waypoint loop at
 *    `patrolSpeedMps`; chase toward the last-seen position at
 *    `chaseSpeedMps`, clamped to `patrolZoneRadiusM` around the route
 *    anchor; search = walk to the last-seen spot and sweep the head), and
 * 4. drives one AnimationMixer from the FSM clip mapping (frame-side
 *    mutation only — no React state in the frame loop, AGENTS.md rule 1),
 * 5. on its OWN confirmed detection shrieks: `shriek` clip + Diapasón lock
 *    (`toolStore.lockTool`, 5 s game clock) + chain-alert broadcast
 *    (`watcher:shrieked` — other Watchers within 15 m enter `alert`), and
 * 6. feeds the shared damage registry while the cone holds the player in
 *    alert/chase (E05 harmony path, `watcher-cone` 15/s).
 *
 * The movement body mounts NO collider (SPEC 07 §0: enemies never push
 * Kael; blocking a passage is a separate fixed collider from level data).
 *
 * Data-driven: waypoints come from `WatcherRouteDef` (level data) and every
 * tunable from `WATCHER_FSM_CONFIG` / `WATCHER_DETECTION_CONFIG` — nothing
 * behavior-related is hardcoded here.
 *
 * Dev bridge (DEV only): `__watchers[id]()` → FSM state + detection inputs.
 */

/** Root node of the enemy.watcher clone (mixer binding anchor). */
const WATCHER_ROOT_NODE = 'FUR_ENM_01_Watcher';
/** Cone/eye anchor bone: detection projects from here (SPEC 07 §1 asset). */
const LAMP_HEAD_NODE = 'LampHead';
/** Tail of the `stunned` phase that plays the `recover` one-shot (s). */
const RECOVER_WINDOW_S = 1;

/** Scratch three objects (module constants — no per-frame allocations). */
const UP = new Vector3(0, 1, 0);
const _eye = new Vector3();
const _forward = new Vector3();
const _target = new Vector3();
const _lamp = new Vector3();
const _quat = new Quaternion();
/** Telegraph colors resolved ONCE from config (lerped per frame, in place). */
const _idleColor = new Color(WATCHER_TELEGRAPH_CONFIG.colorIdle);
const _suspiciousColor = new Color(WATCHER_TELEGRAPH_CONFIG.colorSuspicious);
const _alertColor = new Color(WATCHER_TELEGRAPH_CONFIG.colorAlert);
const _coneColor = new Color();

/**
 * Collects the LampHead mesh materials, CLONED per instance (SkeletonUtils
 * clones share materials — one watcher's alert glow must not light every
 * other watcher). Returns null when the node is absent; empty materials are
 * skipped. Idempotent: pass the previous array to keep the clones stable.
 */
function collectLampMaterials(node: Mesh | undefined, previous: Material[] | null): Material[] | null {
  if (!node || previous) return previous;
  const clones: Material[] = [];
  node.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((source) => {
        const clone = source.clone();
        clones.push(clone);
        return clone;
      });
    } else {
      const clone = mesh.material.clone();
      mesh.material = clone; // swap in the per-instance material
      clones.push(clone);
    }
  });
  return clones;
}

/**
 * Applies the telegraph ramp to the cloned LampHead materials (issue #186):
 * emissive color lerped idle → suspicious → alert and intensity from the
 * telegraph values. Materials without an `emissive` property (unlit) are
 * skipped — the ramp degrades gracefully to the cone alone.
 */
function applyLampEmissive(materials: Material[] | null, color: Color, intensity: number): void {
  if (!materials) return;
  for (const material of materials) {
    const standard = material as MeshStandardMaterial;
    if (!standard.emissive) continue;
    standard.emissive.copy(color);
    standard.emissiveIntensity = intensity;
  }
}

/** Ring-ride orbit (boss arena F2, E16 part 4 — SPEC 08 §3): the watcher's
    world position tracks a rotating carrier ring around this axis. */
export interface WatcherOrbitDef {
  centerX: number;
  centerZ: number;
  /** Signed angular speed of the host ring, rad/s. */
  angularSpeedRadPerS: number;
}

export interface WatcherAutomatonProps {
  /** Unique id (store registration + dev bridge key). */
  id: string;
  /** Patrol route + mount data (level data; see `WatcherRouteDef`). */
  route: WatcherRouteDef;
  /** Zone light foci for detection condition 3 (mutated live by the scene). */
  foci?: readonly LightFocusParams[];
  /**
   * Optional RING RIDE (F2 boss watchers): route waypoints and anchors are
   * rotated about the orbit axis by the accumulated ring angle, so the
   * watcher's whole behavior (patrol loop, chase zone clamp) rides the
   * rotating ring exactly — positions track the rings per RF-071.
   */
  orbit?: WatcherOrbitDef;
  /**
   * Dynamic ground height at `(x, z)` (default: static `route.groundY`).
   * The F2 watchers stand on TILTING rings, so their mount height follows
   * the tilted deck plane each frame.
   */
  groundYAt?: (x: number, z: number) => number;
}

export function WatcherAutomaton({ id, route, foci = [], orbit, groundYAt }: WatcherAutomatonProps) {
  const { world } = useRapier();
  const model = useBlenderModel('enemy.watcher');

  // --- Frame-loop state (refs only — AGENTS.md rule 1) --------------------
  const nodesRef = useRef<NamedNodeMap | null>(null);
  const mixerRef = useRef<AnimationMixer | null>(null);
  const actionsRef = useRef<Partial<Record<WatcherClipDecision['clip'], AnimationAction>>>({});
  const currentClipRef = useRef<WatcherClipDecision['clip'] | null>(null);
  // Initial values computed OUTSIDE the refs (react-hooks/refs: no ref
  // reads during render).
  const initialFsm = createWatcherFsmState();
  const initialYaw = route.initialYaw ?? initialYawToFirstWaypoint(route);
  const fsmRef = useRef<WatcherFsmState>(createWatcherFsmState());
  const hysteresisRef = useRef<HysteresisState>(createHysteresisState());
  /**
   * Condition-3 scratch: the scene's static foci PLUS the live reflector
   * foci registered in `core/systems/reflectorFocus` (E13 part 2 — D-17: a
   * reflector is a light source with LOS). Rebuilt in place each tick —
   * no per-frame allocation (AGENTS rule 1).
   */
  const illuminationFociRef = useRef<LightFocusParams[]>([]);
  /** Per-instance clones of the LampHead materials (emissive ramp target). */
  const lampMaterialsRef = useRef<Material[] | null>(null);
  const waypointIndexRef = useRef(0);
  const yawRef = useRef(initialYaw);
  const pulseRef = useRef<{ origin: WatcherPoint; radius: number } | null>(null);
  /** Latest chain-alert shriek origin (consumed once inside the tick). */
  const chainShriekRef = useRef<WatcherPoint | null>(null);
  const debugRef = useRef<WatcherDebugState>({
    fsm: initialFsm,
    inCone: false,
    lineOfSight: false,
    illuminated: false,
    detected: false,
    confirmedS: 0,
    targetVisible: false,
    waypointIndex: 0,
    yaw: initialYaw,
    damaging: false,
    shrieked: false,
    shriekCount: 0,
  });

  const groundY = route.groundY ?? 0;
  /** Dynamic ground height (tilted deck plane) or the static mount height. */
  const groundAt = groundYAt ?? (() => groundY);
  // Ring-ride orbit frame (frame-only; angle accumulates ω·dt per tick).
  const orbitFrameRef = useRef<OrbitFrame | null>(
    orbit ? { centerX: orbit.centerX, centerZ: orbit.centerZ, angle: 0 } : null,
  );
  const orbitSpeedRef = useRef(orbit?.angularSpeedRadPerS ?? 0);

  // --- Asset binding (same route as KaelModel / WatcherClipViewer) --------
  const handleNodes = (nodes: NamedNodeMap) => {
    nodesRef.current = nodes;
    // Issue #186: clone the LampHead materials per instance so this
    // watcher's emissive ramp never leaks into other watchers (the
    // SkeletonUtils clone shares materials by reference).
    lampMaterialsRef.current = collectLampMaterials(
      nodes[LAMP_HEAD_NODE] as Mesh | undefined,
      lampMaterialsRef.current,
    );
    if (mixerRef.current || !nodes[WATCHER_ROOT_NODE]) return;
    mixerRef.current = new AnimationMixer(nodes[WATCHER_ROOT_NODE]);
  };

  useEffect(
    () => () => {
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
      actionsRef.current = {};
      currentClipRef.current = null;
      nodesRef.current = null;
    },
    [],
  );

  // --- Event bus latches (consumed inside the tick) ------------------------
  useEffect(
    () =>
      gameEvents.on('pulse:released', (payload) => {
        pulseRef.current = { origin: payload.origin, radius: payload.radius };
      }),
    [],
  );
  // SPEC 07 §0: every Watcher returns to patrol on player respawn.
  useEffect(
    () =>
      gameEvents.on('player:died', () => {
        fsmRef.current = resetWatcherFsm(fsmRef.current);
        hysteresisRef.current = createHysteresisState();
      }),
    [],
  );
  // Chain alert (SPEC 07 §1 "al detectar… alerta a Vigías en 15 m"): latch
  // the shriek origin; the tick resolves the radius against THIS body's
  // position (an edge input to the FSM — chained watchers never re-shriek).
  useEffect(
    () =>
      gameEvents.on('watcher:shrieked', ({ origin }) => {
        chainShriekRef.current = { x: origin.x, y: origin.y, z: origin.z };
      }),
    [],
  );
  // Watcher-cone damage (SPEC 05 §1.1 `watcher-cone` / SPEC 07 §0): reuse
  // the E05 damage registry so the single DamageVolumeCoordinator ticks the
  // harmony store exactly once per frame with everyone else's sources.
  useEffect(() => {
    registerDamageVolume(id, 'watcher-cone');
    return () => unregisterDamageVolume(id);
  }, [id]);

  // Schematic Vision cone registration (RF-065, E09 part 5): the drawn cone
  // reads the SAME detection constants (`WATCHER_DETECTION_CONFIG`) and a
  // mutable frame state written inside `onTick` from the very eye/yaw/FSM
  // values the detection used — never a parallel approximation. Mount-time
  // registration only; the scene's Vision layer renders it while active.
  const coneFrameStateRef = useRef<WatcherConeFrameState>({
    eyeX: route.waypoints[0][0],
    eyeY: groundY + WATCHER_DETECTION_CONFIG.eyeHeight,
    eyeZ: route.waypoints[0][1],
    yaw: initialYaw,
    state: initialFsm.state,
    suspicion: 0,
  });
  useEffect(() => {
    return registerWatcherCone({
      id,
      angle: WATCHER_DETECTION_CONFIG.coneAngle,
      distance: WATCHER_DETECTION_CONFIG.coneDistance,
      state: coneFrameStateRef.current,
    });
  }, [id]);

  /** Resolves (and caches) the mixer action for a clip; null if not bound. */
  const ensureAction = (clip: WatcherClipDecision['clip']): AnimationAction | null => {
    const mixer = mixerRef.current;
    if (!mixer) return null;
    let action = actionsRef.current[clip];
    if (!action) {
      const clipData = model.animations.find((a) => a.name === clip);
      if (!clipData) return null;
      action = mixer.clipAction(clipData);
      actionsRef.current[clip] = action;
    }
    return action;
  };

  // --- Occlusion query (shared Rapier filter: static geometry + declared
  //     dynamic occluders; player body excluded — E09 part 3 semantics) ----
  const isBlocked = useMemo(() => createOcclusionQuery(world), [world]);

  // --- Normal-vision telegraph volume (issue #186) -------------------------
  // The SAME spherical-cap shape as the Schematic Vision cone (slant ≤ reach
  // AND angle ≤ half angle — `isInsideCone` geometry), rendered as a subtle
  // translucent lamp light so the cone is readable OUTSIDE Vision. Mounted
  // as a body child at the eye height: the kinematic body rotation carries
  // it with the yaw — the fill is mutated per frame from the telegraph
  // values (material writes only, no React state, AGENTS.md rule 1).
  const lampCone = useMemo(() => {
    const geometry = new SphereGeometry(
      WATCHER_DETECTION_CONFIG.coneDistance,
      24,
      6,
      0,
      Math.PI * 2,
      0,
      WATCHER_DETECTION_CONFIG.coneAngle / 2,
    );
    geometry.rotateX(Math.PI / 2); // cap pole +Y → +Z (opens toward +Z)
    const material = new MeshBasicMaterial({
      color: WATCHER_TELEGRAPH_CONFIG.colorIdle,
      transparent: true,
      opacity: WATCHER_TELEGRAPH_CONFIG.coneOpacityIdle,
      side: DoubleSide,
      depthWrite: false,
    });
    return { geometry, material };
  }, []);
  // The frame loop mutates the material THROUGH A REF (react-hooks
  // immutability: render-scope values are never modified after render).
  const lampConeMaterialRef = useRef(lampCone.material);
  useEffect(
    () => () => {
      lampCone.geometry.dispose();
      lampCone.material.dispose();
    },
    [lampCone],
  );

  // --- Per-frame behavior (the SPEC 02 §2 extension point) -----------------
  const onTick = (body: RapierRigidBody) => {
    // Simulation delta (RF-137): the FSM freezes while paused/hidden.
    const delta = getGameDelta();
    if (delta === 0) return;

    const pos = body.translation();

    // Ring-ride orbit advance (RF-071): accumulate the host ring's angle;
    // all route-frame targets below are rotated through `orbitFrame`.
    const orbitFrame = orbitFrameRef.current;
    if (orbitFrame) orbitFrame.angle += orbitSpeedRef.current * delta;

    // 1. DETECTION (D-17). Eye from the LampHead bone (fallback: config eye
    //    height), forward from the current yaw, target = player capsule.
    let eyeY = pos.y + WATCHER_DETECTION_CONFIG.eyeHeight;
    const lamp = nodesRef.current?.[LAMP_HEAD_NODE];
    if (lamp) {
      lamp.getWorldPosition(_lamp);
      eyeY = _lamp.y;
    }
    _eye.set(pos.x, eyeY, pos.z);
    _forward.set(Math.sin(yawRef.current), 0, Math.cos(yawRef.current));
    _target.set(playerRuntime.position.x, playerRuntime.position.y, playerRuntime.position.z);

    const detection = evaluateDetection(
      _eye,
      _forward,
      _target,
      collectIlluminationFoci(foci, illuminationFociRef.current),
      isBlocked,
    );
    // Generic suppression (issue #129): while a scene effect denies the eye
    // (e.g. the boss dome-reflector blind), confirmation and acquired
    // visibility BOTH fail — the FSM loses the target through its normal
    // release timers and an acquired watcher stops its cone drain at once.
    const suppressed = detectionSuppressed();
    const hyst = stepDetectionHysteresis(
      hysteresisRef.current,
      detection.conditionsMet && !suppressed,
      delta,
      WATCHER_DETECTION_CONFIG.hysteresisS,
      WATCHER_DETECTION_CONFIG.hysteresisReleaseGraceS,
    );
    hysteresisRef.current = hyst.state;
    // Acquired-mode visibility: cone + LOS, no illumination (SPEC 07 §0.1 —
    // shadow only protects BEFORE detection).
    const targetVisible = detection.inCone && detection.lineOfSight && !suppressed;

    // Pulse stun edge: distance check inside the tick (body position here).
    const pulse = pulseRef.current;
    pulseRef.current = null;
    const stunned =
      pulse !== null && Math.hypot(pulse.origin.x - pos.x, pulse.origin.z - pos.z) <= pulse.radius;

    // Chain-alert edge: a shriek heard within `chainAlertRadiusM` (XZ) turns
    // this watcher alert — only honored from patrol, per the pure table.
    const chainShriek = chainShriekRef.current;
    chainShriekRef.current = null;
    const chainAlerted =
      chainShriek !== null &&
      fsmRef.current.state === 'patrol' &&
      Math.hypot(chainShriek.x - pos.x, chainShriek.z - pos.z) <=
        WATCHER_FSM_CONFIG.chainAlertRadiusM;

    // 2. FSM STEP (pure, unit-tested transition table).
    const previousFsm = fsmRef.current;
    fsmRef.current = stepWatcherFsm(
      fsmRef.current,
      { detected: hyst.detected, targetVisible, stunned, chainAlerted },
      delta,
    );
    const fsm = fsmRef.current;

    // Debug mirror (RNF-012, issue #20 part 6): publish FSM state EDGES to
    // the bus — the debug store mirrors them for the extended DebugPanel.
    if (fsm.state !== previousFsm.state) {
      gameEvents.emit('enemy:fsm-changed', { id, kind: 'watcher', state: fsm.state });
    }

    // Stun-state edge broadcast (E16 #17, SPEC 08 §3): the boss F2 opening
    // co-condition tracks continuous neutralization off these flips. Edges
    // only — one event per transition, never per frame.
    const stunnedNow = fsm.state === 'stunned';
    if (stunnedNow !== (previousFsm.state === 'stunned')) {
      gameEvents.emit('watcher:stun-changed', { watcherId: id, stunned: stunnedNow });
    }

    // Shriek edge (SPEC 07 §1): THIS watcher confirmed the detection itself
    // (`shrieked` set by the table) → shriek clip + Diapasón lock (5 s, game
    // clock — RF-008) + chain-alert broadcast. `lockTool` is idempotent while
    // locked, so several simultaneous shrieks never extend the lock.
    if (fsm.state === 'alert' && previousFsm.state !== 'alert' && fsm.shrieked) {
      useToolStore.getState().lockTool(gameNowMs());
      gameEvents.emit('watcher:shrieked', {
        origin: { x: pos.x, y: groundAt(pos.x, pos.z), z: pos.z },
      });
      debugRef.current.shriekCount += 1;
    }

    // Damage window (SPEC 07 §1 "15/s mientras el cono mantiene al jugador
    // en alerta o persecución"): acquired state + cone + line of sight.
    // Written into the shared damage registry; the coordinator applies it.
    const damaging = isWatcherAcquired(fsm.state) && targetVisible;
    setDamageVolumeInside(id, damaging);

    // Refresh the last-seen anchor while the chase can see the target.
    if (fsm.state === 'chase' && targetVisible) {
      fsm.lastSeen = { ...playerRuntime.position };
    }

    // 3. MOVEMENT per state (kinematic; never pushes the player). Route
    //    targets resolve through the orbit frame (ring ride) and the mount
    //    height follows the (possibly tilted) deck plane.
    const gy = groundAt(pos.x, pos.z);
    if (fsm.state === 'patrol') {
      tickPatrol(body, route, waypointIndexRef, yawRef, delta, gy, orbitFrame);
    } else if (fsm.state === 'chase') {
      tickChase(body, fsm, yawRef, delta, gy, route, orbitFrame);
    } else if (fsm.state === 'search') {
      tickSearch(body, fsm, yawRef, delta, gy, route, orbitFrame);
    }
    // alert / stunned: hold position — the clips carry the in-place motion.
    // A ring rider also rotates with the ring (yaw drifts by the same ω·dt).
    if (orbitFrame) yawRef.current += orbitSpeedRef.current * delta;

    // 4. ANIMATION from the FSM mapping (cross-fade, refs only).
    const decision = resolveWatcherClip(fsm, RECOVER_WINDOW_S);
    applyClip(mixerRef, actionsRef, currentClipRef, decision, delta, ensureAction);

    // Dev telemetry (mutated in place; read via `__watchers[id]()`).
    const debug = debugRef.current;
    debug.fsm = fsm;
    debug.inCone = detection.inCone;
    debug.lineOfSight = detection.lineOfSight;
    debug.illuminated = detection.illuminated;
    debug.detected = hyst.detected;
    debug.confirmedS = hyst.state.confirmedS;
    debug.targetVisible = targetVisible;
    debug.waypointIndex = waypointIndexRef.current;
    debug.yaw = yawRef.current;
    debug.damaging = damaging;
    debug.shrieked = fsm.shrieked;

    // Telegraph ramp (issue #186): suspicion buildup from the SAME hysteresis
    // accumulator the detection confirmed against, plus the FSM phase →
    // lamp-cone fill + LampHead emissive (frame-side material writes only).
    const suspicion = suspicionRatio(hyst.state.confirmedS, WATCHER_DETECTION_CONFIG.hysteresisS);
    const telegraph = watcherTelegraphVisual(fsm.state, suspicion);
    if (telegraph.acquired) {
      _coneColor.copy(_alertColor);
    } else {
      _coneColor.copy(_idleColor).lerp(_suspiciousColor, telegraph.suspicion);
    }
    const lampMaterial = lampConeMaterialRef.current;
    if (lampMaterial) {
      lampMaterial.color.copy(_coneColor);
      lampMaterial.opacity = telegraph.coneOpacity;
    }
    applyLampEmissive(lampMaterialsRef.current, _coneColor, telegraph.lampIntensity);

    // Schematic Vision cone pose (RF-065): mirror the SAME detection inputs
    // (eye anchor, yaw) + the FSM phase + suspicion — mutated in place.
    const cone = coneFrameStateRef.current;
    cone.eyeX = _eye.x;
    cone.eyeY = _eye.y;
    cone.eyeZ = _eye.z;
    cone.yaw = yawRef.current;
    cone.state = fsm.state;
    cone.suspicion = suspicion;
  };

  if (import.meta.env.DEV) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {
      const bridge = globalThis as unknown as Record<string, unknown>;
      const registry = (bridge.__watchers ??= {}) as Record<string, unknown>;
      registry[id] = () => ({ ...debugRef.current, fsm: { ...debugRef.current.fsm } });
      return () => {
        delete registry[id];
      };
    }, [id]);
  }

  return (
    <BaseActor
      id={id}
      kind="actor"
      bodyType="kinematicPosition"
      position={[route.waypoints[0][0], groundY, route.waypoints[0][1]]}
      onTick={onTick}
    >
      {/* Visual only — no collider: watchers never push the player. */}
      <BlenderAsset asset="enemy.watcher" onNodesReady={handleNodes} />
      {/* Normal-vision lamp cone (issue #186): subtle detection-volume
          telegraph at the eye height, rotated by the kinematic body. */}
      <mesh
        geometry={lampCone.geometry}
        material={lampCone.material}
        position={[0, WATCHER_DETECTION_CONFIG.eyeHeight, 0]}
        frustumCulled={false}
      />
    </BaseActor>
  );
}

/** Dev-bridge payload (mutated in place per frame — never React state). */
interface WatcherDebugState {
  fsm: WatcherFsmState;
  inCone: boolean;
  lineOfSight: boolean;
  illuminated: boolean;
  detected: boolean;
  confirmedS: number;
  targetVisible: boolean;
  waypointIndex: number;
  yaw: number;
  /** Cone damage currently applied (acquired + cone + LOS, SPEC 07 §1). */
  damaging: boolean;
  /** This watcher's alert came from its own detection (shriek owner). */
  shrieked: boolean;
  /** How many shriek edges this watcher has fired (dev telemetry). */
  shriekCount: number;
}

// ---------------------------------------------------------------------------
// Movement (entity-side application of the FSM state)
// ---------------------------------------------------------------------------

/** Mutable yaw handle shared by the helpers. */
type YawRef = { current: number };

/** Ring-ride orbit frame (accumulated angle about a world axis point). */
export interface OrbitFrame {
  centerX: number;
  centerZ: number;
  /** Accumulated ring angle, rad. */
  angle: number;
}

/**
 * Resolves a route-frame point into world space through the orbit frame
 * (identity without a frame — the standard ground watcher case).
 */
function orbitPoint(
  frame: OrbitFrame | null,
  x: number,
  z: number,
): { x: number; z: number } {
  if (!frame || frame.angle === 0) return { x, z };
  const dx = x - frame.centerX;
  const dz = z - frame.centerZ;
  const cos = Math.cos(frame.angle);
  const sin = Math.sin(frame.angle);
  return {
    x: frame.centerX + dx * cos - dz * sin,
    z: frame.centerZ + dx * sin + dz * cos,
  };
}

/** Yaw at mount when `initialYaw` is absent: face the first patrol leg. */
function initialYawToFirstWaypoint(route: WatcherRouteDef): number {
  const [ax, az] = route.waypoints[0];
  const [bx, bz] = route.waypoints[1] ?? route.waypoints[0];
  const dx = bx - ax;
  const dz = bz - az;
  return Math.hypot(dx, dz) < 1e-4 ? 0 : Math.atan2(dx, dz);
}

/** Patrol: advance the waypoint loop at the route's patrol speed. */
function tickPatrol(
  body: RapierRigidBody,
  route: WatcherRouteDef,
  waypointIndexRef: { current: number },
  yawRef: YawRef,
  delta: number,
  groundY: number,
  orbitFrame: OrbitFrame | null,
): void {
  const waypoints = route.waypoints;
  const [wx, wz] = waypoints[waypointIndexRef.current];
  const target = orbitPoint(orbitFrame, wx, wz);
  const tx = target.x;
  const tz = target.z;
  const pos = body.translation();
  const dx = tx - pos.x;
  const dz = tz - pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= WATCHER_FSM_CONFIG.waypointReachRadiusM) {
    waypointIndexRef.current = (waypointIndexRef.current + 1) % waypoints.length;
    return;
  }
  // Intro tuning (SPEC 09 §N4): a route may ship a SLOWER patrol speed —
  // level-data override, global FSM config stays the default.
  const speed = route.patrolSpeedMps ?? WATCHER_FSM_CONFIG.patrolSpeedMps;
  moveAndFace(
    body,
    pos.x + (dx / dist) * speed * delta,
    pos.z + (dz / dist) * speed * delta,
    Math.atan2(dx, dz),
    yawRef,
    delta,
    groundY,
  );
}

/** Chase: toward the last-seen/live target at `chaseSpeedMps`, zone-clamped. */
function tickChase(
  body: RapierRigidBody,
  fsm: WatcherFsmState,
  yawRef: YawRef,
  delta: number,
  groundY: number,
  route: WatcherRouteDef,
  orbitFrame: OrbitFrame | null,
): void {
  const live: WatcherPoint = fsm.lastSeen ?? playerRuntime.position;
  // The anchor rides the ring too (chase targets are world-space snapshots
  // of a moving frame — rotate them through the accumulated ring angle).
  const anchored = orbitPoint(orbitFrame, live.x, live.z);
  const anchor: WatcherPoint = { x: anchored.x, y: live.y, z: anchored.z };
  const pos = body.translation();
  const dx = anchor.x - pos.x;
  const dz = anchor.z - pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist >= 0.6) {
    const step = Math.min(WATCHER_FSM_CONFIG.chaseSpeedMps * delta, dist);
    moveAndFace(body, pos.x + (dx / dist) * step, pos.z + (dz / dist) * step, Math.atan2(dx, dz), yawRef, delta, groundY);
  } else {
    faceOnly(body, Math.atan2(dx, dz), yawRef, delta, groundY);
  }
  // SPEC 07 §1 "No puede salir de su zona": clamp to the patrol radius
  // around the route anchor (waypoint 0, rotated through the orbit frame).
  const [wx0, wz0] = route.waypoints[0];
  const zone = orbitPoint(orbitFrame, wx0, wz0);
  const ax = zone.x;
  const az = zone.z;
  const zx = pos.x - ax;
  const zz = pos.z - az;
  const zDist = Math.hypot(zx, zz);
  if (zDist > WATCHER_FSM_CONFIG.patrolZoneRadiusM) {
    const k = WATCHER_FSM_CONFIG.patrolZoneRadiusM / zDist;
    body.setNextKinematicTranslation({ x: ax + zx * k, y: groundY, z: az + zz * k });
  }
}

/**
 * Search: walk to the last-seen spot, THEN sweep the head looking around.
 * Issue #186 fix: the sweep no longer overwrites the yaw every frame while
 * walking (that snapped the rotation on entering `search` and jittered while
 * moving). The pure `stepSearchYaw` contract guarantees yaw continuity:
 * turn-rate-limited facing while approaching, turn-rate-limited sweep after
 * arrival — never more than `turnRateRadS * delta` per frame in either
 * regime (regression-tested in `watcherSearchMotion.test.ts`).
 */
function tickSearch(
  body: RapierRigidBody,
  fsm: WatcherFsmState,
  yawRef: YawRef,
  delta: number,
  groundY: number,
  route: WatcherRouteDef,
  orbitFrame: OrbitFrame | null,
): void {
  if (!fsm.lastSeen) return;
  const pos = body.translation();
  const seen = orbitPoint(orbitFrame, fsm.lastSeen.x, fsm.lastSeen.z);
  const dx = seen.x - pos.x;
  const dz = seen.z - pos.z;
  const dist = Math.hypot(dx, dz);
  const baseYaw = dist > 1e-3 ? Math.atan2(dx, dz) : yawRef.current;
  if (dist > WATCHER_FSM_CONFIG.searchArrivalRadiusM) {
    const speed = route.patrolSpeedMps ?? WATCHER_FSM_CONFIG.patrolSpeedMps;
    const step = Math.min(speed * delta, dist - WATCHER_FSM_CONFIG.searchArrivalRadiusM);
    moveAndFace(body, pos.x + (dx / dist) * step, pos.z + (dz / dist) * step, baseYaw, yawRef, delta, groundY);
    return;
  }
  // Arrived: sweep smoothly (the yaw update itself is pure + tested).
  yawRef.current = stepSearchYaw(yawRef.current, dist, baseYaw, fsm.stateTimeS, delta);
  _quat.setFromAxisAngle(UP, yawRef.current);
  body.setNextKinematicRotation(_quat);
}

/** Shared translate + rotate: smooth yaw at the configured turn rate. */
function moveAndFace(
  body: RapierRigidBody,
  x: number,
  z: number,
  targetYaw: number,
  yawRef: YawRef,
  delta: number,
  groundY: number,
): void {
  body.setNextKinematicTranslation({ x, y: groundY, z });
  faceOnly(body, targetYaw, yawRef, delta, groundY);
}

/** Rotate in place toward `targetYaw` at `turnRateRadS` (no translation). */
function faceOnly(
  body: RapierRigidBody,
  targetYaw: number,
  yawRef: YawRef,
  delta: number,
  groundY: number,
): void {
  let diff = targetYaw - yawRef.current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const maxTurn = WATCHER_FSM_CONFIG.turnRateRadS * delta;
  yawRef.current += Math.max(-maxTurn, Math.min(maxTurn, diff));
  _quat.setFromAxisAngle(UP, yawRef.current);
  body.setNextKinematicRotation(_quat);
  // Keep the mount height (kinematic bodies drift nothing, but be explicit).
  const pos = body.translation();
  if (Math.abs(pos.y - groundY) > 1e-4) {
    body.setNextKinematicTranslation({ x: pos.x, y: groundY, z: pos.z });
  }
}

// ---------------------------------------------------------------------------
// Animation application (mixer cross-fade, refs only)
// ---------------------------------------------------------------------------

/**
 * Cross-fades to the mapped clip and applies its playback speed. `chase` and
 * `search` reuse existing clips at different tempos (no dedicated clips yet —
 * documented deviation, SPEC 07 §1 / `resolveWatcherClip`).
 */
function applyClip(
  mixerRef: { current: AnimationMixer | null },
  actionsRef: { current: Partial<Record<WatcherClipDecision['clip'], AnimationAction>> },
  currentClipRef: { current: WatcherClipDecision['clip'] | null },
  decision: WatcherClipDecision,
  delta: number,
  ensure: (clip: WatcherClipDecision['clip']) => AnimationAction | null,
): void {
  const mixer = mixerRef.current;
  if (!mixer) return;
  mixer.update(delta);
  const action = ensure(decision.clip);
  if (!action) return;
  if (decision.clip !== currentClipRef.current) {
    const prev = currentClipRef.current ? actionsRef.current[currentClipRef.current] : null;
    action.reset();
    action.setLoop(decision.mode === 'loop' ? LoopRepeat : LoopOnce, Infinity);
    if (decision.mode === 'once') action.clampWhenFinished = true;
    action.fadeIn(decision.crossfadeS).play();
    prev?.fadeOut(decision.crossfadeS);
    currentClipRef.current = decision.clip;
  }
  action.setEffectiveTimeScale(decision.speed);
}
