/**
 * Player (Juan) tunables — SPEC 06 §1.1 (normative values + allowed tuning
 * ranges). All movement numbers MUST live here; the controller (Part 3) and
 * the orbital camera (Part 4) consume this config without hardcoding values.
 *
 * Each entry documents the SPEC 06 §1.1 tuning range. Pure constants; no
 * three.js / React / Rapier dependencies (core/config must stay leaf-level).
 */

/** Allowed tuning range per SPEC 06 §1.1. Pragmatic doc constraint. */
export interface TuningRange {
  min: number;
  max: number;
}

/** Controller states (SPEC 06 §1.2). */
export type PlayerControllerState =
  | 'grounded'
  | 'airborne'
  | 'channeling'
  | 'interacting'
  | 'dead';

const WALK_SPEED_RANGE: TuningRange = { min: 2.8, max: 4.0 };
const RUN_SPEED_RANGE: TuningRange = { min: 5.0, max: 7.0 };
const ACCELERATION_RANGE: TuningRange = { min: 8, max: 16 };
const BRAKING_RANGE: TuningRange = { min: 12, max: 24 };
const JUMP_HEIGHT_RANGE: TuningRange = { min: 1.0, max: 1.5 };
const GRAVITY_RANGE: TuningRange = { min: 18, max: 24 };
const TERMINAL_FALL_SPEED_RANGE: TuningRange = { min: 20, max: 40 };
const AIR_CONTROL_FACTOR_RANGE: TuningRange = { min: 0.6, max: 1.0 };
const ROTATION_SPEED_RANGE: TuningRange = { min: 8, max: 16 };

/** Movement params (SPEC 06 §1.1). Speeds in m/s, accelerations in m/s². */
export const MOVEMENT_CONFIG = {
  /** Walk speed: 3.2 m/s (range 2.8–4.0). */
  walkSpeed: 3.2,
  /** Run speed: 6.0 m/s (range 5.0–7.0). */
  runSpeed: 6.0,
  /** Ground acceleration: 12 m/s² (range 8–16). */
  acceleration: 12,
  /** Braking (deceleration): 18 m/s² (range 12–24). */
  braking: 18,
  /** Rotation toward movement direction: 12 rad/s (range 8–16). */
  rotationSpeed: 12,
  /** Speed multiplier while channeling (absorb): reduced to 40%. */
  channelingSpeedMultiplier: 0.4,
  /** Step offset: 0.35 m — climb steps without jumping (SPEC 06 §1.1). */
  stepOffset: 0.35,
  /**
   * Air control factor: multiplier applied to acceleration/braking while
   * airborne (1.0 = same as ground). Range 0.6–1.0 (SPEC 06 §1.1).
   */
  airControlFactor: 1.0,
} as const;

/**
 * Kinematic character controller tuning (Rapier `KinematicCharacterController`).
 * Not part of SPEC 06 normative values — engine-level tolerances.
 */
export const CONTROLLER_CONFIG = {
  /** Collision offset between the capsule and the world, in m. */
  collisionOffset: 0.02,
  /** Autostep: max step height (m) — matches MOVEMENT_CONFIG.stepOffset. */
  autostepMaxHeight: 0.35,
  /** Autostep: minimum ledge width (m) a step must have to be climbed. */
  autostepMinWidth: 0.2,
  /** Snap-to-ground distance (m): keeps contact on ramps/stairs without jitter. */
  snapToGroundDistance: 0.25,
  /** Max walkable slope angle, in rad (45°). */
  maxSlopeClimbAngle: 45 * (Math.PI / 180),
  /**
   * Max length (m) of a single `computeColliderMovement` call (issue #84):
   * the tick displacement (velocity·dt + carry, up to ~1.1 m at the 0.1 s dt
   * ceiling) is split into N substeps of at most this length so the KCC
   * shape-cast cannot tunnel through thin colliders (barandas 0.05–0.12 m,
   * funicular walls 0.2 m, pillars 0.32 m).
   */
  maxControllerStepM: 0.2,
  /**
   * Max magnitude (m) of the per-tick carrier ride/carry delta added to the
   * controller displacement (issue #84): bounds a stalled-carrier glitch from
   * teleporting the player. 0.6 m covers the fastest platform (N5 tram at
   * 5 m/s × 0.1 s dt ceiling = 0.5 m) with headroom.
   */
  maxCarryDeltaM: 0.6,
} as const;

/** Jump / gravity params (SPEC 06 §1.1). */
export const JUMP_CONFIG = {
  /** Jump apex height: 1.2 m (range 1.0–1.5). */
  jumpHeight: 1.2,
  /** Gravity: 20 m/s² (range 18–24). Scaled 0.3×–2× in altered gravity. */
  gravity: 20,
  /** Coyote time: 0.1 s (fixed by spec). */
  coyoteTime: 0.1,
  /** Jump buffer: 0.15 s (fixed by spec). */
  jumpBuffer: 0.15,
  /** Max downward fall speed: 30 m/s (range 20–40). Bounds long falls. */
  terminalFallSpeedMps: 30,
  /**
   * Max speed inherited from a kinematic carrier when jumping off it
   * (RF-134, SPEC 13 §5.1 req 2): the carrier's instantaneous velocity is
   * added to the jump velocity, capped at this magnitude.
   */
  carrierVelocityInheritMps: 2.5,
  /**
   * Fall-gravity weight (issue #189): multiplier applied to gravity while
   * DESCENDING (moving toward the current surface). ~1.2–1.3× per the issue
   * for a crisp, weighted drop; multiplied on top of the resolved GravityZone
   * scale, so altered gravity (Level 7's 0.3×) stays proportionally light.
   */
  fallGravityMultiplier: 1.25,
  /**
   * Short-hop cut (issue #189): multiplier applied to gravity while ASCENDING
   * with jump released early — the variable-jump-height brake that carves
   * short hops out of the fixed 1.2 m parabola. Must exceed 1 (any value ≤ 1
   * disables the cut); tuned well above the fall weight so a released ascent
   * kills the remaining rise fast without an instant velocity snap.
   */
  jumpCutGravityMultiplier: 2.5,
} as const;

/**
 * Orbital camera tunables for the player-follow camera (SPEC 06 §2).
 * Consumed by the camera controller in Part 4. Distances in m, angles in rad.
 */
export const PLAYER_CAMERA_CONFIG = {
  /** Default orbit distance: 4.5 m. */
  distance: 4.5,
  /** Minimum distance when colliding: 2.5 m. */
  minDistance: 2.5,
  /**
   * Absolute boom floor when a surface forces the camera in (m). Below the
   * user-zoom clamp (2.5 m): thin walls require pulling the camera closer
   * than the zoom floor, otherwise it clips through them.
   */
  collisionFloor: 0.5,
  /** Maximum distance: 6 m. */
  maxDistance: 6,
  /** Target height: 1.6 m. */
  targetHeight: 1.6,
  /** Right-shoulder offset: +0.35 m. */
  shoulderOffset: 0.35,
  /**
   * Extra pivot drop while the player hangs INVERTED (issue #132, m): on
   * top of mirroring the target lift (`invertedPivotLift`), the look-at
   * sinks this much below the capsule center so the ceiling-walking player
   * stays framed without camera roll. 0 disables the handling.
   */
  invertedTargetDropM: 0.45,
  /** Pitch clamp: −65° to +55° (SPEC 06 §2). */
  pitch: {
    min: -65 * (Math.PI / 180),
    max: 55 * (Math.PI / 180),
  },
  /** Mouse sensitivity: 0.12 rad/px (adjustable 0.05–0.25). */
  sensitivity: 0.12,
  sensitivityRange: { min: 0.05, max: 0.25 },
  /** Exponential smoothing: α = 12/s (SPEC 06 §2). */
  smoothing: 12,
  /**
   * Boom pull-in rate when an occlusion hit forces the camera closer
   * (issue #184, 1/s): near-instant so fast orbit sweeps never leave the
   * camera inside a wall for several frames. Recovery pull-out keeps the
   * gentle `smoothing` rate (tuning 30–60).
   */
  boomPullInRate: 45,
  /**
   * Soft auto-follow (issue #91 AC2, not spec-normative — new tuning): when
   * the player moves with meaningful speed and there has been no manual orbit
   * input for `idleDelayS`, the yaw eases toward "behind the movement
   * direction" with a gentle approach rate. Pitch is never auto-followed; any
   * manual input instantly suspends it. When idle the camera does nothing.
   */
  autoFollow: {
    /** Master switch so the behavior is one-flag disableable. */
    enabled: true,
    /** Idle grace since the last manual orbit input before it engages (s, tuning 1.5–2.5). */
    idleDelayS: 2,
    /**
     * Exponential approach rate of the yaw easing (1/s). Deliberately much
     * weaker than `smoothing`: a soft settle, not a snap (tuning 1–3).
     */
    strength: 1.5,
    /** Horizontal speed above which the player counts as "moving" (m/s). */
    minSpeedMps: 0.5,
  },
  /**
   * Impact feedback (issue #184): trauma-driven shake + signed FOV impulse
   * on major gameplay events, applied by the camera rig. The accessibility
   * "reduce flicker" setting scales the whole layer to zero at runtime.
   * Strengths: `trauma` in [0, 1] (shake ∝ trauma²), `fovKickDeg` signed
   * (+ = tighten, − = widen/punch-out). Curves in `scene/cameraImpactMath.ts`.
   */
  impact: {
    /** Linear trauma decay (1/s, tuning 0.8–1.5). */
    traumaDecayPerS: 1.1,
    /** Exponential FOV-kick decay (1/s, tuning 4–8). */
    fovKickDecayPerS: 6,
    /** Shake oscillation frequency (Hz). */
    shakeFrequencyHz: 18,
    /** Peak positional shake at full trauma (m). */
    shakeMaxOffsetM: 0.12,
    events: {
      /** Resonance Pulse release (scene/PulseSystem emits). */
      pulseReleased: { trauma: 0.35, fovKickDeg: 4 },
      /** Harmonic Stability damage (scaled by amount, 25 = full). */
      damaged: { trauma: 0.4, fovKickDeg: -5 },
      /** Boss attack fired (any phase). */
      bossAttack: { trauma: 0.3, fovKickDeg: 2.5 },
    },
  },
} as const;

/** Spawn defaults (SPEC 06 §1: capsule 0.35 m radius, 1.8 m height). */
export const SPAWN_CONFIG = {
  /** Capsule collider radius in m (SPEC 06 §1). */
  capsuleRadius: 0.35,
  /** Capsule collider height in m (SPEC 06 §1). */
  capsuleHeight: 1.8,
  /** Default spawn position (level may override via scene params). */
  position: [0, 1, 0] as [number, number, number],
  /** Facing yaw at spawn, in rad. */
  yaw: 0 as number,
} as const;

/**
 * Respawn tunables (SPEC 01 RF-004: fall to the void = respawn, never damage;
 * respawn completes in < 2 s). No duration is fixed by the spec, so the dead
 * window is a tuning default.
 */
export const RESPAWN_CONFIG = {
  /** Time the player stays pinned as `dead` before teleporting, in s. */
  deadDuration: 0.5,
  /**
   * Offset added to a checkpoint snapshot's position at respawn (E05 part 7):
   * keeps the player just in front of / above the station origin so they
   * never materialize inside the altar collider. `y` places the capsule
   * center at ground level (capsuleHeight / 2 + clearance).
   */
  checkpointSpawnOffset: {
    x: 0,
    y: SPAWN_CONFIG.capsuleHeight / 2 + 0.1,
    z: 0.9,
  },
} as const;

/**
 * Animation resolver tunables (SPEC 06 §1.3, E07d part 3). Consumed by the
 * pure resolver in `core/systems/animation.ts`; the runtime mixer (part 4)
 * consumes its decisions without hardcoding values.
 */
/** Measured apex time of the retargeted `jump` clip (frame 12/24; see note). */
const JUMP_CLIP_APEX_S = 12 / 24;
/** Controller rise time from JUMP_CONFIG (s): t = sqrt(2h/g). */
const CONTROLLER_RISE_S = Math.sqrt((2 * JUMP_CONFIG.jumpHeight) / JUMP_CONFIG.gravity);

export const ANIMATION_CONFIG = {
  /** Crossfade range fixed by the spec: 0.15–0.25 s. */
  crossfadeRange: { min: 0.15, max: 0.25 },
  /** Default crossfade used for every clip switch (within spec range). */
  crossfadeS: 0.2,
  /** Locomotion references: cruise speeds (clip semantics + stride sync). */
  walkReferenceSpeedMps: MOVEMENT_CONFIG.walkSpeed,
  runReferenceSpeedMps: MOVEMENT_CONFIG.runSpeed,
  /**
   * Walk-to-run gait threshold (issue #188, not spec-normative — new tuning):
   * the horizontal speed at which the `run` clip wins. Previously this equaled
   * `runReferenceSpeedMps` (6.0), keeping Juan in fast-forwarded `walk` (up to
   * 2.2× playback) across the entire 3.2 → 5.99 m/s sprint ramp. 4.6 m/s sits
   * inside the ramp (walk cruise 3.2 < 4.6 < run cruise 6.0) so the gait
   * switches about halfway up the acceleration curve.
   */
  runThresholdMps: 4.6,
  /**
   * Gait hysteresis (issue #188): once running, `run` holds until the speed
   * drops below `runThresholdMps − runThresholdHysteresisMps`, so oscillating
   * speeds near the threshold cannot flip the gait (and clip) every frame.
   */
  runThresholdHysteresisMps: 0.3,
  /**
   * Land-clip hold window in s (issue #188): after the one-frame `landed`
   * edge, a STANDING player keeps resolving `land` for this long so the
   * 0.2 s crossfade completes and the landing recovery reads. Moving
   * immediately overrides it with walk/run — the hold never blocks movement.
   * Must exceed `crossfadeS` (0.2 s) to be visible at all.
   */
  landHoldS: 0.45,
  /**
   * Stride sync: walk/run playback speed = real speed / NATIVE stride speed.
   * FK measurement of the retargeted Mixamo clips (issue #58 part 3,
   * `scripts/blender/chr01_juan_measure_stride.py`, re-measured after the
   * review's export-fps fix — the first export compressed every clip to
   * 24/30 = 0.8x because the FBX import silently set the scene rate to
   * 30 fps): walk 1.727 m foot path per 1.042 s loop → 1.66 m/s native;
   * run 2.077 m per 0.708 s loop → 2.93 m/s native (re-measured after the
   * exact-loop fix). At cruise (3.2 / 6.0) the playback ratios are 1.93 / 2.05 — the mocap gaits are real-human
   * strides and the game's cruise speeds are deliberately heroic, so
   * playback ≈ 1.0 at cruise is NOT achievable without breaking no-slide;
   * native references keep the feet planted and the rate strictly
   * proportional.
   */
  walkStrideReferenceMps: 1.66,
  runStrideReferenceMps: 2.93,
  /**
   * Stride-sync playback speed clamp. The spec's emergency 0.6–1.4 clamp
   * existed only because the old procedural clips needed 7.1x / 4.1x; with
   * native mocap cadence the needed ratios at cruise are 1.93 / 2.05, so the
   * max opens to 2.2 (covers run cruise + ~4% headroom) and the min stays
   * 0.6 (channeling creep = 1.28 / 1.66 = 0.77 stays inside; below the floor
   * extreme slow speeds just creep the stride).
   */
  playbackSpeedClamp: { min: 0.6, max: 2.2 },
  /**
   * `jump` one-shot tuning (issue #58 review round 2): the retarget is
   * trimmed to the takeoff (the retarget script starts the clip at the
   * crouch bottom, so the frantic crouch-anticipation is gone) and the
   * remaining rise is 2.04 s long with apex at 0.50 s (frame 12/24,
   * hips-height FK measurement) — still longer than the controller's rise
   * window (0.35 s: sqrt(2h/g) with h = 1.2 m, g = 20 m/s²). This speed
   * compresses the clip so its apex lands on the controller's apex:
   * timeToApex / riseTime (≈ 1.44 — near natural, vs the ≈ 2.9 effective
   * rate of the first export).
   */
  jumpTimeToApexS: JUMP_CLIP_APEX_S,
  jumpPlaybackSpeed: JUMP_CLIP_APEX_S / CONTROLLER_RISE_S,
  /**
   * `hurt` overlay duration in s (SPEC 06 §1.3: 0.5 s above priorities
   * 8–12; damage never alters locomotion, RF-066).
   */
  hurtOverlayS: 0.5,
} as const;

/** Aggregate player config, exported via the config barrel. */
export const PLAYER_CONFIG = {
  movement: MOVEMENT_CONFIG,
  jump: JUMP_CONFIG,
  controller: CONTROLLER_CONFIG,
  camera: PLAYER_CAMERA_CONFIG,
  spawn: SPAWN_CONFIG,
  respawn: RESPAWN_CONFIG,
  animation: ANIMATION_CONFIG,
} as const;

// Re-export ranges so tuning tools / dev overlays can validate against SPEC 06.
export const SPEC_RANGES = {
  walkSpeed: WALK_SPEED_RANGE,
  runSpeed: RUN_SPEED_RANGE,
  acceleration: ACCELERATION_RANGE,
  braking: BRAKING_RANGE,
  jumpHeight: JUMP_HEIGHT_RANGE,
  gravity: GRAVITY_RANGE,
  terminalFallSpeed: TERMINAL_FALL_SPEED_RANGE,
  airControlFactor: AIR_CONTROL_FACTOR_RANGE,
  rotationSpeed: ROTATION_SPEED_RANGE,
} as const;
