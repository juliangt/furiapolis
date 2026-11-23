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

/** Action the frame driver must apply to the body this tick. */
export type RespawnAction = 'pin-dead' | 'teleport' | null;

export interface RespawnMachine {
  phase: RespawnPhase;
  /** Seconds accumulated in the current phase. */
  timer: number;
}

/** Initial machine state. */
export function createRespawnMachine(): RespawnMachine {
  return { phase: 'alive', timer: 0 };
}

/**
 * Feed an external fall event (from the `player:fell` bus channel).
 * Idempotent while already dead: a second kill volume cannot restart the
 * dead window mid-fall.
 */
export function notifyFall(machine: RespawnMachine): RespawnAction {
  if (machine.phase !== 'alive') return null;
  machine.phase = 'dead';
  machine.timer = 0;
  return 'pin-dead';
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
