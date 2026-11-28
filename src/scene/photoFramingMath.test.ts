import { describe, expect, it } from 'vitest';
import {
  boundsCenter,
  boundsRadius,
  framingOrbitPose,
  orbitCenterPose,
  orbitPlayerPose,
  type SceneBounds,
} from './photoFramingMath';


const CUBE: SceneBounds = { minX: -5, minY: 0, minZ: -5, maxX: 5, maxY: 6, maxZ: 5 };

describe('boundsCenter', () => {
  it('returns the box center', () => {
    expect(boundsCenter(CUBE)).toEqual([0, 3, 0]);
  });

  it('works for non-symmetric boxes', () => {
    expect(boundsCenter({ minX: 0, minY: 0, minZ: 0, maxX: 2, maxY: 4, maxZ: 6 })).toEqual([
      1, 2, 3,
    ]);
  });
});

describe('boundsRadius', () => {
  it('is half the box diagonal', () => {
    // diagonal = sqrt(10²+6²+10²) ≈ 15.55
    expect(boundsRadius(CUBE)).toBeCloseTo(Math.sqrt(100 + 36 + 100) / 2, 5);
  });

  it('is 0 for a degenerate point box', () => {
    expect(boundsRadius({ minX: 1, minY: 1, minZ: 1, maxX: 1, maxY: 1, maxZ: 1 })).toBe(0);
  });
});

describe('framingOrbitPose', () => {
  it('places the camera on +Z at yaw 0', () => {
    const pose = framingOrbitPose(CUBE, 0, 10, 60);
    expect(pose.position[0]).toBeCloseTo(0, 5);
    expect(pose.position[2]).toBeGreaterThan(0);
    expect(pose.target).toEqual([0, 3, 0]);
  });

  it('yaw 180 mirrors the camera to −Z', () => {
    const pose = framingOrbitPose(CUBE, 180, 10, 60);
    expect(pose.position[0]).toBeCloseTo(0, 5);
    expect(pose.position[2]).toBeLessThan(0);
  });

  it('distance fits the bounding sphere for the given FOV', () => {
    const fov = 60;
    const pose = framingOrbitPose(CUBE, 0, 0, fov, 1);
    const expected = boundsRadius(CUBE) / Math.sin((fov / 2) * (Math.PI / 180));
    const [cx, cy, cz] = boundsCenter(CUBE);
    const offset = Math.hypot(
      pose.position[0] - cx,
      pose.position[1] - cy,
      pose.position[2] - cz,
    );
    expect(offset).toBeCloseTo(expected, 5);
  });

  it('padding widens the framing (camera moves back)', () => {
    const close = framingOrbitPose(CUBE, 0, 10, 60, 1);
    const wide = framingOrbitPose(CUBE, 0, 10, 60, 1.3);
    expect(Math.hypot(...wide.position)).toBeGreaterThan(Math.hypot(...close.position));
  });

  it('higher pitch raises the camera', () => {
    const low = framingOrbitPose(CUBE, 45, 5, 60);
    const high = framingOrbitPose(CUBE, 45, 45, 60);
    expect(high.position[1]).toBeGreaterThan(low.position[1]);
  });

  it('clamps extreme pitches', () => {
    const pose = framingOrbitPose(CUBE, 0, 180, 60);
    expect(pose.position[1]).toBeLessThan(
      framingOrbitPose(CUBE, 0, 85, 60).position[1] + 1e-6,
    );
  });
});

describe('orbitPlayerPose', () => {
  const px = 12;
  const py = 1;
  const pz = -3;

  it('looks at a point slightly above the player origin', () => {
    const pose = orbitPlayerPose(px, py, pz, 0);
    expect(pose.target).toEqual([px, py + 0.9, pz]);
  });

  it('yaw 0 puts the camera behind on +Z at the requested height', () => {
    const pose = orbitPlayerPose(px, py, pz, 0, 4, 1.6);
    expect(pose.position[0]).toBeCloseTo(px, 5);
    expect(pose.position[2]).toBeCloseTo(pz + 4, 5);
    expect(pose.position[1]).toBeCloseTo(py + 1.6, 5);
  });

  it('yaw 90 flips to +X', () => {
    const pose = orbitPlayerPose(px, py, pz, 90);
    expect(pose.position[0]).toBeCloseTo(px + 4, 5);
    expect(pose.position[2]).toBeCloseTo(pz, 5);
  });

  it('clamps distance and height to sane minimums', () => {
    const pose = orbitPlayerPose(px, py, pz, 0, 0.2, -5);
    expect(pose.position[2]).toBeCloseTo(pz + 1.5, 5);
    expect(pose.position[1]).toBeCloseTo(py + 0.4, 5);
  });
});

describe('orbitCenterPose', () => {
  it('orbits the center at the requested distance (yaw 0 → +Z)', () => {
    const pose = orbitCenterPose(10, 2, -4, 0, 10, 30);
    expect(pose.target).toEqual([10, 2, -4]);
    const offset = Math.hypot(
      pose.position[0] - 10,
      pose.position[1] - 2,
      pose.position[2] + 4,
    );
    expect(offset).toBeCloseTo(30, 5);
    expect(pose.position[2]).toBeGreaterThan(-4);
  });

  it('yaw rotates around the center', () => {
    const pose = orbitCenterPose(0, 0, 0, 90, 0, 20);
    expect(pose.position[0]).toBeCloseTo(20, 5);
    expect(pose.position[2]).toBeCloseTo(0, 5);
  });

  it('pitch lifts the camera and clamps extremes', () => {
    const flat = orbitCenterPose(0, 0, 0, 0, 0, 20);
    const high = orbitCenterPose(0, 0, 0, 0, 60, 20);
    expect(high.position[1]).toBeGreaterThan(flat.position[1]);
    expect(
      orbitCenterPose(0, 0, 0, 0, 200, 20).position[1],
    ).toBeCloseTo(orbitCenterPose(0, 0, 0, 0, 85, 20).position[1], 5);
  });

  it('clamps tiny distances to 2 m', () => {
    const pose = orbitCenterPose(0, 0, 0, 0, 0, 0.1);
    expect(pose.position[2]).toBeCloseTo(2, 5);
  });
});
