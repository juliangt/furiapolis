/**
 * Pure Rail Hound FSM transition table — SPEC 07 §2 (E11 part 8, issue #12).
 *
 * Zero three.js / React / Rapier imports; rules only (core never imports
 * upward), same contract as `watcherFsm.ts`: the entity (`entities/RailHound.tsx`)
 * gathers per-frame edges (injection events, braking-section crossings),
 * calls `stepRailHoundFsm` and APPLIES the result — rail movement, clips and
 * telemetry live on the entity side.
 *
 * States and transitions (SPEC 07 §2):
 *
 *   patrol  → braking   the hound crosses the ARMED braking section (0 Hz
 *                       injected into `rx.n3.freno` armed it) — decelerates
 *                       over `brakeDurationS` (`brake` clip)
 *   braking → stalled   brake phase ends → hard stop for `stallDurationS`
 *                       (12 s, `stalled` clip)
 *   stalled → patrol    stall expires: patrol RESUMES at `resumeSpeedMps`
 *                       (2 m/s — the table's "2 tras el freno", slower than
 *                       the fresh 8 m/s cruise; the brake taught it caution)
 *   any     → diverted  switch edge (media phase −1 at the aguja receiver)
 *                       routes it to the dead track — PERMANENT for the run
 *                       (persistence is the PUZ-03-D save flag, RF-087)
 *
 * `diverted` is terminal in the FSM: only a fresh mount (save restore)
 * decides the initial route. All functions are pure: explicit inputs,
 * explicit outputs, no module-level state.
 */

import { RAILHOUND_FSM_CONFIG } from '../config';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** FSM states (SPEC 07 §2). */
export type RailHoundFsmStateId = 'patrol' | 'braking' | 'stalled' | 'diverted';

/** Full FSM state: the state id, its timer and the current cruise speed. */
export interface RailHoundFsmState {
  state: RailHoundFsmStateId;
  /** Seconds accumulated in the CURRENT state (reset on every transition). */
  stateTimeS: number;
  /** Cruise speed the patrol moves at right now (m/s). */
  cruiseSpeedMps: number;
}

/** Per-frame inputs gathered by the entity (edges — one frame only). */
export interface RailHoundFsmInputs {
  /** EDGE: the hound entered the armed braking section this frame. */
  brakeEdge: boolean;
  /** EDGE: the rail switch flipped to the dead track this frame. */
  divertEdge: boolean;
}

/** Initial FSM state (mount / restore): fresh patrol at full cruise. */
export function createRailHoundFsmState(): RailHoundFsmState {
  return {
    state: 'patrol',
    stateTimeS: 0,
    cruiseSpeedMps: RAILHOUND_FSM_CONFIG.patrolSpeedMps,
  };
}

/** Initial FSM state for a SAVE-RESTORED diverted hound (RF-087 mount). */
export function createDivertedRailHoundFsmState(): RailHoundFsmState {
  return {
    state: 'diverted',
    stateTimeS: 0,
    cruiseSpeedMps: RAILHOUND_FSM_CONFIG.patrolSpeedMps,
  };
}

/**
 * Save-registry latch of the diversion (RF-087): N3's PUZ-03-D solve IS the
 * diversion (issue #135). Only mounts whose def carries a dead track can be
 * diverted — switch-less hounds (N3's real threat, N4 interior) always mount
 * fresh regardless of the latch.
 */
export const RAILHOUND_DIVERT_PUZZLE_ID = 'PUZ-03-D';

/**
 * Mount decision for the RF-087 restore (pure; the entity calls it in its
 * lazy initializer): a hound starts DIVERTED only when its def has a dead
 * track AND the diversion latch is in the save registry.
 */
export function mountsDiverted(hasDeadTrack: boolean, puzzlesSolved: readonly string[]): boolean {
  return hasDeadTrack && puzzlesSolved.includes(RAILHOUND_DIVERT_PUZZLE_ID);
}

// ---------------------------------------------------------------------------
// Transition table
// ---------------------------------------------------------------------------

/**
 * Advance the FSM one frame. Returns a NEW state object (the caller stores
 * it in a ref — the entity never copies fields back).
 */
export function stepRailHoundFsm(
  current: RailHoundFsmState,
  inputs: RailHoundFsmInputs,
  deltaS: number,
): RailHoundFsmState {
  // The switch outranks everything (it reroutes the track itself).
  if (inputs.divertEdge && current.state !== 'diverted') {
    return { state: 'diverted', stateTimeS: 0, cruiseSpeedMps: current.cruiseSpeedMps };
  }

  switch (current.state) {
    case 'diverted':
      return current;

    case 'patrol': {
      if (inputs.brakeEdge) {
        return { state: 'braking', stateTimeS: 0, cruiseSpeedMps: current.cruiseSpeedMps };
      }
      return current;
    }

    case 'braking': {
      const t = current.stateTimeS + deltaS;
      if (t >= RAILHOUND_FSM_CONFIG.brakeDurationS) {
        return { state: 'stalled', stateTimeS: 0, cruiseSpeedMps: current.cruiseSpeedMps };
      }
      return { ...current, stateTimeS: t };
    }

    case 'stalled': {
      const t = current.stateTimeS + deltaS;
      if (t >= RAILHOUND_FSM_CONFIG.stallDurationS) {
        // Resume patrol at the CAUTIOUS speed (SPEC 07 §5: 2 m/s after the
        // brake — a stalled hound restarts slow even on a fresh track).
        return {
          state: 'patrol',
          stateTimeS: 0,
          cruiseSpeedMps: RAILHOUND_FSM_CONFIG.resumeSpeedMps,
        };
      }
      return { ...current, stateTimeS: t };
    }
  }
}

// ---------------------------------------------------------------------------
// Animation mapping
// ---------------------------------------------------------------------------

export interface RailHoundClipDecision {
  clip: 'idle' | 'run' | 'brake' | 'stalled' | 'divert' | 'alert';
  mode: 'loop' | 'once';
  speed: number;
  crossfadeS: number;
}

/**
 * Playback decision for the runtime mixer (in-place clips; the entity drives
 * translation):
 * - patrol/diverted → `run` looped at cruise/patrolSpeed (the gait slows
 *   visibly after a stall, per the cautious resume speed);
 * - braking → `brake` once (0.8 s deceleration read);
 * - stalled → `stalled` looped;
 * - `idle` and `divert` are mount/maneuver one-shots the entity triggers on
 *   edges (divert flip, contact pause) — not state-clips.
 */
export function resolveRailhoundClip(state: RailHoundFsmState): RailHoundClipDecision {
  switch (state.state) {
    case 'patrol':
    case 'diverted':
      return {
        clip: 'run',
        mode: 'loop',
        speed: Math.max(0.25, state.cruiseSpeedMps / RAILHOUND_FSM_CONFIG.patrolSpeedMps),
        crossfadeS: 0.2,
      };
    case 'braking':
      return { clip: 'brake', mode: 'once', speed: 1, crossfadeS: 0.1 };
    case 'stalled':
      return { clip: 'stalled', mode: 'loop', speed: 1, crossfadeS: 0.15 };
  }
}
