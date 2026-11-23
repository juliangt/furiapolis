/**
 * Pure respawn state machine (E02 part 5, SPEC 01 RF-004).
 *
 * Falling into a kill volume is never damage: the player is pinned as `dead`
 * for a short window, then teleported to the spawn transform with all
 * velocity zeroed and the grounded state restored. No three.js / React /
 * Rapier dependencies — the `Player` frame loop drives `tick` and applies
 * the resulting action to the Rapier body.
 */

/** Spawn transform the player returns to (SPAWN_CONFIG or a scene prop). */
export interface RespawnSpawn {
  position: { x: number; y: number; z: number };
  yaw: number;
}

export type RespawnPhase = 'alive' | 'dead';

/** What killed the player this window: fall (RF-004) or desync death (E05). */
export type RespawnCause = 'fall' | 'desync';

/** Action the frame driver must apply to the body this tick. */
export type RespawnAction = 'pin-dead' | 'teleport' | null;

export interface RespawnMachine {
  phase: RespawnPhase;
  /** Seconds accumulated in the current phase. */
  timer: number;
  /** Cause of the CURRENT dead window (fall is the default/baseline). */
  cause: RespawnCause;
}

/** Initial machine state. */
export function createRespawnMachine(): RespawnMachine {
  return { phase: 'alive', timer: 0, cause: 'fall' };
}

/**
 * Feed an external death event into the machine. Both respawn paths —
 * kill volumes (`player:fell`, cause `'fall'`) and desynchronization
 * (`player:died`, cause `'desync'`, E05 part 7) — converge HERE so RF-004
 * stays a single flow. Idempotent while already dead: a second kill cannot
 * restart the dead window mid-fall.
 */
export function notifyDeath(machine: RespawnMachine, cause: RespawnCause): RespawnAction {
  if (machine.phase !== 'alive') return null;
  machine.phase = 'dead';
  machine.timer = 0;
  machine.cause = cause;
  return 'pin-dead';
}

/** Feed an external fall event (from the `player:fell` bus channel). */
export function notifyFall(machine: RespawnMachine): RespawnAction {
  return notifyDeath(machine, 'fall');
}

/**
 * Advances the machine by `dt` seconds.
 *
 * - `alive`: ticks the timer (unused, keeps the shape uniform) → no action.
 * - `dead`: once `deadDuration` elapses, transitions back to `alive` and
 *   returns `'teleport'` exactly once.
 */
export function tickRespawn(machine: RespawnMachine, dt: number, deadDuration: number): RespawnAction {
  machine.timer += dt;
  if (machine.phase === 'dead' && machine.timer >= deadDuration) {
    machine.phase = 'alive';
    machine.timer = 0;
    return 'teleport';
  }
  return null;
}
