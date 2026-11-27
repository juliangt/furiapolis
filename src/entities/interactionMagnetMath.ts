/**
 * Pure interaction-magnet math (issue #163).
 *
 * No three.js / React / Rapier dependencies (the `scene/*Math.ts` /
 * `entities/*Math.ts` pattern): the frame driver (`Player.tsx`) calls
 * `resolveMagnet` once per tick with the selected interaction candidate and
 * applies the returned body-yaw target and slide-velocity bias. All
 * tunables come from `core/config/interaction.config.ts` (MAGNET_CONFIG).
 *
 * Feel contract:
 * - Body yaw only — the camera is never touched, so auto-follow cannot be
 *   fought (issue #163 AC).
 * - Always a micro-adjustment: the slide bias is capped in m/s and skipped
 *   entirely beyond `positionSnapRadiusM`.
 * - Yields to the player: suspended while moving (speed or move input),
 *   airborne or movement-locked (interacting/dead/channeling pins).
 */

import { MAGNET_CONFIG } from '@/core/config';

/** XZ point (plain object — no three.js dependency). */
export interface MagnetPoint {
  x: number;
  z: number;
}

/** Per-tick player state the magnet needs (XZ plane only). */
export interface MagnetPlayerState {
  playerX: number;
  playerZ: number;
  /** Current body yaw in rad (Player convention: atan2(vx, vz)). */
  yaw: number;
  /** Horizontal speed in m/s (suspends above `idleSpeedMps`). */
  speedMps: number;
  /** Move-input magnitude in 0..1 (suspends above `idleInputThreshold`). */
  moveInput: number;
  grounded: boolean;
  /** Interacting/dead pin — the magnet must never act while locked. */
  movementLocked: boolean;
}

/** Result of an active magnet tick. `null` = magnet suspended this tick. */
export interface MagnetResult {
  /** Body yaw to approach (rate-limited by the caller via `stepYawToward`). */
  yawTarget: number;
  /** Slide velocity bias (m/s, XZ) to add to the desired velocity. */
  biasX: number;
  biasZ: number;
}

/** Config subset actually consumed by the math (tests inject overrides). */
export type MagnetTuning = Omit<
  Pick<
    typeof MAGNET_CONFIG,
    | 'enabled'
    | 'maxRadiusM'
    | 'snapAngleDeg'
    | 'yawRateRadS'
    | 'standOffM'
    | 'positionSnapRadiusM'
    | 'positionSnapRate'
    | 'maxBiasMps'
    | 'idleSpeedMps'
    | 'idleInputThreshold'
  >,
  'enabled'
> & { enabled: boolean };

/**
 * Body yaw pointing from the player toward the target (Player convention:
 * `Math.atan2(vx, vz)` — matches `playerMovement.angleDelta`/`stepYawToward`
 * shortest-arc stepping). Degenerate same-point case returns the player yaw
 * (nothing to align to).
 */
export function magnetTargetYaw(
  playerX: number,
  playerZ: number,
  targetX: number,
  targetZ: number,
  fallbackYaw: number,
): number {
  const dx = targetX - playerX;
  const dz = targetZ - playerZ;
  if (dx === 0 && dz === 0) return fallbackYaw;
  return Math.atan2(dx, dz);
}

/**
 * The stand-off point: `standOffM` away from the TARGET, on the line
 * target→player (the player keeps their side of the object and slides
 * straight in front of it). Degenerate same-point case returns the target.
 */
export function magnetStandOff(
  targetX: number,
  targetZ: number,
  playerX: number,
  playerZ: number,
  standOffM: number,
): MagnetPoint {
  const dx = playerX - targetX;
  const dz = playerZ - targetZ;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) return { x: targetX, z: targetZ };
  const scale = standOffM / length;
  return { x: targetX + dx * scale, z: targetZ + dz * scale };
}

/**
 * Slide velocity bias toward the stand-off point: exponential approach of
 * the remaining offset (`positionSnapRate` 1/s), hard-capped to
 * `maxBiasMps` and zero beyond `positionSnapRadiusM` (out of snap range or
 * already well-aligned). Zero offset → zero bias.
 */
export function magnetPositionBias(
  playerX: number,
  playerZ: number,
  standOffX: number,
  standOffZ: number,
  tuning: MagnetTuning,
): { biasX: number; biasZ: number } {
  const dx = standOffX - playerX;
  const dz = standOffZ - playerZ;
  const distance = Math.hypot(dx, dz);
  if (distance < 1e-6 || distance > tuning.positionSnapRadiusM) {
    return { biasX: 0, biasZ: 0 };
  }
  // Exponential approach: v = remaining * rate, capped for micro-feel.
  const speed = Math.min(distance * tuning.positionSnapRate, tuning.maxBiasMps);
  return { biasX: (dx / distance) * speed, biasZ: (dz / distance) * speed };
}

/**
 * Resolves the magnet for this tick: `null` when suspended (no candidate,
 * disabled, out of radius, misaligned beyond `snapAngleDeg`, airborne,
 * movement-locked, or the player is actively moving). Otherwise returns the
 * yaw target plus the (possibly zero) slide bias.
 */
export function resolveMagnet(
  player: MagnetPlayerState,
  target: MagnetPoint | null,
  tuning: MagnetTuning = MAGNET_CONFIG,
): MagnetResult | null {
  if (!tuning.enabled || target === null) return null;
  if (!player.grounded || player.movementLocked) return null;
  if (player.moveInput > tuning.idleInputThreshold) return null;
  if (player.speedMps > tuning.idleSpeedMps) return null;

  const dx = target.x - player.playerX;
  const dz = target.z - player.playerZ;
  const distance = Math.hypot(dx, dz);
  if (distance > tuning.maxRadiusM) return null;

  // Misalignment gate: a candidate far off the facing direction (e.g.
  // selected by the camera cone while the body points elsewhere) never
  // yanks the body around — the player turns manually instead.
  const yawTarget = magnetTargetYaw(player.playerX, player.playerZ, target.x, target.z, player.yaw);
  const misalignment = Math.abs(angleDelta(player.yaw, yawTarget));
  if (misalignment > (tuning.snapAngleDeg * Math.PI) / 180) return null;

  const standOff = magnetStandOff(target.x, target.z, player.playerX, player.playerZ, tuning.standOffM);
  const bias = magnetPositionBias(player.playerX, player.playerZ, standOff.x, standOff.z, tuning);
  return { yawTarget, biasX: bias.biasX, biasZ: bias.biasZ };
}

/** Shortest signed angular distance wrapped to [-PI, PI] (local helper to stay leaf-level). */
function angleDelta(from: number, to: number): number {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}
