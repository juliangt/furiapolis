import { useEffect, useRef, useState } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import {
  AnimationMixer,
  LoopOnce,
  LoopRepeat,
  type AnimationAction,
  type Object3D,
} from 'three';
import { BlenderAsset, useBlenderModel, type NamedNodeMap } from '@/assets-pipeline';
import {
  ANIMATION_CONFIG,
  LOCOMOTION_AUDIO_CONFIG,
  VISION_CONFIG,
  type PlayerControllerState,
} from '@/core/config';
import { gameEvents } from '@/core/events';
import { resolveAnimation, type KaelClipName } from '@/core/systems/animation';
import { advanceStride, detectLocomotionEdges } from '@/core/systems/footsteps';
import { getGameDelta } from '@/core/time';
import { DiapasonTool } from '@/scene/DiapasonTool';
import { playerRuntime } from './playerRuntime';

/** Root node of the char.kael clone (mixer binding anchor). */
const KAEL_ROOT_NODE = 'FUR_CHR_01_Kael';
/** Forearm anchor for the Diapasón (CHR-02 mount point). */
const FORK_MOUNT_NODE = 'ForkMount';
/**
 * ForkMount's local +Y points out of the forearm (CHR-02 mounting note):
 * the tool is authored +Y toward the hand, so rotate the mount -90 deg
 * around local X to align them.
 */
const FORK_MOUNT_CORRECTION: [number, number, number] = [-Math.PI / 2, 0, 0];

/** Fallback one-shot durations (s) while a clip action is not resolved yet. */
const FALLBACK_CLIP_S: Partial<Record<KaelClipName, number>> = { pulse: 0.8, inject: 0.4 };

/**
 * Kael's animated visual (E07d part 4) — SPEC 06 §1.3.
 *
 * Renders the `char.kael` registry asset (never direct `useGLTF`) and drives
 * one `AnimationMixer` from the pure resolver (`core/systems/animation.ts`):
 * per frame it gathers the controller snapshot (`playerRuntime`, written by
 * the Player tick) plus one-frame edge events, calls `resolveAnimation` and
 * cross-fades (0.15–0.25 s) to the target action. NO React state in the frame
 * loop (AGENTS.md rule 1): mixer, actions and timers live in refs.
 *
 * Layering: the `hurt` overlay plays 0.5 s ON TOP of the resolved clip
 * (RF-066: damage never alters locomotion) as a second action on the mixer;
 * both weights blend during its fade — the resolved clip is never replaced.
 * Landing is detected from the grounded snapshot (airborne → grounded while
 * falling) and the `death` clip flows from the existing dead pin. The
 * dead→alive transition (checkpoint respawn, issue #54) forces a fresh clip
 * restart, and the mixer rebinds itself if the skeleton clone is recreated.
 */
/** Props for `KaelModel`. */
interface KaelModelProps {
  /**
   * Local position of the model root inside the parent body group. The
   * character GLB is authored feet-at-origin while the kinematic body group
   * is anchored at the capsule center, so the Player passes the capsule-half
   * downward offset (issue #90). Defaults to the origin.
   */
  position?: [number, number, number];
}

export function KaelModel({ position = [0, 0, 0] }: KaelModelProps) {
  // Shared cached GLTF (registry route); provides the clip list — the scene
  // clone comes from <BlenderAsset> below (SkeletonUtils clone per instance).
  const model = useBlenderModel('char.kael');

  const [forkMount, setForkMount] = useState<Object3D | null>(null);

  // --- Mixer state (refs only, mutated in the frame loop) -----------------
  const mixerRef = useRef<AnimationMixer | null>(null);
  const actionsRef = useRef<Partial<Record<KaelClipName, AnimationAction>>>({});
  const currentClipRef = useRef<KaelClipName | null>(null);
  const overlayRef = useRef<{ action: AnimationAction; timeLeft: number } | null>(null);
  // One-shot action timers (s; > 0 = the resolver should hold the clip).
  const pulseTimerRef = useRef(0);
  const injectTimerRef = useRef(0);
  // Land-clip hold timer (issue #188, s): armed on the `landed` edge with
  // `ANIMATION_CONFIG.landHoldS`, decremented per frame. While > 0 AND the
  // player stands still, the resolver keeps `land` so its crossfade completes.
  const landHoldTimerRef = useRef(0);
  // Gait state fed back into the resolver for the walk→run threshold
  // hysteresis (issue #188): `resolveGait`'s previous-frame output.
  const gaitRunningRef = useRef(false);
  // Event latches (one frame): landing edge + bus edges.
  const prevAirborneRef = useRef(false);
  // Previous frame's vertical velocity (issue #188): the landing impact is
  // read from the LAST airborne frame (the landing frame is already grounded
  // and zeroed by the controller).
  const prevVyRef = useRef(0);
  // Stride accumulator (issue #188, m): traveled distance toward the next
  // footfall; reset on stop / airborne (no phantom steps from stale distance).
  const strideAccumRef = useRef(0);
  const hurtEdgeRef = useRef(false);
  const pulsePendingRef = useRef(false);
  const injectPendingRef = useRef(false);

  /**
   * Forces the next resolved clip to `reset().play()` even if the resolver
   * picks the same clip as `currentClipRef` (issue #54: without this, the
   * first frame after the dead→alive transition can be swallowed when the
   * clip is unchanged across the death window, leaving bind pose until the
   * next clip switch).
   */
  const forceRestartRef = useRef(false);
  /** Previous controller state, to detect the dead→alive respawn edge. */
  const prevStateRef = useRef<PlayerControllerState | null>(null);

  /**
   * Binds the mixer to the CURRENT clone's root. `<BlenderAsset>` may deliver
   * a new node map when its skeleton clone is recreated (issue #54): the old
   * mixer would keep animating the detached clone while the rendered skeleton
   * sits in bind pose. Detect a root change, rebuild the mixer and invalidate
   * every cached artifact bound to it (issue #54).
   */
  const handleNodes = (nodes: NamedNodeMap) => {
    setForkMount(nodes[FORK_MOUNT_NODE] ?? null);
    const root = nodes[KAEL_ROOT_NODE];
    if (!root) return;
    if (mixerRef.current && mixerRef.current.getRoot() === root) return;
    // First bind, or rebind onto a fresh clone: drop the previous mixer and
    // every action/cache tied to it so `ensureAction` rebuilds on the live one.
    mixerRef.current?.stopAllAction();
    mixerRef.current = new AnimationMixer(root);
    actionsRef.current = {};
    currentClipRef.current = null;
    overlayRef.current = null;
    forceRestartRef.current = false;
  };

  useEffect(
    () => () => {
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
      // Refs survive simulated remounts (React StrictMode): clear the caches
      // too so the next bind rebuilds actions on the NEW mixer (issue #54).
      actionsRef.current = {};
      currentClipRef.current = null;
      overlayRef.current = null;
      forceRestartRef.current = false;
    },
    [],
  );

  // --- Event bus → one-frame latches (consumed by the frame loop) --------
  useEffect(
    () =>
      gameEvents.on('pulse:released', () => {
        pulsePendingRef.current = true;
      }),
    [],
  );
  // SPEC 06 §1.3 places `inject` on "cast in progress": issue #182 added
  // `frequency:inject-start`, so the clip now latches on cast START. The
  // `frequency:injected` latch is kept as a fallback (e.g. effects applied
  // by other systems) — a second latch within the clip's window is a no-op
  // because the frame loop consumes the pending flag once.
  useEffect(
    () =>
      gameEvents.on('frequency:inject-start', () => {
        injectPendingRef.current = true;
      }),
    [],
  );
  useEffect(
    () =>
      gameEvents.on('frequency:injected', () => {
        injectPendingRef.current = true;
      }),
    [],
  );
  useEffect(
    () =>
      gameEvents.on('harmony:damaged', () => {
        hurtEdgeRef.current = true;
      }),
    [],
  );

  /** Resolves (and caches) the action for a clip; null if not bound yet. */
  const ensureAction = (clip: KaelClipName): AnimationAction | null => {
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

  useFrame(() => {
    const mixer = mixerRef.current;
    // Simulation delta (RF-137): animations freeze while paused/hidden.
    const delta = getGameDelta();
    if (!mixer || delta === 0) return;
    mixer.update(delta);

    // --- One-shot timers + pending bus events → durations ------------------
    if (pulsePendingRef.current) {
      pulseTimerRef.current = ensureAction('pulse')?.getClip().duration ?? FALLBACK_CLIP_S.pulse ?? 0;
      pulsePendingRef.current = false;
    }
    if (injectPendingRef.current) {
      injectTimerRef.current = ensureAction('inject')?.getClip().duration ?? FALLBACK_CLIP_S.inject ?? 0;
      injectPendingRef.current = false;
    }
    if (pulseTimerRef.current > 0) pulseTimerRef.current = Math.max(0, pulseTimerRef.current - delta);
    if (injectTimerRef.current > 0) injectTimerRef.current = Math.max(0, injectTimerRef.current - delta);

    // --- Hurt overlay lifecycle (0.5 s above priorities 8–12) --------------
    const overlay = overlayRef.current;
    if (overlay) {
      overlay.timeLeft -= delta;
      if (overlay.timeLeft <= 0) {
        overlay.action.fadeOut(ANIMATION_CONFIG.crossfadeS);
        overlayRef.current = null;
      }
    }

    // --- Snapshot + edges (one frame lag behind the Player tick: fine) -----
    const rt = playerRuntime;
    // Jump/landing edges via the pure detector (issue #188): the landing
    // predicate matches the animation edge below (airborne → grounded while
    // descending), `jumped` only fires on a deliberate takeoff (rising).
    const edges = detectLocomotionEdges(
      { grounded: !prevAirborneRef.current, verticalVelocityMps: prevVyRef.current },
      { grounded: rt.grounded, verticalVelocityMps: rt.velocity.y },
    );
    const landed = edges.landed;
    prevAirborneRef.current = !rt.grounded;
    prevVyRef.current = rt.velocity.y;
    // Locomotion audio events (issue #188): jump takeoff + impact landing.
    if (edges.jumped) gameEvents.emit('player:jumped', {});
    if (edges.landed) gameEvents.emit('player:landed', { impact01: edges.impact01 });
    // Stride-distance footsteps: accumulate ground distance while moving;
    // reset when stopped or airborne so stale distance never ticks steps.
    const horizontalSpeed = Math.hypot(rt.velocity.x, rt.velocity.z);
    const footstepCfg = LOCOMOTION_AUDIO_CONFIG.footstep;
    if (rt.grounded && horizontalSpeed >= footstepCfg.minSpeedMps && rt.state !== 'dead') {
      const running = gaitRunningRef.current;
      const stride = advanceStride(strideAccumRef.current, horizontalSpeed * delta, running);
      strideAccumRef.current = stride.accumM;
      for (let i = 0; i < stride.steps; i++) {
        gameEvents.emit('player:footstep', { running, wading: rt.wading });
      }
    } else {
      strideAccumRef.current = 0;
    }
    const hurtEdge = hurtEdgeRef.current;
    hurtEdgeRef.current = false;
    // Land hold (issue #188): arm on the landing edge, tick down per frame.
    if (landed) landHoldTimerRef.current = ANIMATION_CONFIG.landHoldS;
    else if (landHoldTimerRef.current > 0) {
      landHoldTimerRef.current = Math.max(0, landHoldTimerRef.current - delta);
    }

    // Respawn edge (issue #54): leaving the dead pin must guarantee a fresh
    // `reset().play()` on the next decision, even when the clip is unchanged
    // across the death window (e.g. falling → fall-death → idle is fine, but
    // any cache/mixer discontinuity would otherwise swallow the restart and
    // leave bind pose until the next clip switch).
    const respawnEdge = prevStateRef.current === 'dead' && rt.state !== 'dead';
    prevStateRef.current = rt.state;
    if (respawnEdge) forceRestartRef.current = true;

    const decision = resolveAnimation({
      controllerState: rt.state,
      deadCause: rt.deadCause,
      rising: rt.velocity.y > 0,
      horizontalSpeedMps: horizontalSpeed,
      pulseActive: pulseTimerRef.current > 0,
      injectActive: injectTimerRef.current > 0,
      // Issue #188: hysteresis state + land-hold window (frames after the
      // `landed` edge, standing still).
      running: gaitRunningRef.current,
      landHold: landHoldTimerRef.current > 0,
      events: { landed, hurt: hurtEdge, pulse: false, inject: false },
    });
    // Track the gait so the NEXT frame's threshold uses hysteresis. The
    // resolver only re-decides the gait on walk/run frames; on other clips
    // (land, one-shots, airborne) the previous state carries over.
    gaitRunningRef.current =
      decision.clip === 'run' ? true : decision.clip === 'walk' ? false : gaitRunningRef.current;

    // --- Cross-fade to the resolved clip -----------------------------------
    const action = ensureAction(decision.clip);
    if (action) {
      const needsRestart =
        decision.clip !== currentClipRef.current ||
        forceRestartRef.current ||
        // A finished one-shot re-triggered under the same clip (e.g. two
        // pulses back to back): replay it instead of staying clamped. The
        // land-hold frames (issue #188) are the exception: the clip was
        // chosen by the HOLD, not a fresh edge, so a finished/clamped `land`
        // keeps its last pose instead of replaying from frame 0 every frame.
        (decision.mode === 'once' &&
          !action.isRunning() &&
          !(decision.clip === 'land' && !landed));
      if (needsRestart) {
        forceRestartRef.current = false;
        // Same-clip forced restart (respawn edge): `prev` IS `action`, so a
        // fadeOut would cancel the fresh fadeIn — only fade a real switch.
        const prevClip = currentClipRef.current;
        const prev = prevClip && prevClip !== decision.clip ? actionsRef.current[prevClip] : null;
        action.reset();
        action.setLoop(decision.mode === 'loop' ? LoopRepeat : LoopOnce, Infinity);
        if (decision.mode === 'once') action.clampWhenFinished = true;
        action.fadeIn(decision.crossfadeS).play();
        prev?.fadeOut(decision.crossfadeS);
        currentClipRef.current = decision.clip;
      }
      // Stride sync (walk/run) arrives in `decision.speed`; everything else is 1.
      action.setEffectiveTimeScale(decision.speed);
    }

    // DEV telemetry (E07d review session): current clip + overlay for the
    // browser walk-through. Never shipped — stripped from prod builds.
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__kaelAnim = {
        clip: decision.clip,
        speed: decision.speed,
        hurtOverlay: overlayRef.current !== null,
      };
    }

    // --- Hurt overlay starts ON TOP (locomotion clip untouched) ------------
    if (decision.overlay && !overlayRef.current) {
      const hurtAction = ensureAction('hurt');
      if (hurtAction) {
        hurtAction.reset();
        hurtAction.setLoop(LoopOnce, Infinity);
        hurtAction.clampWhenFinished = true;
        hurtAction.fadeIn(ANIMATION_CONFIG.crossfadeS / 2).play();
        overlayRef.current = { action: hurtAction, timeLeft: decision.overlay.durationS };
      }
    }
  });

  return (
    <>
      {/* Schematic Vision (E07d part 6, SPEC 04 §3): the ink-silhouette
          treatment tag is inherited down the subtree, covering every skinned
          mesh — and the Diapasón portaled into ForkMount, whose brass keeps
          silhouette under Vision per the spec row. */}
      <BlenderAsset
        asset="char.kael"
        position={position}
        onNodesReady={handleNodes}
        userData={{ [VISION_CONFIG.treatmentTag]: 'ink-silhouette' }}
      />
      {forkMount
        ? createPortal(
            // Position zero: the anchor carries the placement; only the
            // documented -90 deg local-X correction is applied.
            <DiapasonTool position={[0, 0, 0]} rotation={FORK_MOUNT_CORRECTION} />,
            forkMount,
          )
        : null}
    </>
  );
}
