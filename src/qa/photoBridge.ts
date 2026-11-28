import { usePhotoModeStore } from '@/core/store/photoModeStore';
import { playerRuntime } from '@/entities/playerRuntime';
import { orbitCenterPose, orbitPlayerPose } from '@/scene/photoFramingMath';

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

interface SphereEntry {
  cx: number;
  cy: number;
  cz: number;
  /** World-scaled bounding-sphere radius. */
  r: number;
  /** Distance from the player at sampling time. */
  d: number;
}

/**
 * Bounding box of the LOCAL playfield: visible meshes whose world-scaled
 * bounding sphere is ≤ 45 m (tunnel envelopes / backdrop skyline spheres are
 * km-scale and would swallow the box) and anchored within 120 m of the
 * player. Pure scene-graph reading; keeps the math in photoFramingMath.
 */
function collectPlayfieldSpheres(player: { x: number; y: number; z: number }): SphereEntry[] {
  const scene = (window as unknown as Record<string, unknown>).__scene as
    | { traverse?: (cb: (obj: unknown) => void) => void }
    | undefined;
  if (!scene?.traverse) return [];
  const items: SphereEntry[] = [];
  scene.traverse((obj) => {
    const mesh = obj as {
      isMesh?: boolean;
      visible?: boolean;
      geometry?: { boundingSphere?: { radius: number } };
      matrixWorld?: { elements?: number[] };
    };
    if (!mesh.isMesh || mesh.visible === false) return;
    const elements = mesh.matrixWorld?.elements;
    const sphere = mesh.geometry?.boundingSphere;
    if (!elements || !sphere) return;
    const sx = Math.hypot(elements[0], elements[1], elements[2]);
    const sy = Math.hypot(elements[4], elements[5], elements[6]);
    const sz = Math.hypot(elements[8], elements[9], elements[10]);
    const r = sphere.radius * Math.max(sx, sy, sz);
    const cx = elements[12];
    const cy = elements[13];
    const cz = elements[14];
    items.push({ cx, cy, cz, r, d: Math.hypot(cx - player.x, cy - player.y, cz - player.z) });
  });
  return items.filter((i) => i.d < 120 && i.r <= 45);
}

export function attachPhotoBridge(): void {
  if (!import.meta.env.DEV) return;

  (window as unknown as Record<string, unknown>).__photo = {
    enable: () => usePhotoModeStore.getState().setEnabled(true),
    disable: () => usePhotoModeStore.getState().setEnabled(false),
    get enabled() {
      return usePhotoModeStore.getState().enabled;
    },
    setPose: (
      position: [number, number, number],
      target: [number, number, number],
      fovDeg?: number,
    ) => usePhotoModeStore.getState().setPose({ position, target, fovDeg: fovDeg ?? null }),
    /**
     * Establishing shot framing the LOCAL playfield (bounds from the filtered
     * sphere collection above). Falls back to a player-anchored 30 m orbit
     * when the graph yields nothing usable. `maxDistanceM` caps the boom so
     * dense-fog interiors stay readable (per-level driver choice). Returns
     * the pose plus metrics.
     */
    frameScene: (yawDeg = 0, pitchDeg = 10, fovDeg = 55, padding = 0.9, maxDistanceM = 160) => {
      const p = playerRuntime.position;
      // Clamp once (same range as the fallback branch) so the sphere-branch
      // distance math can't degenerate on out-of-range driver input.
      const fov = Math.min(120, Math.max(10, fovDeg));
      const spheres = collectPlayfieldSpheres(p);
      let centerX = p.x;
      let centerY = p.y;
      let centerZ = p.z;
      let distance = 30 / Math.sin((fov / 2) * (Math.PI / 180));
      if (spheres.length > 0) {
        const b = {
          minX: Infinity,
          minY: Infinity,
          minZ: Infinity,
          maxX: -Infinity,
          maxY: -Infinity,
          maxZ: -Infinity,
        };
        for (const s of spheres) {
          b.minX = Math.min(b.minX, s.cx - s.r);
          b.maxX = Math.max(b.maxX, s.cx + s.r);
          b.minY = Math.min(b.minY, s.cy - s.r);
          b.maxY = Math.max(b.maxY, s.cy + s.r);
          b.minZ = Math.min(b.minZ, s.cz - s.r);
          b.maxZ = Math.max(b.maxZ, s.cz + s.r);
        }
        centerX = (b.minX + b.maxX) / 2;
        centerY = (b.minY + b.maxY) / 2;
        centerZ = (b.minZ + b.maxZ) / 2;
        const radius = Math.sqrt(
          (b.maxX - b.minX) ** 2 + (b.maxY - b.minY) ** 2 + (b.maxZ - b.minZ) ** 2,
        ) / 2;
        distance = Math.min(
          maxDistanceM,
          Math.max(8, (radius / Math.sin((fov / 2) * (Math.PI / 180))) * padding),
        );
      }
      const pose = orbitCenterPose(centerX, centerY, centerZ, yawDeg, pitchDeg, distance);
      usePhotoModeStore.getState().setPose({ ...pose, fovDeg });
      return {
        pose,
        center: [centerX, centerY, centerZ],
        distance: Math.round(distance),
        meshes: spheres.length,
      };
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
