import { Suspense, useEffect, useRef } from 'react';
import { CapsuleCollider, useRapier } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import { Quaternion, Vector3, type Group } from 'three';
import {
  CONTROLLER_CONFIG,
  GRAVITY_ZONE_CONFIG,
  HARMONY_CONFIG,
  JUMP_CONFIG,
  MOVEMENT_CONFIG,
  RESPAWN_CONFIG,
  SPAWN_CONFIG,
  type Vec3,
} from '@/core/config';
import { gameEvents } from '@/core/events';
import { attachInput, detachInput, readInput, suppressPressedEdges } from '@/core/input';
import { useCheckpointStore, useGameStore, useToolStore, useVisionStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { BaseActor } from './BaseActor';
import { KaelModel } from './KaelModel';
import { consumeCarrierRide, consumePlatformCarry, consumeTeleportRequest, getPlayerControllerStatePin, playerRuntime, setPlayerControllerState } from './playerRuntime';
import { createRespawnMachine, notifyDeath, notifyFall, tickRespawn } from './respawnController';
import {
  clampCarryDelta,
  clampSurfacewardVelocity,
  computeDesiredVelocity,
  consumeJumpIfReady,
  gravitySign,
  GROUND_DETECTION_MARGIN_M,
  jumpGroundGraceS,
  jumpVelocity,
  integrateHorizontal,
  invertedModelPose,
  isChanneling,
  jumpAwayVelocity,
  resetJumpTimers,
  rotateXZ,
  shouldZeroVerticalOnGround,
  signedGravity,
  stepInvertedPose,
  stepYawToward,
  substepDisplacement,
  substepSnapPlan,
  updateJumpTimers,
  variableJumpGravityMultiplier,
  type JumpTimers,
  type XZVector,
} from './playerMovement';
import { inheritCarrierVelocity } from '@/core/systems/carrier';
import { getSelectedCandidate } from '@/core/systems/interaction';
import { MAGNET_CONFIG } from '@/core/config';
import { resolveMagnet } from './interactionMagnetMath';
import {
  beginGravityTransition,
  createGravityTransition,
  getGravityZones,
  resolveGravity,
  stepGravityTransition,
} from '@/core/systems/gravityZones';
import { getWadeVolumes } from '@/core/systems/wadeRegistry';
import { probeWadeDepth, wadeSpeedScale } from '@/core/systems/waterLevel';

export interface PlayerProps {
  id?: string;
  /** Spawn position (capsule center). Defaults to SPAWN_CONFIG. */
  position?: Vec3;
  /** Facing yaw at spawn, in rad. */
  yaw?: number;
}

// Derived capsule dimensions from SPAWN_CONFIG (no hardcoded body numbers).
const CAPSULE_RADIUS = SPAWN_CONFIG.capsuleRadius;
const CAPSULE_HALF_HEIGHT = (SPAWN_CONFIG.capsuleHeight - CAPSULE_RADIUS * 2) / 2;
/**
 * Visual offset for the char.kael model (issue #90): the GLB is authored
 * feet-at-origin, but the kinematic body group's origin is the CAPSULE
 * CENTER, so the model must be shifted down by half the capsule height to
 * put its feet on the collider's bottom point.
 */
const MODEL_FOOT_OFFSET_M = -(CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS);

/**
 * Jump ground-grace window (issue #180 mechanism B): how long after a jump
 * fires the KCC may still report `grounded` while the capsule climbs out of
 * Rapier's ground-detection window (collisionOffset + a fixed 0.05 m margin).
 * Time-to-exit = window / takeoff speed, with a safety factor for altered
 * gravity (slower takeoff in a 0.3× zone) and quantized per-frame kinematic
 * writes at high refresh rates.
 */
const JUMP_GROUND_GRACE_S = jumpGroundGraceS({
  groundWindowM: CONTROLLER_CONFIG.collisionOffset + GROUND_DETECTION_MARGIN_M,
  jumpSpeedMps: jumpVelocity(JUMP_CONFIG.gravity, JUMP_CONFIG.jumpHeight),
  safetyFactor: 2.5,
});

/** Y axis quaternion scratch object (frame code, zero allocation per tick). */
const YAW_QUATERNION = new Quaternion();
const Y_AXIS = new Vector3(0, 1, 0);

/**
 * Kael — kinematic character controller (SPEC 06 §1) on `BaseActor`.
 *
 * Controller type: Rapier `KinematicCharacterController` over a
 * `kinematicPosition` capsule. It gives autostep (0.35 m), snap-to-ground and
 * slope handling for free — no tunneling or jitter on ramps and steps, which
 * a velocity-driven dynamic capsule cannot guarantee — and matches BaseActor's
 * `onTick(body, delta)` extension point: velocity is integrated in pure
 * functions (`playerMovement.ts`) and applied as a corrected kinematic
 * translation per tick.
 */
export function Player({ id = 'player.kael', position = SPAWN_CONFIG.position, yaw = SPAWN_CONFIG.yaw }: PlayerProps) {
  const { world } = useRapier();
  const controllerRef = useRef<ReturnType<typeof world.createCharacterController> | null>(null);
  const velocityRef = useRef<XZVector>({ x: 0, z: 0 });
  const verticalVelocityRef = useRef(0);
  const yawRef = useRef(yaw);
  const timersRef = useRef<JumpTimers>(resetJumpTimers());
  const groundedRef = useRef(true);
  // Altered gravity (E15 N7, issue #16 part 1 — SPEC 06 §1.1): lerped
  // multiplier driven by the registered GravityZone volumes. Pure frame
  // state (rule 1) — the math lives in `core/systems/gravityZones.ts`.
  const gravityTransitionRef = useRef(createGravityTransition());
  // True inversion (issue #132 — SPEC 09 PUZ-07-B): the resolved zone state
  // flips the KCC up vector (ceiling = floor) and drives the model/camera
  // pose. Pure frame state (rule 1) — flag snaps, pose lerps.
  const invertedRef = useRef(false);
  const invertedPoseRef = useRef(0);
  const modelRef = useRef<Group>(null);

  // Rapier character controller lifecycle (tuned from CONTROLLER_CONFIG only).
  useEffect(() => {
    const controller = world.createCharacterController(CONTROLLER_CONFIG.collisionOffset);
    controller.enableAutostep(
      CONTROLLER_CONFIG.autostepMaxHeight,
      CONTROLLER_CONFIG.autostepMinWidth,
      false,
    );
    controller.enableSnapToGround(CONTROLLER_CONFIG.snapToGroundDistance);
    controller.setMaxSlopeClimbAngle(CONTROLLER_CONFIG.maxSlopeClimbAngle);
    controllerRef.current = controller;
    return () => {
      world.removeCharacterController(controller);
      controllerRef.current = null;
    };
  }, [world]);

  useEffect(() => () => setPlayerControllerState(null), []);

  // Attach the semantic input module to the window: `readInput()` polls
  // keyboard state that only exists if the DOM listeners are live.
  useEffect(() => {
    attachInput(window);
    return () => detachInput();
  }, []);

  // --- Respawn (SPEC 01 RF-004: falling is respawn, never damage) ------
  // Pure state machine lives in `respawnController.ts`; this effect only
  // bridges the bus event to the machine, the frame loop applies the actions.
  const respawnMachineRef = useRef(createRespawnMachine());
  useEffect(
    () =>
      gameEvents.on('player:fell', () => {
        if (notifyFall(respawnMachineRef.current) === 'pin-dead') {
          playerRuntime.deadCause = 'fall';
          setPlayerControllerState('dead');
        }
      }),
    [],
  );
  // Desynchronization death (E05 part 7) routes through the SAME machine
  // (RF-004): identical dead-window pin + teleport, only the cause differs
  // (the cause decides whether Stability is restored with the snapshot).
  useEffect(
    () =>
      gameEvents.on('player:died', () => {
        if (notifyDeath(respawnMachineRef.current, 'desync') === 'pin-dead') {
          playerRuntime.deadCause = 'desync';
          setPlayerControllerState('dead');
        }
      }),
    [],
  );

  // Resume cleanup (RF-137): when a pause ends, reconcile the input edge
  // history so keys HELD through the pause do not fire their `pressed` edges
  // on the first resumed frame (the Player tick is the single `readInput()`
  // owner, so it also owns flushing the edges it consumes).
  useEffect(
    () =>
      gameEvents.on('game:phase-changed', ({ next }) => {
        if (next === 'playing') suppressPressedEdges();
      }),
    [],
  );

  /**
   * Teleports the kinematic body to the respawn transform with all motion
   * zeroed and the controller state restored. The transform is the last
   * checkpoint snapshot's origin (station/spawn) plus the configured small
   * offset, falling back to the scene spawn prop before any checkpoint
   * exists. The orbital camera re-joins via its own exponential pivot
   * smoothing (α = 12/s): a fast catch-up swoop instead of a hard cut;
   * convergence is < 0.5 s, within RF-004's 2 s respawn budget.
   */
  const applyRespawnTeleport = (body: RapierRigidBody) => {
    // Cause decides the restore flavor: desync death restores Stability to
    // 100 with the snapshot (SPEC 03 §7 case 5); falls never do (RF-004 —
    // falling is not damage, so it must not heal Stability either).
    const cause = respawnMachineRef.current.cause;
    const snapshot = useCheckpointStore.getState().snapshot;
    const base = snapshot?.position;
    const offset = base ? RESPAWN_CONFIG.checkpointSpawnOffset : { x: 0, y: 0, z: 0 };
    body.setTranslation(
      {
        x: (base?.x ?? position[0]) + offset.x,
        y: (base?.y ?? position[1]) + offset.y,
        z: (base?.z ?? position[2]) + offset.z,
      },
      true,
    );
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    velocityRef.current = { x: 0, z: 0 };
    verticalVelocityRef.current = 0;
    groundedRef.current = true;
    gravityTransitionRef.current = createGravityTransition();
    // Inversion reset (issue #132): respawn always lands on a normal floor —
    // restore the KCC up vector, the pose factor and the model rig.
    invertedRef.current = false;
    invertedPoseRef.current = 0;
    controllerRef.current?.setUp({ x: 0, y: 1, z: 0 });
    if (modelRef.current) {
      const pose = invertedModelPose(0, MODEL_FOOT_OFFSET_M);
      modelRef.current.rotation.z = pose.rotationZ;
      modelRef.current.position.y = pose.offsetY;
    }
    yawRef.current = snapshot?.yaw ?? yaw;
    timersRef.current = resetJumpTimers();
    // SPEC 03 §7 case 5: slots keep their checkpoint content after death
    // (captures are disposable sessions and were never committed). Puzzle
    // flags restore from the placeholder registry; balance is intentionally
    // NOT restored (irreversible, RF-044 — see checkpointStore).
    useCheckpointStore.getState().applyForRespawn(cause === 'desync');
    setPlayerControllerState(null);
  };

  const onTick = (body: RapierRigidBody, _rawDelta: number) => {
    const controller = controllerRef.current;
    if (!controller) return;

    // --- Simulation delta (RF-137) ---------------------------------------
    // The tick advances by the GAME delta, never the raw render delta: 0
    // while paused/hidden, clamped to 0.1 s otherwise. `readInput()` still
    // runs every frame (below), so the Esc toggle works while paused.
    const delta = getGameDelta();

    // --- Dev-bridge teleport (`__teleport(x, z)`, verification aid) ------
    // Applied before movement integration so the frame's motion math starts
    // from the new transform; horizontal velocity is zeroed to avoid a stale
    // impulse after the jump.
    const teleport = consumeTeleportRequest();
    if (teleport) {
      const currentY = body.translation().y;
      body.setTranslation(
        { x: teleport.x, y: teleport.y ?? currentY, z: teleport.z },
        true,
      );
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      velocityRef.current = { x: 0, z: 0 };
    }

    const input = readInput();

    // --- Esc / Start pause toggle (RF-137) -------------------------------
    // Edge-detected in the input snapshot this tick owns. Only meaningful
    // between playing and paused (menu/loading phases are untouched); the
    // HUD button keeps toggling through `gameStore.setPhase`.
    if (input.pause.pressed) {
      const phase = useGameStore.getState().phase;
      if (phase === 'playing' || phase === 'paused') {
        useGameStore.getState().setPhase(phase === 'paused' ? 'playing' : 'paused');
      }
    }

    // --- Diapasón slot selection (RF-018): keys 1/2/3 (or gamepad) route ---
    // to the tool store. Edge-detected in the input snapshot, so this fires
    // once per press; the store itself rejects locked/invalid slots.
    if (input.slot.pressed && input.slot.index !== null) {
      useToolStore.getState().setActiveSlot(input.slot.index);
    }

    // --- Schematic vision toggle (SPEC 04, V / gamepad L3, E04 p1; issue #70
    // --- dropped the Tab alternate as browser-hostile) --------------------
    // Edge-detected in the same snapshot; the vision system (scene/vision)
    // mirrors `visionActive` and applies/restores the schematic look.
    if (input.vision.pressed) {
      useVisionStore.getState().toggleVision();
    }

    // --- Respawn state machine (RF-004) ---------------------------------
    // While dead, the `dead` pin below locks movement; when the dead window
    // elapses, teleport to the checkpoint with zeroed velocity before
    // integrating further. The window length depends on the cause: falls use
    // the short respawn default; desync death keeps SPEC 05 §1.3's 1.2 s
    // "desarme armónico" window (same machine, different duration).
    const deadDuration =
      respawnMachineRef.current.cause === 'desync'
        ? HARMONY_CONFIG.deathEffectS
        : RESPAWN_CONFIG.deadDuration;
    if (tickRespawn(respawnMachineRef.current, delta, deadDuration) === 'teleport') {
      applyRespawnTeleport(body);
    }

    // --- State resolution (SPEC 06 §1.2) --------------------------------
    // External pin (interacting/dead/channeling, set by the absorb system)
    // wins; grounded/airborne come from the controller. Issue #183: LMB
    // holds with no active channel no longer slow movement or block jump —
    // `AbsorbSystem` pins `channeling` only when an actual channel starts.
    const pinned = getPlayerControllerStatePin();
    const movementLocked = pinned === 'interacting' || pinned === 'dead';
    const channeling = isChanneling(pinned, input.absorb.held);

    // --- Jump timers (coyote 0.1 s, buffer 0.15 s) -----------------------
    updateJumpTimers(timersRef.current, {
      grounded: groundedRef.current,
      jumpPressed: input.jump.pressed && !movementLocked && !channeling,
      dt: delta,
    });

    const jumpRequested = !movementLocked && !channeling && consumeJumpIfReady(
      timersRef.current,
      JUMP_CONFIG.coyoteTime,
      JUMP_CONFIG.jumpBuffer,
    );

    // --- Carrier ride (RF-134, SPEC 13 §5.1) -----------------------------
    // Resolved ONCE per frame before the velocity integration: generic
    // carriers (KinematicCarrier) pushed offers this frame; the highest deck
    // under the capsule wins. The legacy ad-hoc channel
    // (pushPlatformCarry — pit platforms, funicular, still unmigrated)
    // remains a separate fallback consumed below.
    const ride = consumeCarrierRide();

    // --- Altered gravity (E15 N7, issue #16 part 1 — SPEC 06 §1.1) ------
    // GravityZone volumes containing the capsule set the target multiplier
    // (highest priority wins, clamped 0.3×–2×); the applied value lerps
    // toward it within GRAVITY_ZONE_CONFIG.transitionS (≤ 0.5 s). Air
    // control below is NOT scaled: horizontal acceleration stays absolute,
    // so steering authority is preserved in low gravity (RF-054).
    //
    // TRUE INVERSION (issue #132 — SPEC 09 PUZ-07-B): when the winning zone
    // is inverted, gravity pulls UP. The KCC up vector flips so the
    // character controller treats the ceiling as the floor (grounding, snap
    // and slope logic follow), the jump impulse points away from the
    // ceiling, and the model/camera pose roll over inversionFlipS. The
    // config switch `GRAVITY_ZONE_CONFIG.invertedFallbackEnabled` maps
    // inverted zones back to strong-low gravity without code changes.
    const capsuleCenter = body.translation();
    const gravityResolution = resolveGravity(
      getGravityZones()
        .filter((volume) => volume.contains(capsuleCenter))
        .map((volume) => volume.def),
    );
    beginGravityTransition(gravityTransitionRef.current, gravityResolution.scale);
    const gravityScale = stepGravityTransition(gravityTransitionRef.current, delta);
    if (gravityResolution.inverted !== invertedRef.current) {
      invertedRef.current = gravityResolution.inverted;
      controller.setUp({ x: 0, y: gravitySign(invertedRef.current), z: 0 });
    }
    invertedPoseRef.current = stepInvertedPose(
      invertedPoseRef.current,
      invertedRef.current ? 1 : 0,
      delta,
      GRAVITY_ZONE_CONFIG.inversionFlipS,
    );
    const model = modelRef.current;
    if (model) {
      const pose = invertedModelPose(invertedPoseRef.current, MODEL_FOOT_OFFSET_M);
      model.rotation.z = pose.rotationZ;
      model.position.y = pose.offsetY;
    }
    playerRuntime.invertedFactor = invertedPoseRef.current;
    const gravity = signedGravity(JUMP_CONFIG.gravity * gravityScale, invertedRef.current);
    // Boss F3 upward impulse (SPEC 08 §6 rule 6, issue #132): the phase-3
    // conductor publishes an upward acceleration (soft-ceiling gated);
    // stacked on top of the signed gravity below.
    const upwardImpulse = playerRuntime.upwardImpulseMps2;

    // --- Vertical velocity ----------------------------------------------
    if (jumpRequested) {
      let vy = jumpAwayVelocity(
        JUMP_CONFIG.gravity * gravityScale,
        JUMP_CONFIG.jumpHeight,
        invertedRef.current,
      );
      let vxz: XZVector = velocityRef.current;
      // Velocity inheritance on jump (SPEC 13 §5.1 req 2): a jump off a
      // moving carrier adds its instantaneous velocity, capped
      // (JUMP_CONFIG.carrierVelocityInheritMps), so the jump keeps the ride
      // momentum without letting fast carriers fling the player.
      if (ride) {
        const inherited = inheritCarrierVelocity(
          { x: vxz.x, y: vy, z: vxz.z },
          ride.velocity,
          JUMP_CONFIG.carrierVelocityInheritMps,
        );
        vxz = { x: inherited.x, z: inherited.z };
        vy = inherited.y;
        velocityRef.current = vxz;
      }
      verticalVelocityRef.current = vy;
    } else if (!groundedRef.current) {
      // Variable jump height + fall weight (issue #189): while airborne the
      // signed gravity carries a multiplier — 1x on a held-jump ascent (the
      // configured 1.2 m full-hop arc is untouched), jumpCutGravityMultiplier
      // when jump is released early (short hop), fallGravityMultiplier on the
      // descent and at the apex (weighted fall). The multiplier is stacked on
      // top of the GravityZone-scaled signed gravity, so altered (0.3x) and
      // inverted zones keep their proportional behavior.
      const jumpMultiplier = variableJumpGravityMultiplier(
        verticalVelocityRef.current,
        input.jump.held,
        invertedRef.current,
        JUMP_CONFIG,
      );
      // Signed gravity integrates both pulls (floor/ceiling); the boss F3
      // impulse stacks on top while the conductor publishes it.
      verticalVelocityRef.current -= gravity * jumpMultiplier * delta;
      verticalVelocityRef.current += upwardImpulse * delta;
      // Terminal velocity toward the current ground (SPEC 06 §1.1, signed —
      // issue #132): drift INTO the surface is bounded; the jump arc away
      // from it is never clamped.
      verticalVelocityRef.current = clampSurfacewardVelocity(
        verticalVelocityRef.current,
        JUMP_CONFIG.terminalFallSpeedMps,
        invertedRef.current,
      );
    } else if (upwardImpulse > 0) {
      // Boss F3 lift-off (issue #132): accumulate while still grounded so
      // the upward impulse can unground the capsule on this tick's move.
      verticalVelocityRef.current += upwardImpulse * delta;
    } else if (shouldZeroVerticalOnGround(timersRef.current.sinceJump, JUMP_GROUND_GRACE_S)) {
      // Grounded with no vertical intent: kill residual velocity. Issue #180
      // mechanism B: the zeroing is suppressed inside the jump ground-grace
      // window — at high refresh rates the capsule's first jump frames rise
      // less than Rapier's ground-detection window (collisionOffset + 0.05),
      // so the KCC still reports "grounded" and an unguarded zero here ate
      // the jump (one frame's rise per press — the multi-jump escape).
      verticalVelocityRef.current = 0;
    }

    // --- Horizontal velocity --------------------------------------------
    // Camera-relative basis (SPEC 06 §2): the camera rig writes its yaw into
    // `playerRuntime.cameraYaw` every frame; yaw 0 falls back to the
    // world-aligned basis (forward = -Z).
    //
    // Wade rule (SPEC 09 §N4, E12 part 2): standing in a registered water
    // sheet scales ground speed to 60 % (jump allowed, never damage). The
    // probe uses the FEET height (capsule center minus bottom hemisphere);
    // deep tanks are kept unreachable by level geometry, so any positive
    // depth here is a legal wade.
    const feetY = capsuleCenter.y + MODEL_FOOT_OFFSET_M;
    let wadeDepth = 0;
    for (const volume of getWadeVolumes()) {
      const depth = probeWadeDepth(volume, volume.getSurfaceY(), capsuleCenter.x, feetY, capsuleCenter.z);
      if (depth > wadeDepth) wadeDepth = depth;
    }
    playerRuntime.wading = wadeDepth > 0;
    playerRuntime.gravityScale = gravityScale;
    const speedMultiplier = movementLocked
      ? 0
      : channeling
        ? MOVEMENT_CONFIG.channelingSpeedMultiplier
        : wadeSpeedScale(wadeDepth);
    const desired = rotateXZ(
      computeDesiredVelocity(input.move.x, -input.move.y, input.run.held, {
        speedMultiplier,
        walkSpeed: MOVEMENT_CONFIG.walkSpeed,
        runSpeed: MOVEMENT_CONFIG.runSpeed,
        acceleration: MOVEMENT_CONFIG.acceleration,
        braking: MOVEMENT_CONFIG.braking,
      }),
      playerRuntime.cameraYaw,
    );
    velocityRef.current = integrateHorizontal(velocityRef.current, desired, delta, {
      speedMultiplier,
      walkSpeed: MOVEMENT_CONFIG.walkSpeed,
      runSpeed: MOVEMENT_CONFIG.runSpeed,
      acceleration: MOVEMENT_CONFIG.acceleration,
      braking: MOVEMENT_CONFIG.braking,
    }, groundedRef.current ? 1 : MOVEMENT_CONFIG.airControlFactor);

    // --- Interaction magnet (issue #163) ---------------------------------
    // When the interaction system has a selected candidate and the player is
    // idle, grounded and not movement-locked, smoothly align the body toward
    // the object and micro-slide into its stand-off position (capped bias on
    // top of the tick displacement). Pure math in
    // `interactionMagnetMath.ts` — this is only frame state (rule 1). Body
    // yaw only: the camera is never touched here, so auto-follow cannot be
    // fought. The bias rides the DISPLACEMENT (not `velocityRef`) so it can
    // never inflate the speed the magnet itself gates on, nor leak a slide
    // impulse into the next tick after it suspends.
    const magnet = MAGNET_CONFIG.enabled
      ? resolveMagnet(
          {
            playerX: capsuleCenter.x,
            playerZ: capsuleCenter.z,
            yaw: yawRef.current,
            speedMps: Math.hypot(velocityRef.current.x, velocityRef.current.z),
            moveInput: Math.hypot(input.move.x, input.move.y),
            grounded: groundedRef.current,
            movementLocked,
          },
          (() => {
            const candidate = getSelectedCandidate();
            return candidate ? { x: candidate.position[0], z: candidate.position[2] } : null;
          })(),
        )
      : null;

    // --- Kinematic move through the character controller -----------------
    // Kinematic carriers push a per-frame world-space carry delta when the
    // player stands on them; it is added to the controller displacement so
    // the ride is collision-safe and the controller keeps its
    // grounded/snap logic. Generic carriers (RF-134) resolved their ride
    // above; the legacy ad-hoc channel (E07 PUZ-01-B / PUZ-01-D) is kept as
    // a fallback until the N1 migration (issue #38 part 5). The carry
    // magnitude is clamped (CONTROLLER_CONFIG.maxCarryDeltaM) so a
    // degenerate carrier tick cannot teleport the player through a wall.
    const legacyCarry = consumePlatformCarry();
    const carry = clampCarryDelta(
      ride?.delta ?? legacyCarry,
      CONTROLLER_CONFIG.maxCarryDeltaM,
    );
    const displacement = {
      x: velocityRef.current.x * delta + (magnet ? magnet.biasX * delta : 0) + (carry?.x ?? 0),
      y: verticalVelocityRef.current * delta + (carry?.y ?? 0),
      z: velocityRef.current.z * delta + (magnet ? magnet.biasZ * delta : 0) + (carry?.z ?? 0),
    };
    const collider = body.collider(0);
    if (!collider) return;
    // Substepping (issue #84): at the 0.1 s dt ceiling the tick displacement
    // reaches ~1.1 m (run 6 m/s + N5 tram carry), which the KCC shape-cast
    // can step clean over thin colliders (barandas 0.05–0.12 m, funicular
    // walls 0.2 m). The displacement is split into segments of at most
    // maxControllerStepM and each segment is queried separately.
    //
    // Because a kinematicPosition body only moves when its transform is
    // stepped, the collider stays at the PRE-frame transform for every query
    // — `computeColliderMovement` always evaluates from the same origin. We
    // therefore accumulate the corrected offsets; the sum of per-substep
    // queries against the static start shape is the conservative
    // approximation of re-casting from `current + accumulatedCorrected`
    // (Rapier's KCC API does not accept a virtual origin), and it is exactly
    // what a single call computes when no collision bends the path.
    const current = capsuleCenter;
    let correctedX = 0;
    let correctedY = 0;
    let correctedZ = 0;
    // Grounded: the LAST substep's result wins. The last segment ends at the
    // frame's final position, so it matches the single-call semantics exactly
    // for unobstructed moves (the common case) and reflects where the player
    // actually lands. OR-ing earlier substeps could keep `grounded` true
    // through a takeoff inside the same tick and break jump/coyote state.
    let grounded = false;
    // Snap-to-ground only on the FINAL substep (issue #180 mechanism A):
    // Rapier fires snap independently inside every computeColliderMovement
    // whose translation does not move away from the surface — which any
    // horizontal walking substep satisfies — and the corrected movements are
    // summed, so per-substep snap pulled the capsule down up to
    // N × snapToGroundDistance per tick (the reported gradual sinking across
    // stairs/ramps/slab seams). The plan enables snap exactly once, on the
    // substep that ends at the frame's final position.
    const substeps = substepDisplacement(displacement, CONTROLLER_CONFIG.maxControllerStepM);
    const snapPlan = substepSnapPlan(substeps.length);
    for (let i = 0; i < substeps.length; i++) {
      if (snapPlan[i]) {
        controller.enableSnapToGround(CONTROLLER_CONFIG.snapToGroundDistance);
      } else {
        controller.disableSnapToGround();
      }
      controller.computeColliderMovement(collider, substeps[i]);
      const stepMovement = controller.computedMovement();
      correctedX += stepMovement.x;
      correctedY += stepMovement.y;
      correctedZ += stepMovement.z;
      grounded = controller.computedGrounded();
    }
    body.setNextKinematicTranslation({
      x: current.x + correctedX,
      y: current.y + correctedY,
      z: current.z + correctedZ,
    });
    // Landing kills the drift INTO the current ground (floor: downward;
    // ceiling, issue #132: upward); snap-to-ground keeps contact on ramps.
    if (grounded && verticalVelocityRef.current * gravitySign(invertedRef.current) < 0) {
      verticalVelocityRef.current = 0;
    }
    groundedRef.current = grounded;

    // --- Yaw toward movement direction (MOVEMENT_CONFIG.rotationSpeed) ---
    // Angular carry (RF-134 part II): a spinning deck rotates the rider's
    // yaw by ω·dt each frame. The movement-yaw pass keeps steering authority
    // (it overwrites yawRef whenever the player is moving); while standing
    // still the body is rotated so the rider turns with the disc.
    if (ride?.yawDelta) {
      yawRef.current += ride.yawDelta;
    }
    const speedSq = velocityRef.current.x ** 2 + velocityRef.current.z ** 2;
    // Magnet yaw (issue #163): an active magnet overrides the movement yaw —
    // the body turns toward the interactable at MAGNET_CONFIG.yawRateRadS
    // (rate-limited, no snapping). Standing still with no magnet keeps the
    // prior behavior (rotation only while moving / riding).
    if (magnet) {
      yawRef.current = stepYawToward(yawRef.current, magnet.yawTarget, MAGNET_CONFIG.yawRateRadS * delta);
      YAW_QUATERNION.setFromAxisAngle(Y_AXIS, yawRef.current);
      body.setNextKinematicRotation(YAW_QUATERNION);
    } else if (speedSq > 1e-4) {
      const targetYaw = Math.atan2(velocityRef.current.x, velocityRef.current.z);
      yawRef.current = stepYawToward(yawRef.current, targetYaw, MOVEMENT_CONFIG.rotationSpeed * delta);
      YAW_QUATERNION.setFromAxisAngle(Y_AXIS, yawRef.current);
      body.setNextKinematicRotation(YAW_QUATERNION);
    } else if (ride?.yawDelta) {
      YAW_QUATERNION.setFromAxisAngle(Y_AXIS, yawRef.current);
      body.setNextKinematicRotation(YAW_QUATERNION);
    }

    // --- Read-only snapshot for other systems ---------------------------
    playerRuntime.state = pinned ?? (channeling ? 'channeling' : grounded ? 'grounded' : 'airborne');
    playerRuntime.grounded = grounded;
    playerRuntime.position = { x: current.x, y: current.y, z: current.z };
    playerRuntime.velocity = {
      x: velocityRef.current.x,
      y: verticalVelocityRef.current,
      z: velocityRef.current.z,
    };
    playerRuntime.yaw = yawRef.current;
    // Expose the body handle so the camera can exclude the player from ray casts.
    playerRuntime.rigidBodyHandle = body.handle;
  };

  return (
    <BaseActor id={id} kind="actor" bodyType="kinematicPosition" position={position} rotation={[0, yaw, 0]} onTick={onTick}>
      {/* Visual: the rigged char.kael (E07d part 4). The capsule mesh only
          survives as the load fallback — the COLLIDER NEVER CHANGES (E07d
          DoD 3: puzzle physics and E07 tests are untouched). */}
      <Suspense
        fallback={
          <mesh castShadow receiveShadow>
            <capsuleGeometry args={[CAPSULE_RADIUS, CAPSULE_HALF_HEIGHT * 2, 6, 16]} />
            <meshStandardMaterial color="#4a6fa5" roughness={0.5} metalness={0.25} />
          </mesh>
        }
      >
        {/* Feet-at-origin GLB (issue #90): shift down from the capsule
            center so the model's feet meet the collider's bottom. The
            wrapper group is the inversion flip rig (issue #132): the
            controller rolls it π about Z while ceiling-walking so the model's
            feet point at the ceiling and the foot offset mirrors. */}
        <group ref={modelRef} position={[0, MODEL_FOOT_OFFSET_M, 0]}>
          <KaelModel />
        </group>
      </Suspense>
      <CapsuleCollider args={[CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS]} />
    </BaseActor>
  );
}
