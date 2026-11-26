import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '@/core/events';
import { useVisionStore } from './visionStore';

/**
 * Vision-mode store (SPEC 04 / issue #5): data-only slice where every real
 * change emits `vision:toggled` on the bus so decoupled consumers (audio,
 * HUD, outline passes) react without importing each other.
 */

describe('visionStore', () => {
  beforeEach(() => {
    useVisionStore.setState({ visionActive: false });
  });

  it('starts inactive', () => {
    expect(useVisionStore.getState().visionActive).toBe(false);
  });

  it('toggleVision flips the state and emits on the bus', () => {
    const listener = vi.fn();
    gameEvents.on('vision:toggled', listener);

    useVisionStore.getState().toggleVision();

    expect(useVisionStore.getState().visionActive).toBe(true);
    expect(listener).toHaveBeenCalledWith({ previous: false, next: true });
  });

  it('toggleVision flips back off with correct payload', () => {
    const listener = vi.fn();
    gameEvents.on('vision:toggled', listener);

    useVisionStore.getState().toggleVision();
    useVisionStore.getState().toggleVision();

    expect(useVisionStore.getState().visionActive).toBe(false);
    expect(listener).toHaveBeenLastCalledWith({ previous: true, next: false });
  });

  it('setVisionActive(true) from inactive sets and emits', () => {
    const listener = vi.fn();
    gameEvents.on('vision:toggled', listener);

    useVisionStore.getState().setVisionActive(true);

    expect(useVisionStore.getState().visionActive).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ previous: false, next: true });
  });

  it('setVisionActive with the current value is a no-op (no event)', () => {
    const listener = vi.fn();
    gameEvents.on('vision:toggled', listener);

    useVisionStore.getState().setVisionActive(false);

    expect(useVisionStore.getState().visionActive).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });
});
