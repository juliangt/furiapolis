import type { Vec3 } from '@/core/config';
import type {
  BackdropMural,
  BackdropSkyline,
  BackdropWallRing,
} from '@/core/config';
import { Matrix4, Quaternion, Vector3 } from 'three';

/**
 * City backdrop placement math (issue #170). PURE and deterministic — same
 * input always yields the same placements (jitter = trig of the instance
 * index, no RNG, same convention as `decorationInstances.ts`). Tested in
 * `backdropMath.test.ts`; `CityBackdrop` only mounts the results as frozen
 * instanced meshes (no colliders — backdrop is outside the physics world).
 */

/** One skyline silhouette instance (composed into an InstancedMesh). */
export interface SkylineInstance {
  position: Vec3;
  /** Box footprint (width = tangential, depth = radial) and height. */
  width: number;
  depth: number;
  height: number;
  /** Yaw around the instance base (rad). */
  yaw: number;
  /** Index into the ring's palette. */
  colorIndex: number;
}

/** One perimeter wall segment (composed into an InstancedMesh). */
export interface WallSegment {
  position: Vec3;
  /** Segment arc length (X) and thickness (Z). */
  width: number;
  depth: number;
  height: number;
  /** Yaw so the segment's length runs tangent to the ring. */
  yaw: number;
  colorIndex: number;
}

/** A mural panel projected onto a wall ring. */
export interface MuralPlacement {
  position: Vec3;
  /** Yaw so the panel's +Z (front face) points at the ring center. */
  yaw: number;
}

// Scratch objects (module-level, mutated in place — no per-instance allocs).
const _pos = new Vector3();
const _mat = new Matrix4();
const _quat = new Quaternion();
const _scale = new Vector3();
const UP = new Vector3(0, 1, 0);

/**
 * Deterministic 0..1 jitter for an instance index (stable across
 * runs/machines — mirrors the decoration-instances convention).
 */
export function backdropJitter(index: number, salt = 0): number {
  return Math.sin(index * 12.9898 + salt * 78.233) * 0.5 + 0.5;
}

/**
 * Expand a skyline ring into silhouette instances. Buildings sit around the
 * ring with deterministic radial/height/width jitter; palette index follows
 * the same jitter so neighbors vary.
 */
export function buildSkylineRing(ring: BackdropSkyline): SkylineInstance[] {
  const instances: SkylineInstance[] = [];
  const [cx, , cz] = ring.center;

  for (let i = 0; i < ring.count; i++) {
    const j = backdropJitter(i);
    const j2 = backdropJitter(i, 1);
    const j3 = backdropJitter(i, 2);

    const angle = (i / ring.count) * Math.PI * 2;
    const radius = ring.radius + (j - 0.5) * 2 * ring.radiusJitter;
    const width = ring.minWidth + (ring.maxWidth - ring.minWidth) * j2;
    const depth = ring.minWidth + (ring.maxWidth - ring.minWidth) * j3;
    const height = ring.minHeight + (ring.maxHeight - ring.minHeight) * j;
    const yaw = (j2 - 0.5) * 2 * ring.yawJitter;

    instances.push({
      position: [cx + Math.cos(angle) * radius, ring.yBase, cz + Math.sin(angle) * radius],
      width,
      depth,
      height,
      yaw,
      colorIndex: Math.floor(j3 * ring.palette.length) % ring.palette.length,
    });
  }

  return instances;
}

/**
 * Perimeter wall segments: `count = circumference / segmentLength` boxes
 * laid tangentially around the ring, each facing inward. Returns raw
 * segments; geometry scale/compose happens in the component.
 */
export function buildWallSegments(wall: BackdropWallRing): WallSegment[] {
  const segments: WallSegment[] = [];
  const [cx, , cz] = wall.center;
  const circumference = 2 * Math.PI * wall.radius;
  const count = Math.max(3, Math.round(circumference / wall.segmentLength));

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    // Tangent direction at `angle`: (-sin, cos); yaw aligns local +X with it.
    const yaw = angle + Math.PI / 2;
    segments.push({
      position: [cx + Math.cos(angle) * wall.radius, wall.yBase, cz + Math.sin(angle) * wall.radius],
      width: circumference / count,
      depth: 2,
      height: wall.height,
      yaw,
      // Alternate between the two palette entries deterministically.
      colorIndex: i % wall.palette.length,
    });
  }

  return segments;
}

/**
 * Project a mural onto a wall ring: position on the ring at `angle`, raised
 * to `y`, yawed so the panel front (+Z) faces the ring CENTER (inward, so
 * players inside see it).
 */
export function projectMuralOnWall(
  wall: BackdropWallRing,
  mural: Pick<BackdropMural, 'angle' | 'y'>,
): MuralPlacement {
  const [cx, , cz] = wall.center;
  const { angle } = mural;
  // Inward direction = -(cos, sin). A plane's +Z maps under R_y(yaw) to
  // (sin yaw, cos yaw), so yaw = atan2(-cos, -sin) points +Z inward.
  const yaw = Math.atan2(-Math.cos(angle), -Math.sin(angle));
  return {
    position: [cx + Math.cos(angle) * wall.radius, mural.y, cz + Math.sin(angle) * wall.radius],
    yaw,
  };
}

/** Mural panel pulled 1 m inside the wall so it does not z-fight. */
export const MURAL_WALL_OFFSET = 1;

/**
 * Compose one instance matrix from a SkylineInstance/WallSegment (box:
 * geometry is a 1x1x1 unit box scaled by width/height/depth, base at Y=0).
 * Exported so tests can assert exact matrices and the component stays thin.
 */
export function composeBoxMatrix(
  position: Vec3,
  yaw: number,
  width: number,
  height: number,
  depth: number,
): number[] {
  _pos.set(position[0], position[1] + height / 2, position[2]);
  _quat.setFromAxisAngle(UP, yaw);
  _scale.set(width, height, depth);
  _mat.compose(_pos, _quat, _scale);
  return Array.from(_mat.toArray());
}
