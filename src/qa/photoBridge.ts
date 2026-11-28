import { usePhotoModeStore } from '@/core/store/photoModeStore';
import { playerRuntime } from '@/entities/playerRuntime';
import {
  boundsCenter,
  boundsRadius,
  framingOrbitPose,
  orbitPlayerPose,
  type SceneBounds,
} from '@/scene/photoFramingMath';

/**
 * DEV-ONLY photo bridge (issue #222): exposes `window.__photo` so an
 * automation session (browser driver / console) can drive the free photo
 * camera and capture UI-free cover-art screenshots of real gameplay. Same
 * static dev gate as `attachQaBridge` — the tree-shaken production bundle
 * never installs it.
 *
 * Scene-only instrumentation, same contract as the QA bridge: nothing in
 * `scene/` or `ui/` consumes it; automation writes, the camera reads.
 */
export function attachPhotoBridge(): void {
  if (!import.meta.env.DEV) return;

  const sceneFromWindow = () =>
    (window as unknown as Record<string, unknown>).__scene as
      | { traverse?: (cb: (obj: unknown) => void) => void }
      | undefined;

  /** World-space bounding box of every visible mesh in the scene graph. */
  const computeSceneBounds = (): SceneBounds | null => {
    const scene = sceneFromWindow();
    if (!scene?.traverse) return null;
    let found = false;
    const b: SceneBounds = {
      minX: Infinity,
      minY: Infinity,
      minZ: Infinity,
      maxX: -Infinity,
      maxY: -Infinity,
      maxZ: -Infinity,
    };
    scene.traverse((obj) => {
      const mesh = obj as {
        isMesh?: boolean;
        visible?: boolean;
        geometry?: { computeBoundingSphere?: () => void; boundingSphere?: { radius: number } };
        matrixWorld?: { elements?: number[] };
      };
      if (!mesh.isMesh || mesh.visible === false) return;
      const elements = mesh.matrixWorld?.elements;
      const sphere = mesh.geometry?.boundingSphere;
      if (!elements || !sphere) return;
      found = true;
      // Cheap conservative AABB: expand by the world-scaled bounding-sphere
      // radius around the mesh origin (avoids walking all vertex positions).
      const sx = Math.hypot(elements[0], elements[1], elements[2]);
      const sy = Math.hypot(elements[4], elements[5], elements[6]);
      const sz = Math.hypot(elements[8], elements[9], elements[10]);
      const r = sphere.radius;
      const cx = elements[12];
      const cy = elements[13];
      const cz = elements[14];
      const rx = r * sx;
      const ry = r * sy;
      const rz = r * sz;
      b.minX = Math.min(b.minX, cx - rx);
      b.minY = Math.min(b.minY, cy - ry);
      b.minZ = Math.min(b.minZ, cz - rz);
      b.maxX = Math.max(b.maxX, cx + rx);
      b.maxY = Math.max(b.maxY, cy + ry);
      b.maxZ = Math.max(b.maxZ, cz + rz);
    });
    return found ? b : null;
  };

  (window as unknown as Record<string, unknown>).__photo = {
    enable: () => usePhotoModeStore.getState().setEnabled(true),
    disable: () => usePhotoModeStore.getState().setEnabled(false),
    get enabled() {
      return usePhotoModeStore.getState().enabled;
    },
    setPose: (position: [number, number, number], target: [number, number, number], fovDeg?: number) =>
      usePhotoModeStore
        .getState()
        .setPose({ position, target, fovDeg: fovDeg ?? null }),
    /** Establishing shot framing the whole scene bounds. Returns the pose. */
    frameScene: (yawDeg = 0, pitchDeg = 10, fovDeg = 55, padding = 1.15) => {
      const b = computeSceneBounds();
      if (!b) return null;
      const pose = framingOrbitPose(b, yawDeg, pitchDeg, fovDeg, padding);
      usePhotoModeStore.getState().setPose({ ...pose, fovDeg });
      return { pose, bounds: b, center: boundsCenter(b), radius: boundsRadius(b) };
    },
    /** Character shot orbiting the live player capsule. Returns the pose. */
    orbitPlayer: (yawDeg = 0, distance = 4, height = 1.6) => {
      const pose = orbitPlayerPose(
        playerRuntime.position.x,
        playerRuntime.position.y,
        playerRuntime.position.z,
        yawDeg,
        distance,
        height,
      );
      usePhotoModeStore.getState().setPose({ ...pose, fovDeg: null });
      return pose;
    },
    /** Live player position (for logging / custom framing). */
    player: () => ({ ...playerRuntime.position }),
  };
}
