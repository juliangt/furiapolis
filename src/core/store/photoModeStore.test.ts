import { beforeEach, describe, expect, it } from 'vitest';
import { IDLE_PHOTO_POSE, usePhotoModeStore } from './photoModeStore';

describe('photoModeStore', () => {
  beforeEach(() => {
    usePhotoModeStore.setState({ enabled: false, pose: IDLE_PHOTO_POSE });
  });

  it('starts disabled with the idle pose', () => {
    const state = usePhotoModeStore.getState();
    expect(state.enabled).toBe(false);
    expect(state.pose).toEqual(IDLE_PHOTO_POSE);
    expect(state.pose.fovDeg).toBeNull();
  });

  it('setEnabled toggles the flag only', () => {
    usePhotoModeStore.getState().setEnabled(true);
    expect(usePhotoModeStore.getState().enabled).toBe(true);
    expect(usePhotoModeStore.getState().pose).toEqual(IDLE_PHOTO_POSE);
    usePhotoModeStore.getState().setEnabled(false);
    expect(usePhotoModeStore.getState().enabled).toBe(false);
  });

  it('setPose replaces the whole pose (position, target, fov)', () => {
    const pose = { position: [1, 2, 3] as [number, number, number], target: [0, 0, 0] as [number, number, number], fovDeg: 45 };
    usePhotoModeStore.getState().setPose(pose);
    expect(usePhotoModeStore.getState().pose).toEqual(pose);
  });

  it('setPose accepts a null fov (keep the mode FOV)', () => {
    usePhotoModeStore.getState().setPose({
      position: [0, 0, 0],
      target: [1, 1, 1],
      fovDeg: null,
    });
    expect(usePhotoModeStore.getState().pose.fovDeg).toBeNull();
  });
});
