/**
 * Pure Juan animation resolver — SPEC 06 §1.3 priority table (E07d part 3).
 *
 * Zero three.js / React / Rapier imports; rules only. The caller (the player
 * integration, part 4) feeds the current controller state plus this frame's
 * edge events and gets back ONE playback decision:
 *
 *   { clip, mode, priority, speed, crossfadeS, overlay }
 *
 * Priority table (highest first), exactly as SPEC 06 §1.3:
 *   1  pin `dead` (desync)   → death    once
 *   2  pin `dead` (fall)     → fall     loop
 *   3  pin `interacting`     → calibrate once
 *   4  pulse released        → pulse    once
 *   5  inject cast active    → inject   once
 *   6  pin `channeling`      → absorb   loop (stride-synced walk/run while moving — E07d part 5 deviation)
 *   7  landing edge          → land     once (never blocks movement)
 *   8  airborne, rising      → jump     once
 *   9  airborne, falling     → fall     loop
 *   10 grounded, fast         → run      loop  (stride-synced, clamped)
 *   11 grounded, moving       → walk     loop  (stride-synced, clamped)
 *   12 grounded, stopped      → idle     loop
 *
 * `hurt` does NOT change the resolved clip (RF-066: damage never alters
 * locomotion); it is reported as a separate additive `overlay` for the
 * runtime mixer to layer 0.5 s above priorities 8–12.
 *
 * All functions are pure: explicit inputs, explicit outputs, no mutation,
 * no module-level state. The stateful side (event latching, mixer fades)
 * belongs to the part-4 integration.
 */

import {
  ANIMATION_CONFIG,
  type PlayerControllerState,
} from '../config';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** The 12 mandatory clips of `char.juan` (SPEC 06 §1.3). */
export type JuanClipName =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'fall'
  | 'land'
  | 'absorb'
  | 'inject'
  | 'pulse'
  | 'hurt'
  | 'calibrate'
  | 'death';

/** Playback mode: loops hold, one-shots fire once (caller re-resolves). */
export type AnimationPlaybackMode = 'loop' | 'once';

/** Cause of the `dead` pin (drives priority 1 vs 2 — SPEC 06 §1.3). */
export type DeathCause = 'desync' | 'fall';

/**
 * Per-frame edge events the caller latched from the event bus this tick.
 * Every flag is a ONE-FRAME edge (true exactly on the frame the event
 * arrived); the resolver is stateless, so held events are the caller's job.
 */
export interface AnimationEvents {
  /** Landed this frame (airborne → grounded while falling). */
  landed: boolean;
  /** `harmony:damaged` arrived this frame (hurt overlay, locomotion intact). */
  hurt: boolean;
  /** Pulse action released this frame (one-shot, priority 4). */
  pulse: boolean;
  /** Injection cast started this frame (one-shot, priority 5). */
  inject: boolean;
}

/** Resolver input: controller state snapshot + this frame's events. */
export interface AnimationInput {
  /** Pinned/derived controller state (SPEC 06 §1.2). */
  controllerState: PlayerControllerState;
  /** Only meaningful while `controllerState === 'dead'`. */
  deadCause: DeathCause;
  /** Airborne moving up (vertical velocity > 0): jump vs fall. */
  rising: boolean;
  /** Horizontal speed in m/s (stride sync for walk/run). */
  horizontalSpeedMps: number;
  /** Active one-shot action still playing (caller tracks its timer). */
  pulseActive: boolean;
  injectActive: boolean;
  /**
   * Gait state from the PREVIOUS frame (`resolveGait` output — issue #188):
   * drives the walk→run threshold's hysteresis. Optional (defaults to false)
   * so tests / early callers omit it.
   */
  running?: boolean;
  /**
   * True while the caller's land-hold window (`ANIMATION_CONFIG.landHoldS`,
   * issue #188) is still open. Keeps `land` resolved on the frames AFTER the
   * one-frame `landed` edge while the player stands still, so the 0.2 s
   * crossfade completes and the landing recovery reads. Moving overrides it
   * — the hold never blocks movement.
   */
  landHold?: boolean;
  /** This frame's edges. */
  events: AnimationEvents;
}

/** One playback decision for the runtime mixer (part 4). */
export interface AnimationDecision {
  clip: JuanClipName;
  mode: AnimationPlaybackMode;
  /** Priority row of SPEC 06 §1.3 (1 = highest). Diagnostic only. */
  priority: number;
  /** Playback speed multiplier (1 unless stride-synced walk/run). */
  speed: number;
  /** Crossfade into this clip, s (spec range 0.15–0.25). */
  crossfadeS: number;
  /**
   * Additive `hurt` layer for this frame (0.5 s, priorities 8–12); null
   * when no damage edge arrived. Never replaces the resolved clip (RF-066).
   */
  overlay: { clip: 'hurt'; durationS: number } | null;
}

// ---------------------------------------------------------------------------
// Stride sync (SPEC 06 §1.3: playback speed = real speed / clip reference)
// ---------------------------------------------------------------------------

/**
 * Playback speed that keeps the feet under the body: real speed divided by
 * the clip's NATIVE stride speed, clamped (0.6–2.2) so extreme speeds only
 * squash the stride instead of breaking it.
 *
 * NOTE (issue #58 part 3 stride math, supersedes the E07d part 5 note): the
 * procedural clips are gone — the locomotion set is retargeted Mixamo mocap.
 * FK measurement (`scripts/blender/chr01_juan_measure_stride.py`) gives walk
 * 1.727 m foot path per 1.042 s loop (native 1.66 m/s) and run 2.077 m per
 * 0.708 s loop (native 2.93 m/s). The stride references are therefore the
 * measured native speeds (`ANIMATION_CONFIG.walkStrideReferenceMps` /
 * `runStrideReferenceMps`), NOT the cruise speeds: at cruise (3.2 / 6.0 m/s)
 * playback runs 1.93x / 2.05x — the mocap gaits are real strides and the
 * game's cruise speeds are deliberately heroic, so playback 1.0 at cruise
 * would slide. The clamp max opens from the spec's emergency 1.4 to 2.2 so
 * cruise stays unclamped and no-slide holds; the 0.6 floor keeps channeling
 * creep (0.77x) inside the guard.
 */
export function strideSyncSpeed(speedMps: number, referenceMps: number): number {
  const { min, max } = ANIMATION_CONFIG.playbackSpeedClamp;
  return Math.min(max, Math.max(min, speedMps / referenceMps));
}

// ---------------------------------------------------------------------------
// Resolver
// ---------------------------------------------------------------------------

/**
 * Walk-to-run gait threshold WITH hysteresis (issue #188, supersedes the old
 * `RUN_THRESHOLD_MPS = runReferenceSpeedMps` rule): a walker switches to the
 * run gait AT `runThresholdMps`; an existing runner holds the gait until the
 * speed drops a further `runThresholdHysteresisMps` below it, so speeds that
 * oscillate near the threshold cannot flip the gait (and clip) every frame.
 * Pure: same inputs, same output.
 */
export function resolveGait(speedMps: number, running: boolean): boolean {
  const { runThresholdMps, runThresholdHysteresisMps } = ANIMATION_CONFIG;
  if (running) return speedMps >= runThresholdMps - runThresholdHysteresisMps;
  return speedMps >= runThresholdMps;
}

/**
 * Resolves the current animation decision from the controller state and
 * this frame's events, following the SPEC 06 §1.3 priority table exactly.
 * Pure: same input, same output, no side effects.
 */
export function resolveAnimation(input: AnimationInput): AnimationDecision {
  const { controllerState, deadCause, rising, horizontalSpeedMps, events } = input;
  const crossfade = ANIMATION_CONFIG.crossfadeS;

  // Priority 1 — desync death: one-shot `death` (1.5 s clip, 1.2 s window).
  if (controllerState === 'dead' && deadCause === 'desync') {
    return decision('death', 'once', 1, crossfade, input);
  }
  // Priority 2 — fall death: `fall` keeps looping during the dead window.
  if (controllerState === 'dead') {
    return decision('fall', 'loop', 2, crossfade, input);
  }
  // Priority 3 — calibration pin: one-shot synced to the 2 s channel.
  if (controllerState === 'interacting') {
    return decision('calibrate', 'once', 3, crossfade, input);
  }
  // Priority 4 — pulse released (one-shot).
  if (input.pulseActive) {
    return decision('pulse', 'once', 4, crossfade, input);
  }
  // Priority 5 — injection cast in progress (one-shot).
  if (input.injectActive) {
    return decision('inject', 'once', 5, crossfade, input);
  }
  // Priority 6 — absorb channeling pin: loop. SPEC 06 §1.2 keeps the player
  // mobile at 40% speed while channeling, but `absorb` is authored as a
  // standing pose with planted legs: translating it would slide and no
  // playback rate can fix that (E07d part 5, documented deviation from the
  // §1.3 table). While channeling AND moving, the stride-synced locomotion
  // clip plays instead; the stationary channel keeps `absorb`.
  if (controllerState === 'channeling') {
    if (resolveGait(horizontalSpeedMps, input.running ?? false)) {
      return {
        ...decision('run', 'loop', 6, crossfade, input),
        speed: strideSyncSpeed(horizontalSpeedMps, ANIMATION_CONFIG.runStrideReferenceMps),
      };
    }
    if (horizontalSpeedMps > 0) {
      return {
        ...decision('walk', 'loop', 6, crossfade, input),
        speed: strideSyncSpeed(horizontalSpeedMps, ANIMATION_CONFIG.walkStrideReferenceMps),
      };
    }
    return decision('absorb', 'loop', 6, crossfade, input);
  }

  // Priorities 7–12: locomotion. The controller state is the source of
  // truth; the events only modulate it (land edge) within it.
  if (controllerState === 'airborne') {
    if (rising) {
      // The retargeted jump clip (trimmed to the takeoff) has its apex at
      // 0.50 s in-clip, while the controller's rise window is only ~0.35 s
      // (issue #58 review round 2): speed up the one-shot (≈ 1.44x, near
      // natural) so the clip's apex coincides with the controller's.
      // The resolver transitions to the `fall` loop at apex regardless of
      // the clip's remaining length, so no stop-at-frame is needed.
      return {
        ...decision('jump', 'once', 8, crossfade, input),
        speed: ANIMATION_CONFIG.jumpPlaybackSpeed,
      };
    }
    return decision('fall', 'loop', 9, crossfade, input);
  }

  // Grounded: the landing edge (priority 7) beats walk/run/idle for one
  // frame; the spec says it never blocks movement, hence an event and not
  // a state. Issue #188: while the caller's land-hold window is open AND the
  // player stands still, `land` keeps resolving so its 0.2 s crossfade
  // completes (previously the very next frame overrode it with idle/walk,
  // making the landing recovery invisible). Any movement overrides the hold
  // immediately — walking away from a landing is never blocked.
  if (controllerState === 'grounded') {
    if (events.landed) return decision('land', 'once', 7, crossfade, input);
    if (input.landHold && horizontalSpeedMps <= 0) {
      return decision('land', 'once', 7, crossfade, input);
    }
    if (resolveGait(horizontalSpeedMps, input.running ?? false)) {
      return {
        ...decision('run', 'loop', 10, crossfade, input),
        speed: strideSyncSpeed(horizontalSpeedMps, ANIMATION_CONFIG.runStrideReferenceMps),
      };
    }
    if (horizontalSpeedMps > 0) {
      return {
        ...decision('walk', 'loop', 11, crossfade, input),
        speed: strideSyncSpeed(horizontalSpeedMps, ANIMATION_CONFIG.walkStrideReferenceMps),
      };
    }
    return decision('idle', 'loop', 12, crossfade, input);
  }

  // Unknown controller state: caller bug — fail loudly instead of guessing.
  throw new Error(`Animation resolver: unknown controller state "${String(controllerState)}"`);
}

/** Builds a decision; the hurt overlay attaches on the damage edge. */
function decision(
  clip: JuanClipName,
  mode: AnimationPlaybackMode,
  priority: number,
  crossfadeS: number,
  input: AnimationInput,
): AnimationDecision {
  return {
    clip,
    mode,
    priority,
    speed: 1,
    crossfadeS,
    overlay: input.events.hurt
      ? { clip: 'hurt', durationS: ANIMATION_CONFIG.hurtOverlayS }
      : null,
  };
}
