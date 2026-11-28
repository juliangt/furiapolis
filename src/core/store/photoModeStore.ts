import { create } from 'zustand';

/**
 * Dev-only photo mode (issue #222): free-camera pose override for capturing
 * real in-game screenshots (cover-art candidates). Enabled only from the
 * scripted-QA / dev bridge (`window.__photo`, `src/qa/photoBridge.ts`) —
 * nothing in the player flow writes to this store, and production keeps it
 * permanently disabled (the bridge itself is dev-gated).
 *
 * Frame discipline: the pose is plain data set from automation between
 * captures; the scene-side `PhotoModeCamera` reads it per frame and snaps
 * the three.js camera (no damping → deterministic shots). `fovDeg = null`
 * keeps the active mode's FOV.
 */
export interface PhotoPose {
  position: [number, number, number];
  target: [number, number, number];
  /** `null` = keep the camera FOV from the underlying mode. */
  fovDeg: number | null;
}

export interface PhotoModeState {
  enabled: boolean;
  pose: PhotoPose;
  setEnabled: (enabled: boolean) => void;
  setPose: (pose: PhotoPose) => void;
}

export const IDLE_PHOTO_POSE: PhotoPose = {
  position: [0, 4, 10],
  target: [0, 1, 0],
  fovDeg: null,
};

export const usePhotoModeStore = create<PhotoModeState>()((set) => ({
  enabled: false,
  pose: IDLE_PHOTO_POSE,
  setEnabled: (enabled) => set({ enabled }),
  setPose: (pose) => set({ pose }),
}));
