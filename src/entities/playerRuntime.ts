import type { PlayerControllerState } from '@/core/config';
import { SPAWN_CONFIG } from '@/core/config';

/**
 * Read-only per-frame snapshot of the player, written by the controller's
 * frame loop and readable by other systems (camera, HUD, debug) without
 * triggering React renders. Consumers must not mutate it; use
 * `setPlayerControllerState` for the external state pin.
 */
export const playerRuntime = {
  state: 'grounded' as PlayerControllerState,
  grounded: true,
  position: { x: SPAWN_CONFIG.position[0], y: SPAWN_CONFIG.position[1], z: SPAWN_CONFIG.position[2] },
  velocity: { x: 0, y: 0, z: 0 },
  yaw: SPAWN_CONFIG.yaw,
  /**
   * Camera yaw basis written every frame by the orbital camera rig and read
   * by the Player controller (camera-relative movement). Frame-mutable on
   * purpose: never put this in a store (it would re-render every frame).
   */
  cameraYaw: SPAWN_CONFIG.yaw,
  /** Rapier handle of the player rigid body (lets the camera exclude it from ray casts). */
  rigidBodyHandle: -1,
};

/** Module-level forced state (single player instance per session). */
let forcedState: PlayerControllerState | null = null;

/**
 * Pins the controller state externally (`interacting` / `dead`, later tied to
 * the interaction and health systems). Pass null to return to automatic
 * grounded/airborne/channeling resolution.
 */
export function setPlayerControllerState(next: PlayerControllerState | null): void {
  forcedState = next;
}

/** Current external pin, if any (consumed by the Player frame loop). */
export function getPlayerControllerStatePin(): PlayerControllerState | null {
  return forcedState;
}
