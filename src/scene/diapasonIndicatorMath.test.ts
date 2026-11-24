import { describe, expect, it } from 'vitest';
import {
  ACTIVE_FLAG_ROTATION_Z,
  INDICATOR_ACTIVE_ROTATION_Z,
  INDICATOR_REST_ROTATION_Z,
  indicatorTargetRotations,
} from './diapasonIndicatorMath';

describe('indicatorTargetRotations', () => {
  it('keeps the active window flush and shutters the rest', () => {
    expect(indicatorTargetRotations(0)).toEqual([
      INDICATOR_ACTIVE_ROTATION_Z,
      INDICATOR_REST_ROTATION_Z,
      INDICATOR_REST_ROTATION_Z,
    ]);
    expect(indicatorTargetRotations(1)).toEqual([
      INDICATOR_REST_ROTATION_Z,
      INDICATOR_ACTIVE_ROTATION_Z,
      INDICATOR_REST_ROTATION_Z,
    ]);
    expect(indicatorTargetRotations(2)).toEqual([
      INDICATOR_REST_ROTATION_Z,
      INDICATOR_REST_ROTATION_Z,
      INDICATOR_ACTIVE_ROTATION_Z,
    ]);
  });

  it('uses the 45 deg flag yaw mandated by the CHR-02 prompt', () => {
    expect(ACTIVE_FLAG_ROTATION_Z).toBeCloseTo(Math.PI / 4, 10);
    expect(INDICATOR_REST_ROTATION_Z).toBeGreaterThan(INDICATOR_ACTIVE_ROTATION_Z);
  });
});
