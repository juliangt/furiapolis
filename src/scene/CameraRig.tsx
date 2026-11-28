import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useRapier } from '@react-three/rapier';
import { Ray } from '@dimforge/rapier3d-compat';
import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';
import {
  CAMERA_CONFIG,
  ORBIT_STICK_SPEED,
  PLAYER_CAMERA_CONFIG,
  SPAWN_CONFIG,
  VISION_CONFIG,
} from '@/core/config';
import type { CameraModeDefinition, CameraModeId } from '@/core/config/camera.config';
import {
  attachOrbitInput,
  attachPointerLock,
  detachOrbitInput,
  readOrbitInput,
  setMouseGateSource,
} from '@/core/input';
import { useGameStore, usePhotoModeStore, useSettingsStore } from '@/core/store';
import { PhotoModeCamera } from './PhotoModeCamera';
import { gameEvents } from '@/core/events';
import { getGameDelta } from '@/core/time';
import { playerRuntime } from '@/entities/playerRuntime';
import { visionMixState } from './vision/visionMix';
import { blendFov } from './vision/visionBackdropMath';
import {
  approachYaw,
  boomDistance,
  boomOffset,
  cameraRightXZ,
  clampPitch,
  integrateAngle,
  invertedPivotLift,
  movementYaw,
  approachBoomDistance,
  smoothingAlpha,
} from './orbitalCameraMath';
import { blocksSolidRay } from './raycastFilters';
import {
  cameraImpactFovKickDeg,
  cameraImpactShakeOffsetM,
  createCameraImpactState,
  damageImpactScale,
  stepCameraImpact,
  triggerCameraImpact,
} from './cameraImpactMath';

interface ScriptedPose {
  position: [number, number, number];
  target: [number, number, number];
}

/**
 * Resuelve la pose deseada de un modo "scripted" en el instante `time`.
 * `dolly` (E17 part 4) — glide eased de `positionFrom → positionTo` sobre
 * `durationS` (smoothstep, luego mantiene el keyframe final); sin dolly,
 * `drift` orbita; sin nada → trípode virtual (pose fija con suavizado).
 */
function resolveScriptedPose(mode: CameraModeDefinition, time: number): ScriptedPose {
  const dolly = mode.dolly;
  if (dolly) {
    const t = Math.min(time / dolly.durationS, 1);
    const e = t * t * (3 - 2 * t); // smoothstep
    return {
      position: [
        dolly.positionFrom[0] + (dolly.positionTo[0] - dolly.positionFrom[0]) * e,
        dolly.positionFrom[1] + (dolly.positionTo[1] - dolly.positionFrom[1]) * e,
        dolly.positionFrom[2] + (dolly.positionTo[2] - dolly.positionFrom[2]) * e,
      ],
      target: [
        dolly.targetFrom[0] + (dolly.targetTo[0] - dolly.targetFrom[0]) * e,
        dolly.targetFrom[1] + (dolly.targetTo[1] - dolly.targetFrom[1]) * e,
        dolly.targetFrom[2] + (dolly.targetTo[2] - dolly.targetFrom[2]) * e,
      ],
    };
  }
  const drift = mode.drift;
  if (!drift) return { position: mode.position, target: mode.target };
  const angle = time * drift.angularSpeed;
  const height = drift.baseHeight + Math.sin(time * drift.bobSpeed) * drift.bobAmplitude;
  return {
    position: [Math.cos(angle) * drift.radius, height, Math.sin(angle) * drift.radius],
    target: mode.target,
  };
}

/**
 * Cámara dirigida por configuración. Se remonta en cada cambio de modo
 * (key={modeId} desde CameraRig) → estado interno limpio y colocación
 * instantánea; luego amortigua hacia la pose deseada cada frame.
 */
function ScriptedCamera({ mode }: { mode: CameraModeDefinition }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const elapsed = useRef(0);
  const desiredPosition = useMemo(() => new Vector3(), []);
  const desiredTarget = useMemo(() => new Vector3(), []);
  const currentTarget = useMemo(() => new Vector3(...mode.target), [mode]);

  useEffect(() => {
    const pose = resolveScriptedPose(mode, 0);
    camera.position.set(...pose.position);
    currentTarget.set(...pose.target);
    camera.lookAt(currentTarget);
  }, [camera, currentTarget, mode]);

  useFrame((_, delta) => {
    elapsed.current += delta;
    const pose = resolveScriptedPose(mode, elapsed.current);
    desiredPosition.set(...pose.position);
    desiredTarget.set(...pose.target);
    // Amortiguación exponencial independiente del framerate.
    const alpha = 1 - Math.exp(-mode.damping * delta);
    camera.position.lerp(desiredPosition, alpha);
    currentTarget.lerp(desiredTarget, alpha);
    camera.lookAt(currentTarget);
  });

  return null;
}

/**
 * Player-follow scripted camera (E17 part 1, issue #18): holds a fixed
 * offset RELATIVE to the player capsule (`followOffset` in the mode
 * definition), damped — the N8 access elevator ride moves its rider, so a
 * static scripted pose can't frame it. Same frame discipline as
 * ScriptedCamera: mutate three.js objects, zero per-tick allocation.
 */
function FollowPlayerCamera({ mode }: { mode: CameraModeDefinition }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const follow = mode.followOffset!;
  const currentTarget = useMemo(() => new Vector3(), []);
  const desiredPosition = useMemo(() => new Vector3(), []);
  const desiredTarget = useMemo(() => new Vector3(), []);

  useEffect(() => {
    // Snap on mount (mode change remounts via key).
    currentTarget.set(
      playerRuntime.position.x,
      playerRuntime.position.y + follow.targetLift,
      playerRuntime.position.z,
    );
    camera.position.set(
      playerRuntime.position.x + follow.position[0],
      playerRuntime.position.y + follow.position[1],
      playerRuntime.position.z + follow.position[2],
    );
    camera.lookAt(currentTarget);
  }, [camera, currentTarget, follow]);

  useFrame((_, delta) => {
    desiredPosition.set(
      playerRuntime.position.x + follow.position[0],
      playerRuntime.position.y + follow.position[1],
      playerRuntime.position.z + follow.position[2],
    );
    desiredTarget.set(
      playerRuntime.position.x,
      playerRuntime.position.y + follow.targetLift,
      playerRuntime.position.z,
    );
    const alpha = 1 - Math.exp(-mode.damping * delta);
    camera.position.lerp(desiredPosition, alpha);
    currentTarget.lerp(desiredTarget, alpha);
    camera.lookAt(currentTarget);
  });

  return null;
}

/** Safety gap between the camera and the surface hit by the boom ray (m). */
const ORBIT_COLLISION_MARGIN = 0.2;

/**
 * Cámara orbital en tercera persona que sigue al jugador (SPEC 06 §2).
 * Yaw/pitch desde arrastre de ratón / stick derecho; pivote sobre la cápsula
 * (altura objetivo + offset de hombro); colisión por raycast del boom con
 * recorte suavizado. Escribe `playerRuntime.cameraYaw` cada frame como base
 * de movimiento relativo a cámara (sin React re-render por frame).
 */
function OrbitPlayerCamera() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const { world } = useRapier();
  const gl = useThree((state) => state.gl);
  const cam = PLAYER_CAMERA_CONFIG;

  const yawRef = useRef(0);
  const pitchRef = useRef(0);
  // Soft auto-follow (issue #91 AC2): seconds since the last manual orbit
  // input; only frame-mutable refs here (no useState in useFrame).
  const manualIdleRef = useRef(0);
  const distanceRef = useRef<number>(cam.distance);
  const pivotRef = useRef(
    new Vector3(
      playerRuntime.position.x,
      playerRuntime.position.y + (cam.targetHeight - SPAWN_CONFIG.capsuleHeight / 2),
      playerRuntime.position.z,
    ),
  );
  // Scratch objects (frame code, zero per-tick allocation for three.js math).
  const desiredPivot = useMemo(() => new Vector3(), []);
  const offsetVec = useMemo(() => new Vector3(), []);

  useEffect(() => {
    attachOrbitInput(window);
    // Gameplay mouse gate (issue #163): the whole core/input layer polls this
    // injected source (core/input stays store-free). Disabling the Mouse
    // setting mid-pointer-lock exits the lock immediately — the controller
    // resyncs via its own pointerlockchange path (losing the lock while
    // playing follows the standard Esc-pause semantics; toggling happens
    // from a menu, where the phase is paused anyway).
    setMouseGateSource(() => useSettingsStore.getState().mouseEnabled);
    // Pointer lock (D-04): click on the canvas locks while playing; losing
    // the lock while playing pauses (Esc gesture); clicking while paused
    // resumes and re-locks. Fallback: middle-button drag.
    const lock = attachPointerLock(gl.domElement, {
      getPhase: () => useGameStore.getState().phase,
      onPause: () => useGameStore.getState().setPhase('paused'),
      onResume: () => {
        useGameStore.getState().setPhase('playing');
      },
    });
    const unsubscribeMouseGate = useSettingsStore.subscribe((state) => {
      if (!state.mouseEnabled && document.pointerLockElement) {
        document.exitPointerLock();
      }
    });
    return () => {
      unsubscribeMouseGate();
      setMouseGateSource(null);
      lock.dispose();
      detachOrbitInput();
    };
  }, [gl]);

  useFrame(() => {
    // Issue #187: gate on the SIMULATION clock — while paused/hidden
    // `getGameDelta()` is 0 and the whole rig freezes (auto-follow idle,
    // pivot smoothing, boom damping), instead of advancing on raw delta.
    const delta = getGameDelta();
    if (delta === 0) return;
    // --- Orbit input: pointer drag (rad/px) + right stick (rad/s) --------
    // Sensitivity is a persisted setting (issue #34): read via getState()
    // inside the frame — no React re-render per frame.
    const sensitivity = useSettingsStore.getState().cameraSensitivity;
    // Dev verification hook (playerRuntime.devCameraYaw): snap the orbit yaw
    // to a requested heading before integrating input (fall-cost harness).
    if (playerRuntime.devCameraYaw != null) {
      yawRef.current = playerRuntime.devCameraYaw;
      pitchRef.current = 0;
      playerRuntime.devCameraYaw = null;
    }
    const orbit = readOrbitInput();
    yawRef.current = integrateAngle(yawRef.current, orbit.pointerDX * sensitivity);
    pitchRef.current = integrateAngle(pitchRef.current, -orbit.pointerDY * sensitivity);
    yawRef.current = integrateAngle(yawRef.current, orbit.stickX * ORBIT_STICK_SPEED * delta);
    pitchRef.current = integrateAngle(pitchRef.current, -orbit.stickY * ORBIT_STICK_SPEED * delta);
    pitchRef.current = clampPitch(pitchRef.current, cam.pitch.min, cam.pitch.max);

    // --- Soft auto-follow (issue #91 AC2) ---------------------------------
    // Any manual orbit input resets the idle timer and instantly suspends the
    // follow; while idle AND moving with meaningful speed, ease the yaw toward
    // "behind the movement direction" (shortest arc, gentle rate). Pitch is
    // never auto-followed; when not moving the camera holds still (no drift).
    const af = cam.autoFollow;
    const manualInput =
      orbit.pointerDX !== 0 || orbit.pointerDY !== 0 || orbit.stickX !== 0 || orbit.stickY !== 0;
    manualIdleRef.current = manualInput ? 0 : manualIdleRef.current + delta;
    if (af.enabled && manualIdleRef.current >= af.idleDelayS) {
      const { x: vx, z: vz } = playerRuntime.velocity;
      if (Math.hypot(vx, vz) >= af.minSpeedMps) {
        yawRef.current = approachYaw(
          yawRef.current,
          movementYaw(vx, vz),
          smoothingAlpha(af.strength, delta),
        );
      }
    }

    // --- Follow pivot (smoothed, framerate-independent α) ----------------
    // Inverted gravity (issue #132): the pivot lift mirrors below the
    // capsule center through the pose factor and sinks a further
    // `invertedTargetDropM`, so the ceiling-walking player stays framed
    // without camera roll. `playerRuntime.invertedFactor` lerps in the
    // controller, so this rides the same smooth flip.
    const pivotLift = invertedPivotLift(
      cam.targetHeight - SPAWN_CONFIG.capsuleHeight / 2,
      cam.invertedTargetDropM,
      playerRuntime.invertedFactor,
    );
    const right = cameraRightXZ(yawRef.current);
    desiredPivot.set(
      playerRuntime.position.x + right.x * cam.shoulderOffset,
      playerRuntime.position.y + pivotLift + right.y * cam.shoulderOffset,
      playerRuntime.position.z + right.z * cam.shoulderOffset,
    );
    const alpha = smoothingAlpha(cam.smoothing, delta);
    pivotRef.current.lerp(desiredPivot, alpha);

    // --- Boom collision: raycast from the pivot toward the camera --------
    const offset = boomOffset(yawRef.current, pitchRef.current, 1);
    offsetVec.set(offset.x, offset.y, offset.z);
    // The Rapier ray is built per frame from the current pivot/direction (the
    // react-hooks compiler forbids mutating hook-created objects later).
    const boomRay = new Ray(
      { x: pivotRef.current.x, y: pivotRef.current.y, z: pivotRef.current.z },
      { x: offsetVec.x, y: offsetVec.y, z: offsetVec.z },
    );
    // Exclude the player's own colliders (pivot sits inside the capsule span)
    // and sensor volume triggers (issue #184): non-solid sensors must not
    // pull the camera in.
    const hit = world.castRay(boomRay, cam.maxDistance, true, undefined, undefined, undefined, undefined, (collider) =>
      blocksSolidRay(collider, playerRuntime.rigidBodyHandle),
    );
    const targetDistance = boomDistance(
      hit ? hit.timeOfImpact : null,
      cam.distance,
      cam.minDistance,
      cam.maxDistance,
      ORBIT_COLLISION_MARGIN,
      cam.collisionFloor,
    );
    // Issue #184: asymmetric smoothing — near-instant pull-in on occlusion
    // (no multi-frame wall clipping), smooth ease-out when clear.
    distanceRef.current = approachBoomDistance(
      distanceRef.current,
      targetDistance,
      delta,
      cam.boomPullInRate,
      cam.smoothing,
    );

    // --- Final pose + camera-relative basis for the Player ---------------
    offsetVec.multiplyScalar(distanceRef.current);
    camera.position.copy(pivotRef.current).add(offsetVec);
    camera.lookAt(pivotRef.current);
    playerRuntime.cameraYaw = yawRef.current;
  });

  return null;
}

/**
 * Controlador de cámara desacoplado de la lógica de juego.
 * - 'orbit': delega en OrbitControls (entrada del usuario).
 * - 'orbit-player': cámara orbital en tercera persona con colisión (SPEC 06 §2).
 * - resto: modos scripted declarados en CAMERA_CONFIG.modes.
 * Añadir un modo nuevo = añadir entrada en la config; nada más.
 */
export function CameraRig() {
  // E19 part 3 (issue #20): while the main menu is up the rig hands the
  // frame to the scripted `menu` drift over the city landmark — the
  // player's saved camera mode is untouched and restored on entry.
  const menuActive = useGameStore((state) => state.phase) === 'menu';
  const settingsModeId = useSettingsStore((state) => state.cameraModeId);
  // Dev-only photo mode (issue #222): overrides every gameplay/scripted rig
  // (menu included) with the free tripod camera. Never enabled in production.
  const photoEnabled = usePhotoModeStore((state) => state.enabled);
  const modeId: CameraModeId = photoEnabled
    ? 'orbit-player'
    : menuActive
      ? 'menu'
      : settingsModeId;
  const mode: CameraModeDefinition = CAMERA_CONFIG.modes[modeId];
  const camera = useThree((state) => state.camera) as PerspectiveCamera;

  // FOV y planos por modo (el Canvas solo define el inicial).
  // Mutación imperativa del objeto three.js: patrón idóneo en R3F; la regla
  // de inmutabilidad del compiler no aplica a la interop con el motor.
  /* eslint-disable react-hooks/immutability */
  useEffect(() => {
    camera.fov = mode.fov;
    camera.near = CAMERA_CONFIG.near;
    camera.far = CAMERA_CONFIG.far;
    camera.updateProjectionMatrix();
  }, [camera, mode]);

  // FOV blend in Schematic Vision (SPEC 04 §4, P2 — issue #128): the mode FOV
  // lerps toward `VISION_CONFIG.camera.fovDegrees` along the shared
  // `visionMixState` ramp, so the 55° transition is smooth and reversible
  // mid-ramp. Runs AFTER the child rigs' useFrame (parent subscribes last) so
  // the blended value wins; `updateProjectionMatrix` is only called when the
  // value actually changes.
  const lastFovRef = useRef(camera.fov);
  // Impact feedback (issue #184): ref-driven trauma/FOV-impulse state fed by
  // gameplay events; decays on the simulation clock (frozen while paused).
  const impactState = useRef(createCameraImpactState());
  useEffect(() => {
    const impact = PLAYER_CAMERA_CONFIG.impact;
    const offs = [
      gameEvents.on('pulse:released', () => {
        triggerCameraImpact(impactState.current, impact.events.pulseReleased);
      }),
      gameEvents.on('harmony:damaged', ({ amount }) => {
        triggerCameraImpact(impactState.current, impact.events.damaged, damageImpactScale(amount));
      }),
      gameEvents.on('boss:attack-fired', () => {
        triggerCameraImpact(impactState.current, impact.events.bossAttack);
      }),
    ];
    return () => offs.forEach((off) => off());
  }, []);
  useFrame(() => {
    const delta = getGameDelta();
    const impact = PLAYER_CAMERA_CONFIG.impact;
    stepCameraImpact(impactState.current, delta, impact);
    // Accessibility (issue #184): "reduce flicker" mutes the whole impact
    // layer (shake + FOV kick) at zero scale, read per-frame via getState().
    const impactScale = useSettingsStore.getState().reduceFlicker ? 0 : 1;
    // Photo mode (issue #222): the free tripod owns FOV and position — the
    // mode/vision blend and the impact layer must not fight it.
    const photoFov = photoEnabled
      ? usePhotoModeStore.getState().pose.fovDeg
      : null;
    const blendedFov =
      blendFov(mode.fov, VISION_CONFIG.camera.fovDegrees, visionMixState.mix) +
      cameraImpactFovKickDeg(impactState.current) * impactScale;
    const fov = photoFov ?? blendedFov;
    if (fov !== lastFovRef.current) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      lastFovRef.current = fov;
    }
    // Positional shake rides on top of the finished orbit pose (this frame
    // callback runs after the child rig's) and only in gameplay mode — the
    // scripted rigs damp toward their own pose and would feed the offset back.
    if (modeId === 'orbit-player' && !photoEnabled && impactScale > 0) {
      const shake = cameraImpactShakeOffsetM(impactState.current, impact);
      camera.position.x += shake.x;
      camera.position.y += shake.y;
      camera.position.z += shake.z;
    }
  });
  /* eslint-enable react-hooks/immutability */

  if (photoEnabled) {
    return <PhotoModeCamera key="photo-mode" />;
  }

  if (modeId === 'orbit-player') {
    return <OrbitPlayerCamera key={modeId} />;
  }

  if (modeId === 'orbit') {
    return (
      <OrbitControls
        makeDefault
        target={mode.target}
        enableDamping
        dampingFactor={0.08}
        minDistance={6}
        maxDistance={70}
        maxPolarAngle={Math.PI * 0.49}
      />
    );
  }

  if (mode.followOffset) {
    return <FollowPlayerCamera key={modeId} mode={mode} />;
  }

  return <ScriptedCamera key={modeId} mode={mode} />;
}
