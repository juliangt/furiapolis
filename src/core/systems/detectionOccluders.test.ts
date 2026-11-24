import { describe, expect, it } from 'vitest';
import {
  detectionOccluderCount,
  isDetectionOccluder,
  registerDetectionOccluder,
  resetDetectionOccluders,
} from './detectionOccluders';

describe('detectionOccluders registry (E09 part 3 semantics)', () => {
  it('starts empty — only static geometry occludes by default', () => {
    resetDetectionOccluders();
    expect(detectionOccluderCount()).toBe(0);
    expect(isDetectionOccluder(123)).toBe(false);
  });

  it('registered handles count as occluders until unregistered', () => {
    resetDetectionOccluders();
    const unregister = registerDetectionOccluder(7);
    expect(isDetectionOccluder(7)).toBe(true);
    unregister();
    expect(isDetectionOccluder(7)).toBe(false);
  });

  it('unregistering twice is safe', () => {
    resetDetectionOccluders();
    const unregister = registerDetectionOccluder(9);
    unregister();
    expect(() => unregister()).not.toThrow();
    expect(isDetectionOccluder(9)).toBe(false);
  });
});
