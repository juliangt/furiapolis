import type { PlayerControllerState } from '@/core/config';
import { SPAWN_CONFIG } from '@/core/config';
import type { DeathCause } from '@/core/systems/animation';
import { resolveCarrierRide, type CarrierRideOffer } from '@/core/systems/carrier';

/**
 * Read-only per-frame snapshot of the player, written by the controller's
 * frame loop and readable by other systems (camera, HUD, debug) without
 * triggering React renders. Consumers must not mutate it; use
 * `setPlayerControllerState` for the external state pin.
 */
export const playerRuntime = {
  state: 'grounded' as PlayerControllerState,
  grounded: true,
  /**
   * Cause of the current `dead` pin (`fall` | `desync`, SPEC 06 §1.3). The
   * animation resolver needs it to pick priority 1 (`death`) vs 2 (`fall`).
   * Written when the respawn machine pins `dead`; read by the player's
   * animation model.
   */
  deadCause: 'fall' as DeathCause,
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
  /**
   * Wade state (SPEC 09 §N4 water rule): true while the feet are submerged
   * in a registered water sheet (movement at 60 %, jump allowed). Written
   * every frame by the controller; dev bridges/telemetry read it.
   */
  wading: false,
  /**
   * Applied gravity multiplier (E15 N7, SPEC 06 §1.1 altered gravity):
   * lerped GravityZone value the controller used this frame (1 = normal).
   * Frame telemetry for camera/debug; written by the controller per tick.
   */
  gravityScale: 1,
  /**
   * Inverted-gravity pose factor, 0 = upright → 1 = upside down (issue
   * #132): lerped by the controller over GRAVITY_ZONE_CONFIG.inversionFlipS
   * whenever the resolved zone state flips. Read by the camera rig (pivot
   * handling); frame telemetry, never React state.
   */
  invertedFactor: 0,
  /**
   * Upward acceleration applied on top of gravity this frame (m/s², issue
   * #132 — SPEC 08 §6 rule 6: the boss F3 pulse's "−0.5× upward impulse").
   * Written by the phase-3 conductor (0 when idle / above its soft
   * ceiling); consumed by the controller's vertical integration each tick.
   */
  upwardImpulseMps2: 0,
  /**
   * Dev-only camera-yaw request (E15 part 5 verification harness): when
   * non-null, the orbital camera rig SNAPS `yawRef` to this angle next frame
   * and clears it — deterministic aiming for automated fall-cost runs (the
   * drag-to-steer path cannot hit a heading precisely). Production never
   * writes it (same lifecycle convention as `requestTeleport`).
   */
  devCameraYaw: null as number | null,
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

/** Pending dev-bridge teleport (`__teleport(x, z)`), applied next frame. */
interface TeleportRequest {
  x: number;
  y: number | null;
  z: number;
}
let pendingTeleport: TeleportRequest | null = null;

/**
 * Dev/verification aid: requests a player teleport to `(x, z)` consumed by
 * the Player frame loop (keeps the snapshot read-only). `y` is optional —
 * omitted keeps the current altitude (ground height included).
 */
export function requestTeleport(x: number, z: number, y?: number): void {
  pendingTeleport = { x, z, y: y ?? null };
}

/** Consumes the pending teleport (Player frame loop); null when none. */
export function consumeTeleportRequest(): TeleportRequest | null {
  const request = pendingTeleport;
  pendingTeleport = null;
  return request;
}

/**
 * Pending platform carry delta (world-space translation to add to the
 * player's next movement), pushed per frame by kinematic carriers (E07 part
 * 4 PUZ-01-B) when the player is standing on them. Consumed — and cleared —
 * by the Player frame loop, same pattern as the teleport request: the
 * snapshot stays read-only and one carrier writes at most one carry/frame.
 */
let pendingCarry: { x: number; y: number; z: number } | null = null;

/** Push a carry delta for this frame (overwrites any unconsumed one). */
export function pushPlatformCarry(delta: { x: number; y: number; z: number }): void {
  pendingCarry = delta;
}

/** Consumes the pending carry (Player frame loop); null when none. */
export function consumePlatformCarry(): { x: number; y: number; z: number } | null {
  const carry = pendingCarry;
  pendingCarry = null;
  return carry;
}

/**
 * Generic carrier ride offers (RF-134, SPEC 13 §5.1): any number of
 * `KinematicCarrier` entities may hold the player in a given frame. Offers
 * accumulate here; the Player frame loop consumes exactly one resolved ride —
 * the highest deck under the capsule wins (`resolveCarrierRide`, SPEC 13
 * §5.1 req 3), so overlapping carriers can never double-carry.
 */
let pendingRideOffers: CarrierRideOffer[] = [];

/** Offer a ride for this frame (one call per carrier per frame). */
export function offerCarrierRide(offer: CarrierRideOffer): void {
  pendingRideOffers.push(offer);
}

/**
 * Consumes the resolved ride for this frame (Player frame loop); null when no
 * carrier holds the player. Clears every pending offer (one frame, one ride).
 */
export function consumeCarrierRide(): CarrierRideOffer | null {
  const ride = resolveCarrierRide(pendingRideOffers);
  pendingRideOffers = [];
  return ride;
}
