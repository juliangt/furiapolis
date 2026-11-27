import { describe, expect, it } from 'vitest';
import { WATCHER_TELEGRAPH_CONFIG } from '../config';
import {
  lerp,
  suspicionRatio,
  watcherTelegraphVisual,
} from './watcherTelegraph';

describe('suspicionRatio', () => {
  it('is 0 with no accumulated confirmation', () => {
    expect(suspicionRatio(0, 0.3)).toBe(0);
  });

  it('is linear while building up', () => {
    expect(suspicionRatio(0.15, 0.3)).toBeCloseTo(0.5, 10);
    expect(suspicionRatio(0.075, 0.3)).toBeCloseTo(0.25, 10);
  });

  it('reaches 1 exactly at the confirm threshold', () => {
    expect(suspicionRatio(0.3, 0.3)).toBe(1);
  });

  it('clamps over-accumulation to 1', () => {
    expect(suspicionRatio(2, 0.3)).toBe(1);
  });

  it('clamps negative accumulation to 0', () => {
    expect(suspicionRatio(-0.1, 0.3)).toBe(0);
  });

  it('never divides by zero: positive buildup with degenerate window is 1', () => {
    expect(suspicionRatio(0.01, 0)).toBe(1);
    expect(suspicionRatio(0, 0)).toBe(0);
    expect(suspicionRatio(0.01, -1)).toBe(1);
  });
});

describe('watcherTelegraphVisual', () => {
  it('cruises at idle values in patrol with no suspicion', () => {
    const v = watcherTelegraphVisual('patrol', 0);
    expect(v.acquired).toBe(false);
    expect(v.coneOpacity).toBe(WATCHER_TELEGRAPH_CONFIG.coneOpacityIdle);
    expect(v.lampIntensity).toBe(WATCHER_TELEGRAPH_CONFIG.lampIntensityIdle);
  });

  it('ramps opacity and lamp intensity with suspicion buildup', () => {
    const half = watcherTelegraphVisual('patrol', 0.5);
    expect(half.coneOpacity).toBeCloseTo(
      lerp(
        WATCHER_TELEGRAPH_CONFIG.coneOpacityIdle,
        WATCHER_TELEGRAPH_CONFIG.coneOpacitySuspicious,
        0.5,
      ),
      10,
    );
    expect(half.lampIntensity).toBeCloseTo(
      lerp(
        WATCHER_TELEGRAPH_CONFIG.lampIntensityIdle,
        WATCHER_TELEGRAPH_CONFIG.lampIntensityMax,
        0.5,
      ),
      10,
    );
    expect(half.coneOpacity).toBeGreaterThan(WATCHER_TELEGRAPH_CONFIG.coneOpacityIdle);
    expect(half.suspicion).toBe(0.5);
  });

  it('peaks the pre-confirm ramp at full suspicion', () => {
    const v = watcherTelegraphVisual('patrol', 1);
    expect(v.coneOpacity).toBe(WATCHER_TELEGRAPH_CONFIG.coneOpacitySuspicious);
    expect(v.acquired).toBe(false);
  });

  it('pins the FULL alert look in acquired phases (alert/chase)', () => {
    for (const state of ['alert', 'chase'] as const) {
      const v = watcherTelegraphVisual(state, 0);
      expect(v.acquired).toBe(true);
      expect(v.coneOpacity).toBe(WATCHER_TELEGRAPH_CONFIG.coneOpacityMax);
      expect(v.lampIntensity).toBe(WATCHER_TELEGRAPH_CONFIG.lampIntensityMax);
      expect(v.suspicion).toBe(1);
    }
  });

  it('keeps idle values in search / stunned (no suspicion there)', () => {
    for (const state of ['search', 'stunned'] as const) {
      const v = watcherTelegraphVisual(state, 0);
      expect(v.acquired).toBe(false);
      expect(v.coneOpacity).toBe(WATCHER_TELEGRAPH_CONFIG.coneOpacityIdle);
      expect(v.lampIntensity).toBe(WATCHER_TELEGRAPH_CONFIG.lampIntensityIdle);
    }
  });

  it('is monotonic in suspicion (opacity never decreases mid-buildup)', () => {
    let previous = -Infinity;
    for (let s = 0; s <= 1.0001; s += 0.1) {
      const opacity = watcherTelegraphVisual('patrol', s).coneOpacity;
      expect(opacity).toBeGreaterThanOrEqual(previous);
      previous = opacity;
    }
  });

  it('clamps out-of-range suspicion inputs', () => {
    expect(watcherTelegraphVisual('patrol', -2).suspicion).toBe(0);
    expect(watcherTelegraphVisual('patrol', 5).suspicion).toBe(1);
  });
});
