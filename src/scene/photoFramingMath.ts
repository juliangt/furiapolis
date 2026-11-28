/**
 * Pure framing math for the dev-only photo mode (issue #222). Extracted from
 * the QA bridge so the acceptance criteria are unit-testable without a
 * browser (same pattern as `orbitalCameraMath` / `backdropMath`).
 *
 * All functions are side-effect free: they take plain numbers and return
 * plain poses. The scene-side camera and the dev bridge only consume the
 * results.
 */

/** Axis-aligned bounding box of a scene, in world units. */
export interface SceneBounds {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

/** Camera pose consumed by `photoModeStore` / `PhotoModeCamera`. */
export interface FramingPose {
  position: [number, number, number];
  target: [number, number, number];
}

/** Center of a bounding box. */
export function boundsCenter(b: SceneBounds): [number, number, number] {
  return [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2];
}

/** Bounding-sphere radius that fully contains the box (half diagonal). */
export function boundsRadius(b: SceneBounds): number {
  const dx = b.maxX - b.minX;
  const dy = b.maxY - b.minY;
  const dz = b.maxZ - b.minZ;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) / 2;
}

/**
 * Cinematic establishing pose: orbit the scene bounds at `yawDeg` (0 = the
 * camera sits on +Z looking at the center) and `pitchDeg` above the horizon.
 * The distance fits the bounding sphere for a `fovDeg` vertical FOV with a
 * little headroom (`padding` ≥ 1 slightly widens the framing).
 */
export function framingOrbitPose(
  b: SceneBounds,
  yawDeg: number,
  pitchDeg: number,
  fovDeg: number,
  padding = 1.1,
): FramingPose {
  const center = boundsCenter(b);
  const radius = boundsRadius(b);
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (Math.max(-85, Math.min(85, pitchDeg)) * Math.PI) / 180;
  const fov = Math.max(10, Math.min(120, fovDeg));
  // Half-vertical view angle; distance so the sphere fits (padding widens).
  const distance = (radius / Math.sin((fov / 2) * (Math.PI / 180))) * padding;
  return {
    position: [
      center[0] + Math.sin(yaw) * Math.cos(pitch) * distance,
      center[1] + Math.sin(pitch) * distance,
      center[2] + Math.cos(yaw) * Math.cos(pitch) * distance,
    ],
    target: center,
  };
}

/**
 * Tripod orbit around an explicit center at a fixed distance — the bridge's
 * player-anchored establishing shot (level playfield scale is hand-tuned,
 * so the radius is a plain parameter, not derived from scene bounds).
 */
export function orbitCenterPose(
  centerX: number,
  centerY: number,
  centerZ: number,
  yawDeg: number,
  pitchDeg: number,
  distanceM: number,
): FramingPose {
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (Math.max(-85, Math.min(85, pitchDeg)) * Math.PI) / 180;
  const distance = Math.max(2, distanceM);
  return {
    position: [
      centerX + Math.sin(yaw) * Math.cos(pitch) * distance,
      centerY + Math.sin(pitch) * distance,
      centerZ + Math.cos(yaw) * Math.cos(pitch) * distance,
    ],
    target: [centerX, centerY, centerZ],
  };
}

/**
 * Third-person-ish pose around the player for character shots: camera at
 * `distance` behind the yaw heading and `height` above the capsule center,
 * looking slightly below eye level so the character stays framed with the
 * level behind.
 */
export function orbitPlayerPose(
  playerX: number,
  playerY: number,
  playerZ: number,
  yawDeg: number,
  distance = 4,
  height = 1.6,
): FramingPose {
  const yaw = (yawDeg * Math.PI) / 180;
  const clampedDistance = Math.max(1.5, distance);
  return {
    position: [
      playerX + Math.sin(yaw) * clampedDistance,
      playerY + Math.max(0.4, height),
      playerZ + Math.cos(yaw) * clampedDistance,
    ],
    target: [playerX, playerY + 0.9, playerZ],
  };
}
