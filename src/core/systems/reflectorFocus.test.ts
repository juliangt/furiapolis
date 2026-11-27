import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LightFocusParams } from '@/core/config';
import {
  collectIlluminationFoci,
  getReflectorFocusRegistrations,
  reflectorAimDirection,
  reflectorCoversPoint,
  reflectorFocusCount,
  registerReflectorFocus,
  reflectorCastsShadow,
  reflectorShadowBudget,
  reflectorShadowMapSize,
  resetReflectorFoci,
  stepReflectorRotor,
  subscribeReflectorFoci,
} from './reflectorFocus';

function makeFocus(overrides: Partial<LightFocusParams> = {}): LightFocusParams {
  return {
    origin: [0, 6, 0],
    direction: [0, -1, 0],
    angle: Math.PI / 3,
    distance: 15,
    active: true,
    ...overrides,
  };
}

afterEach(() => resetReflectorFoci());

describe('reflector focus registry', () => {
  it('registers, snapshots and unregisters (identity-stable snapshot)', () => {
    const focus = makeFocus();
    const unregister = registerReflectorFocus({ id: 'reflector.a', focus });
    expect(reflectorFocusCount()).toBe(1);
    expect(getReflectorFocusRegistrations()).toEqual([{ id: 'reflector.a', focus }]);

    const again = getReflectorFocusRegistrations();
    expect(getReflectorFocusRegistrations()).toBe(again); // identity-stable

    unregister();
    expect(reflectorFocusCount()).toBe(0);
    expect(getReflectorFocusRegistrations()).toEqual([]);
  });

  it('a stale cleanup does not remove a re-registered entry with the same id', () => {
    const unregisterA = registerReflectorFocus({ id: 'reflector.a', focus: makeFocus() });
    const unregisterB = registerReflectorFocus({ id: 'reflector.a', focus: makeFocus() });
    unregisterA(); // stale
    expect(reflectorFocusCount()).toBe(1);
    unregisterB();
    expect(reflectorFocusCount()).toBe(0);
  });

  it('notifies subscribers on registration lifetime changes only', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeReflectorFoci(listener);
    const unregister = registerReflectorFocus({ id: 'reflector.a', focus: makeFocus() });
    unregister();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    listener.mockClear();
    registerReflectorFocus({ id: 'reflector.b', focus: makeFocus() });
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('collectIlluminationFoci', () => {
  it('merges static foci and registered reflector foci into the reused array', () => {
    const staticFocus = makeFocus({ origin: [10, 5, 0] });
    const reflectorFocus = makeFocus({ origin: [0, 6, 0] });
    registerReflectorFocus({ id: 'reflector.a', focus: reflectorFocus });

    const out: LightFocusParams[] = [];
    expect(collectIlluminationFoci([staticFocus], out)).toEqual([staticFocus, reflectorFocus]);

    // Reuse: no allocation growth, stale entries dropped.
    const same = out;
    resetReflectorFoci();
    expect(collectIlluminationFoci([], same)).toBe(same);
    expect(same).toEqual([]);
  });
});

describe('stepReflectorRotor', () => {
  it('advances the yaw only while governed', () => {
    expect(stepReflectorRotor(0, 0.5, 1, false)).toBe(0);
    expect(stepReflectorRotor(0, 0.5, 1, true)).toBeCloseTo(0.5);
    expect(stepReflectorRotor(0, 0, 1, true)).toBe(0);
  });

  it('wraps into [-π, π)', () => {
    expect(stepReflectorRotor(Math.PI - 0.01, 0.02, 1, true)).toBeCloseTo(-Math.PI + 0.01);
    expect(stepReflectorRotor(0, 1, Math.PI * 2, true)).toBeCloseTo(0);
  });
});

describe('reflectorAimDirection', () => {
  it('yaw 0 opens toward +Z with the pitch drop', () => {
    const pitch = Math.PI / 6;
    const dir = reflectorAimDirection(0, pitch);
    expect(dir[0]).toBeCloseTo(0);
    expect(dir[1]).toBeCloseTo(-Math.sin(pitch));
    expect(dir[2]).toBeCloseTo(Math.cos(pitch));
  });

  it('is unit length for any yaw/pitch', () => {
    for (const yaw of [-2, -0.5, 0, 0.9, 3]) {
      for (const pitch of [0, 0.2, 1.2]) {
        const [x, y, z] = reflectorAimDirection(yaw, pitch);
        expect(Math.hypot(x, y, z)).toBeCloseTo(1);
      }
    }
  });

  it('yaw π/2 opens toward +X (east)', () => {
    const dir = reflectorAimDirection(Math.PI / 2, 0);
    expect(dir[0]).toBeCloseTo(1);
    expect(dir[2]).toBeCloseTo(0);
  });
});

describe('reflectorCoversPoint', () => {
  it('tracks the LIVE aim written into the registered focus', () => {
    const focus = makeFocus({ origin: [0, 6, 0], angle: Math.PI / 4, distance: 20 });
    registerReflectorFocus({ id: 'reflector.a', focus });

    // Aimed straight down: the point 5 m below on the floor is lit.
    expect(reflectorCoversPoint('reflector.a', { x: 0, y: 1, z: 0 })).toBe(true);
    // Sideways point outside the cone is not.
    expect(reflectorCoversPoint('reflector.a', { x: 15, y: 1, z: 0 })).toBe(false);

    // The rotor turns (entity mutates the same object): coverage follows.
    focus.direction = reflectorAimDirection(Math.PI / 2, Math.PI / 4);
    expect(reflectorCoversPoint('reflector.a', { x: 5, y: 1, z: 0 })).toBe(true);
    expect(reflectorCoversPoint('reflector.a', { x: 0, y: 1, z: 0 })).toBe(false);
  });

  it('inactive foci protect nobody; beyond distance never covers', () => {
    const focus = makeFocus({ distance: 5 });
    registerReflectorFocus({ id: 'reflector.a', focus });
    expect(reflectorCoversPoint('reflector.a', { x: 0, y: 1, z: 0 })).toBe(true);
    expect(reflectorCoversPoint('reflector.a', { x: 0, y: -20, z: 0 })).toBe(false);
    focus.active = false;
    expect(reflectorCoversPoint('reflector.a', { x: 0, y: 1, z: 0 })).toBe(false);
    expect(reflectorCoversPoint('missing', { x: 0, y: 1, z: 0 })).toBe(false);
  });
});

describe('reflectorCastsShadow (shadow-budget proximity rule, SPEC 09 §N5)', () => {
  const ORIGIN = [25, 7, 9] as const;
  const RADIUS = 40;

  it('casts inside the radius, stops outside, boundary inclusive', () => {
    expect(reflectorCastsShadow(ORIGIN, { x: 25, y: 1, z: 9 }, RADIUS)).toBe(true);
    expect(reflectorCastsShadow(ORIGIN, { x: 65, y: 1, z: 9 }, RADIUS)).toBe(false); // 40+ m east
    // Exactly ON the sphere counts as near (the write is `<=`).
    expect(reflectorCastsShadow(ORIGIN, { x: 25, y: 7, z: 9 - RADIUS }, RADIUS)).toBe(true);
  });

  it('the shadow-light count does NOT scale with the reflector count', () => {
    // E13 part 7 budget proof: however many reflectors the level mounts, with
    // the camera parked at ONE of them only that one pays a shadow map —
    // adding distant reflectors adds lights, never shadow lights.
    const camera = { x: 25, y: 1, z: -6 };
    for (const total of [4, 3, 40]) {
      const origins = Array.from({ length: total }, (_, i) => [
        25 + i * 50, // 50 m spacing: only reflector 0 is within 40 m
        7,
        9,
      ] as const);
      const casting = origins.filter((o) => reflectorCastsShadow(o, camera, RADIUS)).length;
      expect(casting).toBe(1);
    }
  });
});

describe('reflectorShadowBudget (quality gate + proximity, issue #194)', () => {
  const ORIGIN = [25, 7, 9] as const;
  const RADIUS = 40;
  const NEAR = { x: 25, y: 1, z: 9 };
  const FAR = { x: 65, y: 1, z: 9 };

  it('low quality never casts shadows, even inside the radius', () => {
    expect(reflectorShadowBudget(ORIGIN, NEAR, RADIUS, false)).toBe(false);
  });

  it('shadows-enabled presets cast only inside the radius', () => {
    expect(reflectorShadowBudget(ORIGIN, NEAR, RADIUS, true)).toBe(true);
    expect(reflectorShadowBudget(ORIGIN, FAR, RADIUS, true)).toBe(false);
  });

  it('disabling shadows wins over proximity (no shadow map on low)', () => {
    // The bug the issue reports: ShadowCaster set `castShadow = near`,
    // ignoring the quality toggle. Near camera + shadows off = no map.
    expect(reflectorShadowBudget(ORIGIN, { x: 25, y: 7, z: 9 }, 0.001, false)).toBe(false);
  });

  it('stays consistent with reflectorCastsShadow when shadows are on', () => {
    for (const camera of [NEAR, FAR, { x: 0, y: 0, z: 0 }]) {
      expect(reflectorShadowBudget(ORIGIN, camera, RADIUS, true)).toBe(
        reflectorCastsShadow(ORIGIN, camera, RADIUS),
      );
    }
  });
});

describe('reflectorShadowMapSize (resolution cap, issue #194)', () => {
  it('caps the preset map at 1024 px', () => {
    expect(reflectorShadowMapSize(2048)).toBe(1024); // high preset
    expect(reflectorShadowMapSize(1024)).toBe(1024); // medium preset
    expect(reflectorShadowMapSize(512)).toBe(512); // low preset, untouched
  });

  it('honors a custom cap and clamps degenerate inputs', () => {
    expect(reflectorShadowMapSize(2048, 512)).toBe(512);
    expect(reflectorShadowMapSize(0)).toBe(0);
    expect(reflectorShadowMapSize(-100)).toBe(0); // clamp, never negative
  });
});
