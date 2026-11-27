import { beforeEach, describe, expect, it } from 'vitest';
import {
  addDetectionSuppression,
  detectionSuppressed,
  removeDetectionSuppression,
  resetDetectionSuppressions,
} from './detectionSuppression';

describe('detectionSuppression (generic runtime, issue #129)', () => {
  beforeEach(() => resetDetectionSuppressions());

  it('reports suppressed only while at least one source is registered', () => {
    expect(detectionSuppressed()).toBe(false);
    addDetectionSuppression('boss.reflectors');
    expect(detectionSuppressed()).toBe(true);
    removeDetectionSuppression('boss.reflectors');
    expect(detectionSuppressed()).toBe(false);
  });

  it('registration is idempotent per id (Set semantics)', () => {
    addDetectionSuppression('boss.reflectors');
    addDetectionSuppression('boss.reflectors');
    removeDetectionSuppression('boss.reflectors');
    expect(detectionSuppressed()).toBe(false);
  });

  it('keeps suppression while ANY source remains', () => {
    addDetectionSuppression('a');
    addDetectionSuppression('b');
    removeDetectionSuppression('a');
    expect(detectionSuppressed()).toBe(true);
    removeDetectionSuppression('b');
    expect(detectionSuppressed()).toBe(false);
  });

  it('removing an absent id is a no-op', () => {
    removeDetectionSuppression('ghost');
    expect(detectionSuppressed()).toBe(false);
  });

  it('reset clears every source', () => {
    addDetectionSuppression('a');
    addDetectionSuppression('b');
    resetDetectionSuppressions();
    expect(detectionSuppressed()).toBe(false);
  });
});
