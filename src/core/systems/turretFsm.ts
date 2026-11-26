/**
 * Pure Searchlight Turret FSM transition table — SPEC 07 §3 (E13 part 1,
 * issue #14).
 *
 * Zero three.js / React / Rapier imports; rules only (core never imports
 * upward). The entity (`entities/SearchlightTurret.tsx`) gathers per-frame
 * inputs (beam-vs-player intersection from the Rapier raycast, absorb
 * edges from the bus), calls `stepTurretFsm` and APPLIES the result: the
 * rotor rotation (BaseYaw / ArmPitch nodes), the beam volume, the damage
 * registry write and telemetry live on the entity side; this module owns
 * only the transition table.
 *
 * States and transitions (SPEC 07 §3 FSM line):
 *
 *   sweep → lock      beam touches the player (`beamOnPlayer` edge) — the
 *                     beam IS the detection: it applies drain (25/s,
 *                     `turret-beam` source) AND alerts nearby Watchers
 *                     (the entity emits the chain-alert on the edge)
 *   lock  → sweep     beam no longer touching the player
 *   sweep|lock → frozen   motor frequency absorbed (media ~48 Hz emitter)
 *
 * `frozen` semantics (RF-063): the rotor stops AT ITS CURRENT ANGLE and
 * holds "hasta nueva inyección" — permanent for gameplay purposes; the
 * entity latches a save flag so the freeze survives death and sessions.
 * While frozen the motor emitter goes inactive (it can no longer be
 * absorbed twice) and the beam shuts off.
 *
 * The rotor itself: in `sweep` the yaw advances at the spec sweep speed
 * ping-ponging across the level-defined arc; in `lock` the rotor HOLDS the
 * yaw at which the beam caught the player (`lockTrackRadS = 0` — the spec
 * defines no tracking; the player escapes by leaving the beam line); in
 * `frozen` the yaw never changes again.
 *
 * All functions are pure: explicit inputs, explicit outputs, no mutation,
 * no module-level state.
 */

import { TURRET_FSM_CONFIG } from '../config';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** FSM states (SPEC 07 §3). */
export type TurretFsmStateId = 'sweep' | 'lock' | 'frozen';

/** Full FSM state: the state id plus the rotor memory the table needs. */
export interface TurretFsmState {
  state: TurretFsmStateId;
  /** Current JOINT-LOCAL yaw (rad; 0 = facing yaw, positive = right). */
  yaw: number;
  /** Ping-pong sweep direction (+1 / −1) — memory across bounces. */
  sweepDir: 1 | -1;
}

/** Per-frame inputs gathered by the entity. */
export interface TurretFsmInputs {
  /**
   * Beam intersects the player capsule THIS frame (entity-side raycast +
   * segment-distance test — SPEC 07 §3 "el haz ES la detección").
   */
  beamOnPlayer: boolean;
  /** Motor absorb COMMITTED this frame (one-frame edge from the bus). */
  absorbedEdge: boolean;
}

/** Initial FSM state (mount, before any restore). */
export function createTurretFsmState(initialYaw = 0): TurretFsmState {
  return { state: 'sweep', yaw: initialYaw, sweepDir: 1 };
}

/** Restored mount (RF-063 latch present in the save): frozen forever. */
export function createFrozenTurretState(initialYaw = 0): TurretFsmState {
  return { state: 'frozen', yaw: initialYaw, sweepDir: 1 };
}

/**
 * Respawn reset (SPEC 07 §0: "tras el respawn del jugador, todos los
 * enemigos vuelven a patrulla"). A live turret (`sweep` | `lock`) returns
 * to `sweep` resuming from its current yaw/direction; a motor-frozen
 * turret KEEPS its freeze (the RF-063 latch survives death by design).
 */
export function resetTurretFsm(previous: TurretFsmState): TurretFsmState {
  if (previous.state === 'frozen') return previous;
  return { state: 'sweep', yaw: previous.yaw, sweepDir: previous.sweepDir };
}

// ---------------------------------------------------------------------------
// Transition table
// ---------------------------------------------------------------------------

/**
 * Advance the FSM one frame. Returns a NEW state object (the caller stores
 * it in a ref; the previous object stays untouched for frame-order safety).
 */
export function stepTurretFsm(
  previous: TurretFsmState,
  inputs: TurretFsmInputs,
  dt: number,
  halfArcRad: number,
): TurretFsmState {
  // Highest priority: a motor absorb freezes from ANY live state, holding
  // the exact current yaw (RF-063 "congelada en su ángulo").
  if (inputs.absorbedEdge && previous.state !== 'frozen') {
    return { ...previous, state: 'frozen' };
  }
  if (previous.state === 'frozen') return previous;

  // Beam touches the player: the beam IS the detection (SPEC 07 §3).
  if (previous.state === 'sweep' && inputs.beamOnPlayer) {
    return { ...previous, state: 'lock' }; // rotor holds its yaw
  }

  // Beam lost: back to sweeping (from the held yaw, same direction memory).
  if (previous.state === 'lock' && !inputs.beamOnPlayer) {
    return { ...previous, state: 'sweep' };
  }

  // Rotor motion only in `sweep` (lock holds, frozen never moves again).
  if (previous.state !== 'sweep') return previous;

  const speed = TURRET_FSM_CONFIG.sweepSpeedRadS;
  let yaw = previous.yaw + previous.sweepDir * speed * dt;
  let sweepDir = previous.sweepDir;
  // Ping-pong across the level-defined arc (the spec's "barre un arco"
  // leaves the arc to the placement): clamp + flip at either extreme.
  if (yaw > halfArcRad) {
    yaw = halfArcRad;
    sweepDir = -1;
  } else if (yaw < -halfArcRad) {
    yaw = -halfArcRad;
    sweepDir = 1;
  }
  return { ...previous, yaw, sweepDir };
}

/**
 * True while the beam is LIVE (emitting): sweep and lock. Frozen turrets
 * shut the beam off (RF-063) — and stop draining.
 */
export function isTurretBeamLive(state: TurretFsmState): boolean {
  return state.state !== 'frozen';
}

/**
 * True on the `lock` ENTRY edge (the caller emits the nearby-Watcher alert
 * exactly once per lock — SPEC 07 §3 "aplica daño y alerta a Vigías
 * cercanos").
 */
export function isTurretLockEdge(
  previous: TurretFsmState,
  current: TurretFsmState,
): boolean {
  return current.state === 'lock' && previous.state === 'sweep';
}
