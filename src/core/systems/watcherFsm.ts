/**
 * Pure Watcher FSM transition table — SPEC 07 §1 (E09 part 2, issue #10).
 *
 * Zero three.js / React / Rapier imports; rules only (core never imports
 * upward). The entity (`entities/WatcherAutomaton.tsx`) gathers per-frame
 * inputs (detection evaluation, pulse edges), calls `stepWatcherFsm` and
 * APPLIES the result: movement, animation and telemetry live on the entity
 * side; this module owns only the transition table and the clip mapping.
 *
 * States and transitions (SPEC 07 §1):
 *
 *   patrol → alert     hysteresis-confirmed detection (3 conditions, 0.3 s)
 *   alert  → chase     alert timer expires (0.6 s shriek/turn phase)
 *   chase  → search    vision lost for 3 s (grace) OR chase budget (8 s) spent
 *   search → chase     target re-acquired (cone + line of sight)
 *   search → patrol    search timer expires (6 s)
 *   patrol → alert     CHAIN ALERT edge (another Watcher shrieked within 15 m,
 *                      E09 part 4) — enters `alert` WITHOUT a shriek of its
 *                      own (`shrieked: false`)
 *   patrol|alert|chase|search → stunned   pulse edge (5 s) — highest priority
 *   stunned → patrol   stun timer expires
 *   stunned (held)     a pulse edge DURING stun re-arms the 5 s window
 *                      (E16 #17, SPEC 08 §3: the boss F2 opening requires
 *                      HOLDABLE neutralization — without re-arming, a 5 s
 *                      stun could never hold ≥ 10 s. Base levels unaffected:
 *                      a mid-stun pulse previously did nothing).
 *
 * Memory / anti-flicker (plan part-0 finding 1): the strict hysteresis of
 * `stepDetectionHysteresis` resets on the FIRST frame without conditions, so
 * the sweeping cone makes `detected` flicker at the cone borders. This FSM
 * adds the missing memory:
 *
 * - ACQUIRED-mode visibility (`alert`/`chase`/`search`) drops the
 *   illumination condition (SPEC 07 §0.1: the target was already acquired —
 *   shadow only protects BEFORE detection) and is debounced by a
 *   `loseVisionGraceS` grace: `chase` only degrades to `search` after the
 *   target has been invisible CONTINUOUSLY for that long, so a sweeping cone
 *   re-crossing does not cancel a pursuit.
 * - `lastSeen` carries the target position across `chase → search` so the
 *   search behavior has an anchor.
 *
 * All functions are pure: explicit inputs, explicit outputs, no mutation, no
 * module-level state.
 */

import { WATCHER_FSM_CONFIG } from '../config';

/** World-space point (plain object shape — matches `playerRuntime.position`). */
export interface WatcherPoint {
  x: number;
  y: number;
  z: number;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** FSM states (SPEC 07 §1). */
export type WatcherFsmStateId = 'patrol' | 'alert' | 'chase' | 'search' | 'stunned';

/** Full FSM state: the state id plus the timers the transition table needs. */
export interface WatcherFsmState {
  state: WatcherFsmStateId;
  /** Seconds accumulated in the CURRENT state (reset on every transition). */
  stateTimeS: number;
  /** Chase memory: seconds since vision was last held (0 while visible). */
  lostVisionS: number;
  /** Last seen target position (chase/search anchor; null until acquired). */
  lastSeen: WatcherPoint | null;
  /**
   * True when THIS watcher entered `alert` via its own confirmed detection
   * (E09 part 4): it owns the shriek — `shriek` clip + Diapasón lock +
   * chain-alert broadcast. Chain-alerted watchers enter `alert` silently.
   */
  shrieked: boolean;
}

/** Per-frame inputs gathered by the entity. */
export interface WatcherFsmInputs {
  /**
   * Confirmed detection (patrol trigger): the FULL three-condition model
   * (cone + line of sight + illuminated) held for `hysteresisS` — the
   * `stepDetectionHysteresis` result.
   */
  detected: boolean;
  /**
   * ACQUIRED-mode visibility (alert/chase/search): cone + line of sight,
   * WITHOUT the illumination condition (SPEC 07 §0.1 — shadow only protects
   * before detection).
   */
  targetVisible: boolean;
  /** Pulse stun EDGE this frame (one frame only; entity latches the bus). */
  stunned: boolean;
  /**
   * Chain-alert EDGE this frame (E09 part 4): another Watcher's shriek was
   * heard within `chainAlertRadiusM`. Only honored in `patrol` — already
   * acquired watchers keep their state, `alert` is never restarted.
   */
  chainAlerted: boolean;
}

/** Initial FSM state (mount / respawn). */
export function createWatcherFsmState(): WatcherFsmState {
  return { state: 'patrol', stateTimeS: 0, lostVisionS: 0, lastSeen: null, shrieked: false };
}

/** Respawn reset (SPEC 07 §0: all Watchers return to patrol on respawn). */
export function resetWatcherFsm(_previous: WatcherFsmState): WatcherFsmState {
  return createWatcherFsmState();
}

/** Convenience aliases for the config timers. */
const ALERT_S = WATCHER_FSM_CONFIG.alertDurationS;
const CHASE_S = WATCHER_FSM_CONFIG.chaseDurationS;
const LOSE_S = WATCHER_FSM_CONFIG.loseVisionGraceS;
const SEARCH_S = WATCHER_FSM_CONFIG.searchDurationS;
const STUN_S = WATCHER_FSM_CONFIG.stunDurationS;

// ---------------------------------------------------------------------------
// Transition table
// ---------------------------------------------------------------------------

/**
 * Advance the FSM one frame. Returns a NEW state object (the caller stores
 * it in a ref — the entity never copies fields back).
 */
export function stepWatcherFsm(
  current: WatcherFsmState,
  inputs: WatcherFsmInputs,
  deltaS: number,
): WatcherFsmState {
  // Stun overrides EVERYTHING (SPEC 07 §0: pulse → stunned 5 s).
  if (inputs.stunned && current.state !== 'stunned') {
    return { state: 'stunned', stateTimeS: 0, lostVisionS: 0, lastSeen: current.lastSeen, shrieked: false };
  }

  switch (current.state) {
    case 'stunned': {
      // A pulse edge during stun re-arms the window (see the header table —
      // E16 #17 / SPEC 08 §3 holdable neutralization).
      const t = inputs.stunned ? 0 : current.stateTimeS + deltaS;
      if (t >= STUN_S) return { state: 'patrol', stateTimeS: 0, lostVisionS: 0, lastSeen: null, shrieked: false };
      return { ...current, stateTimeS: t };
    }

    case 'patrol': {
      // Own confirmed detection wins over a chain alert (the watcher that
      // SEES the player shrieks; a chain-alerted one only turns alert).
      if (inputs.detected || inputs.chainAlerted) {
        return {
          state: 'alert',
          stateTimeS: 0,
          lostVisionS: 0,
          lastSeen: current.lastSeen,
          shrieked: inputs.detected,
        };
      }
      return current;
    }

    case 'alert': {
      const t = current.stateTimeS + deltaS;
      // Carry `shrieked` into chase: the shriek clip spans the 0.6 s alert
      // phase plus the first tail of the chase (clip is 1.2 s).
      if (t >= ALERT_S) return { state: 'chase', stateTimeS: 0, lostVisionS: 0, lastSeen: current.lastSeen, shrieked: current.shrieked };
      return { ...current, stateTimeS: t };
    }

    case 'chase': {
      const lost = inputs.targetVisible ? 0 : current.lostVisionS + deltaS;
      const t = current.stateTimeS + deltaS;
      if (lost >= LOSE_S) {
        return { state: 'search', stateTimeS: 0, lostVisionS: lost, lastSeen: current.lastSeen, shrieked: false };
      }
      if (t >= CHASE_S) {
        return { state: 'search', stateTimeS: 0, lostVisionS: 0, lastSeen: current.lastSeen, shrieked: false };
      }
      return { ...current, stateTimeS: t, lostVisionS: lost };
    }

    case 'search': {
      // Re-acquire: cone + line of sight (acquired mode) is enough — no new
      // 0.3 s confirm, the target is already known (memory from part 0).
      if (inputs.targetVisible) {
        return { state: 'chase', stateTimeS: 0, lostVisionS: 0, lastSeen: current.lastSeen, shrieked: false };
      }
      const t = current.stateTimeS + deltaS;
      if (t >= SEARCH_S) return { state: 'patrol', stateTimeS: 0, lostVisionS: 0, lastSeen: null, shrieked: false };
      return { ...current, stateTimeS: t };
    }
  }
}

/** True while the watcher is in an acquired (threat) phase — damage window. */
export function isWatcherAcquired(state: WatcherFsmStateId): boolean {
  return state === 'alert' || state === 'chase';
}

// ---------------------------------------------------------------------------
// Animation mapping
// ---------------------------------------------------------------------------

/**
 * Playback decision for the runtime mixer. `chase` and `search` have NO
 * dedicated clips yet (deferred in E09 part 1), so they map onto existing
 * ones (documented deviation, SPEC 07 §1):
 *
 * - patrol  → `patrol` looped at 1×
 * - alert   → `shriek` ONCE when the alert came from this watcher's own
 *             detection (`shrieked`, E09 part 4 — the 1.2 s clip spans the
 *             0.6 s alert phase and the first tail of the chase); a
 *             chain-alerted alert loops `alert` instead (silent turn)
 * - chase   → `patrol` looped FASTER (speed = chase/patrol speed ratio — the
 *             march reads as a run when the body moves at chase speed),
 *             after the shriek tail
 * - search  → `alert` looped SLOWER (0.75× — a slow head/lamp sweep reads as
 *             looking around)
 * - stunned → `stunned` once (clamped), then `recover` once for the tail of
 *             the stun (entity checks `recoverWindowS`).
 */
export interface WatcherClipDecision {
  clip: 'idle' | 'patrol' | 'alert' | 'shriek' | 'stunned' | 'recover';
  mode: 'loop' | 'once';
  speed: number;
  crossfadeS: number;
}

/**
 * Additional mapping rule: during `stunned`, the last `recoverWindowS`
 * seconds play `recover` once so the watcher stands back up exactly when the
 * state exits to patrol.
 */
export function resolveWatcherClip(
  state: WatcherFsmState,
  recoverWindowS: number = 1.0,
): WatcherClipDecision {
  const remainingS = WATCHER_FSM_CONFIG.stunDurationS - state.stateTimeS;
  // The `shriek` clip (1.2 s) plays over the 0.6 s alert phase and the same
  // tail into chase (clip length minus alert — keeps the whole cry on screen).
  const SHRIEK_CLIP_TAIL_S = 0.6;
  switch (state.state) {
    case 'patrol':
      return { clip: 'patrol', mode: 'loop', speed: 1, crossfadeS: 0.2 };
    case 'alert':
      if (state.shrieked) return { clip: 'shriek', mode: 'once', speed: 1, crossfadeS: 0.1 };
      return { clip: 'alert', mode: 'loop', speed: 1, crossfadeS: 0.1 };
    case 'chase':
      if (state.shrieked && state.stateTimeS < SHRIEK_CLIP_TAIL_S) {
        return { clip: 'shriek', mode: 'once', speed: 1, crossfadeS: 0.1 };
      }
      return {
        clip: 'patrol',
        mode: 'loop',
        speed: WATCHER_FSM_CONFIG.chaseSpeedMps / WATCHER_FSM_CONFIG.patrolSpeedMps,
        crossfadeS: 0.2,
      };
    case 'search':
      return { clip: 'alert', mode: 'loop', speed: 0.75, crossfadeS: 0.3 };
    case 'stunned':
      if (remainingS <= recoverWindowS) {
        return { clip: 'recover', mode: 'once', speed: 1, crossfadeS: 0.15 };
      }
      return { clip: 'stunned', mode: 'once', speed: 1, crossfadeS: 0.1 };
  }
}
