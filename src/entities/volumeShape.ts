import type { Vec3 } from '@/core/config';
import {
  isInsideBeam,
  isInsideOrientedBox,
  isInsideSphere,
  type HalfExtents,
  type Vec3Like,
} from '@/core/systems/volumeShapes';

/**
 * Shared shape plumbing for zone entities (`DamageVolume`, `TriggerVolume`):
 * maps level-data props (half of them optional with defaults) onto the pure
 * containment tests in `core/systems/volumeShapes`. E02's axis-aligned
 * `isInsideBox` stays in `killVolumeMath.ts` for the `KillVolume`.
 */

export type VolumeShape = 'box' | 'sphere' | 'beam';

/**
 * Shape props shared by all volumes. Defaults reproduce the E05 AABB box so
 * existing level data keeps its behavior unchanged.
 */
export interface VolumeShapeProps {
  /** Volume shape (default `'box'`). */
  shape?: VolumeShape;
  /** BOX: full extents per axis, m. */
  size?: Vec3;
  /** BOX: rotation about +Y, radians (oriented box, RF-133). */
  yawRad?: number;
  /** SPHERE/BEAM: radius, m. */
  radius?: number;
  /** BEAM: direction from `position` (normalized internally). */
  direction?: Vec3;
  /** BEAM: segment length from `position`, m. */
  beamLength?: number;
}

/** Structural point (mirrors `playerRuntime.position`). */
export type Point3D = Vec3Like;

const DEFAULT_SIZE: Vec3 = [1.5, 1.5, 1.5];
const DEFAULT_RADIUS = 1;
const DEFAULT_DIRECTION: Vec3 = [1, 0, 0];
const DEFAULT_BEAM_LENGTH = 4;

/**
 * Containment test for a volume with the props above, centered at
 * `position`. Boundary counts as inside. Allocation-free.
 */
export function volumeContains(props: VolumeShapeProps, position: Vec3, point: Point3D): boolean {
  const center: Point3D = { x: position[0], y: position[1], z: position[2] };
  switch (props.shape ?? 'box') {
    case 'sphere':
      return isInsideSphere(point, center, props.radius ?? DEFAULT_RADIUS);
    case 'beam': {
      const dir = props.direction ?? DEFAULT_DIRECTION;
      return isInsideBeam(
        point,
        center,
        { x: dir[0], y: dir[1], z: dir[2] },
        props.beamLength ?? DEFAULT_BEAM_LENGTH,
        props.radius ?? DEFAULT_RADIUS,
      );
    }
    case 'box':
    default: {
      const size = props.size ?? DEFAULT_SIZE;
      return isInsideOrientedBox(
        point,
        center,
        { hx: size[0] / 2, hy: size[1] / 2, hz: size[2] / 2 } satisfies HalfExtents,
        props.yawRad ?? 0,
      );
    }
  }
}
