import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';
import { usePhotoModeStore } from '@/core/store/photoModeStore';

/**
 * Dev-only photo-mode camera (issue #222): snaps the camera to the pose in
 * `photoModeStore` every frame — no damping, no gameplay follow — so an
 * automation session (or the console, via `window.__photo`) gets a
 * deterministic tripod for screenshots. Mounted by `CameraRig` INSTEAD of
 * the gameplay rigs while the mode is enabled; never in production.
 */
export function PhotoModeCamera() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const target = useMemo(() => new Vector3(), []);
  // Last FOV this component wrote (`null` = the pose keeps the mode FOV).
  // Cached so updateProjectionMatrix only runs on actual changes; cleared
  // when the pose goes back to `fovDeg: null` so a later re-set reapplies.
  const lastFovRef = useRef<number | null>(null);

  // Snap once on mount so the first rendered frame is already framed.
  // Imperative three.js mutation: the R3F interop pattern used across the
  // scene layer (CameraRig et al.) — the immutability compiler rules don't
  // apply to engine objects. `target` is a stable useMemo object, so the
  // exhaustive-deps omission is safe and intentional (mount-only snap).
  /* eslint-disable react-hooks/immutability */
  useEffect(() => {
    const pose = usePhotoModeStore.getState().pose;
    camera.position.set(...pose.position);
    target.set(...pose.target);
    camera.lookAt(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  useFrame(() => {
    const pose = usePhotoModeStore.getState().pose;
    camera.position.set(...pose.position);
    target.set(...pose.target);
    camera.lookAt(target);
    if (pose.fovDeg == null) {
      // Parent rig owns the FOV again; forget the cached write so a future
      // re-set of the same value is not skipped (review fix, issue #222).
      lastFovRef.current = null;
    } else if (pose.fovDeg !== lastFovRef.current) {
      camera.fov = pose.fovDeg;
      camera.updateProjectionMatrix();
      lastFovRef.current = pose.fovDeg;
    }
  });
  /* eslint-enable react-hooks/immutability */

  return null;
}
