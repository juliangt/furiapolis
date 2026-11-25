import { describe, expect, it } from 'vitest';
import {
  ANIMATION_CONFIG,
  type PlayerControllerState,
} from '../config';
import {
  resolveAnimation,
  strideSyncSpeed,
  type AnimationInput,
} from './animation';

/** Idle grounded baseline: no events, no actions, stopped. */
function baseInput(overrides: Partial<AnimationInput> = {}): AnimationInput {
  return {
    controllerState: 'grounded',
    deadCause: 'fall',
    rising: false,
    horizontalSpeedMps: 0,
    pulseActive: false,
    injectActive: false,
    events: { landed: false, hurt: false, pulse: false, inject: false },
    ...overrides,
  };
}

describe('resolveAnimation — exhaustive state mapping', () => {
  // "Every controller state maps to exactly one clip": each SPEC 06 §1.2
  // state resolves to a defined clip with a defined playback mode.
  it('grounded + stopped → idle (priority 12, loop)', () => {
    const d = resolveAnimation(baseInput());
    expect(d.clip).toBe('idle');
    expect(d.mode).toBe('loop');
    expect(d.priority).toBe(12);
    expect(d.speed).toBe(1);
  });

  it('grounded + moving → walk (priority 11, loop, stride-synced)', () => {
    const d = resolveAnimation(baseInput({ horizontalSpeedMps: 3.2 }));
    expect(d.clip).toBe('walk');
    expect(d.mode).toBe('loop');
    expect(d.priority).toBe(11);
    // Stride sync against the MEASURED native cadence (issue #58 part 3):
    // walk cruise runs 1.87x, unclamped.
    expect(d.speed).toBeCloseTo(3.2 / ANIMATION_CONFIG.walkStrideReferenceMps, 10);
    expect(d.speed).toBeLessThanOrEqual(ANIMATION_CONFIG.playbackSpeedClamp.max);
  });

  it('grounded + at/above run speed → run (priority 10, loop, stride-synced)', () => {
    const d = resolveAnimation(baseInput({ horizontalSpeedMps: 6.0 }));
    expect(d.clip).toBe('run');
    expect(d.mode).toBe('loop');
    expect(d.priority).toBe(10);
    // Run cruise runs 2.11x against native cadence, still within the clamp.
    expect(d.speed).toBeCloseTo(6.0 / ANIMATION_CONFIG.runStrideReferenceMps, 10);
    expect(d.speed).toBeLessThanOrEqual(ANIMATION_CONFIG.playbackSpeedClamp.max);
  });

  it('grounded + landing edge → land (priority 7, once)', () => {
    const d = resolveAnimation(
      baseInput({ horizontalSpeedMps: 4, events: { landed: true, hurt: false, pulse: false, inject: false } }),
    );
    expect(d.clip).toBe('land');
    expect(d.mode).toBe('once');
    expect(d.priority).toBe(7);
  });

  it('airborne rising → jump (priority 8, once, apex-matched speed)', () => {
    const d = resolveAnimation(baseInput({ controllerState: 'airborne', rising: true }));
    expect(d.clip).toBe('jump');
    expect(d.mode).toBe('once');
    expect(d.priority).toBe(8);
    // Issue #58 review round 2: the takeoff-trimmed mocap jump is time-scaled
    // so its apex (0.50 s in-clip) lands on the controller's ~0.35 s rise
    // window at a near-natural ~1.44x rate.
    expect(d.speed).toBeCloseTo(ANIMATION_CONFIG.jumpPlaybackSpeed, 10);
    expect(d.speed).toBeGreaterThan(1);
    expect(d.speed).toBeLessThan(2);
  });

  it('airborne falling → fall (priority 9, loop)', () => {
    const d = resolveAnimation(baseInput({ controllerState: 'airborne', rising: false }));
    expect(d.clip).toBe('fall');
    expect(d.mode).toBe('loop');
    expect(d.priority).toBe(9);
  });

  it('channeling + stationary → absorb (priority 6, loop)', () => {
    const d = resolveAnimation(baseInput({ controllerState: 'channeling' }));
    expect(d.clip).toBe('absorb');
    expect(d.mode).toBe('loop');
    expect(d.priority).toBe(6);
    expect(d.speed).toBe(1);
  });

  // E07d part 5: `absorb` is a planted-legs pose, so a mobile channel
  // (SPEC 06 §1.2: 40% speed) plays stride-synced locomotion instead.
  it('channeling + moving → walk (priority 6, stride-synced)', () => {
    const d = resolveAnimation(
      baseInput({ controllerState: 'channeling', horizontalSpeedMps: 2.5 }),
    );
    expect(d.clip).toBe('walk');
    expect(d.priority).toBe(6);
    expect(d.speed).toBeCloseTo(2.5 / ANIMATION_CONFIG.walkStrideReferenceMps, 10);
  });

  it('channeling + at/above run speed → run (priority 6, stride-synced)', () => {
    const d = resolveAnimation(
      baseInput({ controllerState: 'channeling', horizontalSpeedMps: ANIMATION_CONFIG.runReferenceSpeedMps }),
    );
    expect(d.clip).toBe('run');
    expect(d.priority).toBe(6);
    expect(d.speed).toBeCloseTo(6.0 / ANIMATION_CONFIG.runStrideReferenceMps, 10);
  });

  it('interacting → calibrate (priority 3, once)', () => {
    const d = resolveAnimation(baseInput({ controllerState: 'interacting' }));
    expect(d.clip).toBe('calibrate');
    expect(d.mode).toBe('once');
    expect(d.priority).toBe(3);
  });

  it('dead by fall → fall (priority 2, loop)', () => {
    const d = resolveAnimation(baseInput({ controllerState: 'dead', deadCause: 'fall' }));
    expect(d.clip).toBe('fall');
    expect(d.mode).toBe('loop');
    expect(d.priority).toBe(2);
  });

  it('dead by desync → death (priority 1, once)', () => {
    const d = resolveAnimation(baseInput({ controllerState: 'dead', deadCause: 'desync' }));
    expect(d.clip).toBe('death');
    expect(d.mode).toBe('once');
    expect(d.priority).toBe(1);
  });
});

describe('resolveAnimation — priority order (higher beats lower)', () => {
  it('death (desync) wins over everything, even active actions', () => {
    const d = resolveAnimation(
      baseInput({
        controllerState: 'dead',
        deadCause: 'desync',
        pulseActive: true,
        injectActive: true,
        horizontalSpeedMps: 6,
        events: { landed: true, hurt: true, pulse: true, inject: true },
      }),
    );
    expect(d.clip).toBe('death');
  });

  it('dead by fall keeps looping fall even while actions fire', () => {
    const d = resolveAnimation(
      baseInput({
        controllerState: 'dead',
        deadCause: 'fall',
        pulseActive: true,
        rising: true,
      }),
    );
    expect(d.clip).toBe('fall');
    expect(d.mode).toBe('loop');
  });

  it('calibrate (interacting) beats pulse/inject/absorb/locomotion', () => {
    const d = resolveAnimation(
      baseInput({
        controllerState: 'interacting',
        pulseActive: true,
        injectActive: true,
        horizontalSpeedMps: 6,
        events: { landed: true, hurt: false, pulse: true, inject: true },
      }),
    );
    expect(d.clip).toBe('calibrate');
    expect(d.priority).toBe(3);
  });

  it('pulse beats inject, absorb and locomotion', () => {
    const d = resolveAnimation(
      baseInput({
        pulseActive: true,
        injectActive: true,
        horizontalSpeedMps: 6,
        events: { landed: true, hurt: false, pulse: true, inject: false },
      }),
    );
    expect(d.clip).toBe('pulse');
    expect(d.priority).toBe(4);
  });

  it('inject beats absorb and locomotion', () => {
    const d = resolveAnimation(
      baseInput({ injectActive: true, horizontalSpeedMps: 6 }),
    );
    expect(d.clip).toBe('inject');
    expect(d.priority).toBe(5);
  });

  it('channeling absorb beats landing edge and locomotion', () => {
    const d = resolveAnimation(
      baseInput({
        controllerState: 'channeling',
        events: { landed: true, hurt: false, pulse: false, inject: false },
      }),
    );
    expect(d.clip).toBe('absorb');
    expect(d.priority).toBe(6);
  });

  it('land edge beats jump/fall/walk/run/idle for its frame', () => {
    for (const rising of [true, false]) {
      const airborne = resolveAnimation(
        baseInput({
          controllerState: 'grounded',
          rising,
          horizontalSpeedMps: 6,
          events: { landed: true, hurt: false, pulse: false, inject: false },
        }),
      );
      expect(airborne.clip).toBe('land');
    }
  });

  it('run threshold: walk below run speed, run at it or above', () => {
    const justBelow = resolveAnimation(baseInput({ horizontalSpeedMps: ANIMATION_CONFIG.runReferenceSpeedMps - 0.01 }));
    expect(justBelow.clip).toBe('walk');
    const atThreshold = resolveAnimation(baseInput({ horizontalSpeedMps: ANIMATION_CONFIG.runReferenceSpeedMps }));
    expect(atThreshold.clip).toBe('run');
  });
});

describe('resolveAnimation — hurt overlay (RF-066)', () => {
  it('hurt NEVER replaces the clip: locomotion and its priority stay intact', () => {
    const cases: AnimationInput[] = [
      baseInput({ events: { landed: false, hurt: true, pulse: false, inject: false } }),
      baseInput({ horizontalSpeedMps: 3.2, events: { landed: false, hurt: true, pulse: false, inject: false } }),
      baseInput({ horizontalSpeedMps: 6, events: { landed: false, hurt: true, pulse: false, inject: false } }),
      baseInput({ controllerState: 'airborne', rising: true, events: { landed: false, hurt: true, pulse: false, inject: false } }),
    ];
    expect(cases.map((c) => resolveAnimation(c).clip)).toEqual(['idle', 'walk', 'run', 'jump']);
    for (const c of cases) {
      const d = resolveAnimation(c);
      expect(d.overlay).toEqual({ clip: 'hurt', durationS: ANIMATION_CONFIG.hurtOverlayS });
    }
  });

  it('hurt overlay still appears on one-shot frames (layered, not exclusive)', () => {
    const d = resolveAnimation(baseInput({ pulseActive: true, events: { landed: false, hurt: true, pulse: true, inject: false } }));
    expect(d.clip).toBe('pulse');
    expect(d.overlay?.clip).toBe('hurt');
  });

  it('no overlay without a hurt edge', () => {
    expect(resolveAnimation(baseInput()).overlay).toBeNull();
  });
});

describe('resolveAnimation — one-shot events and crossfade', () => {
  it('pulse/inject edges alone do NOT trigger their clip (caller owns the timer)', () => {
    const d = resolveAnimation(
      baseInput({ events: { landed: false, hurt: false, pulse: true, inject: true } }),
    );
    expect(d.clip).toBe('idle');
  });

  it('every decision crossfades within the spec range 0.15–0.25 s', () => {
    const inputs = [
      baseInput(),
      baseInput({ horizontalSpeedMps: 3.2 }),
      baseInput({ controllerState: 'channeling' as PlayerControllerState }),
      baseInput({ controllerState: 'dead' as PlayerControllerState, deadCause: 'desync' as const }),
    ];
    for (const input of inputs) {
      const d = resolveAnimation(input);
      expect(d.crossfadeS).toBeGreaterThanOrEqual(ANIMATION_CONFIG.crossfadeRange.min);
      expect(d.crossfadeS).toBeLessThanOrEqual(ANIMATION_CONFIG.crossfadeRange.max);
    }
  });
});

describe('resolveAnimation — unknown state handling', () => {
  it('throws a clear error on an unknown controller state (caller bug)', () => {
    const broken = { ...baseInput(), controllerState: 'teleported' } as unknown as AnimationInput;
    expect(() => resolveAnimation(broken)).toThrowError(/unknown controller state/i);
  });
});

describe('strideSyncSpeed', () => {
  it('is 1 at the clip NATIVE stride speed (issue #58 part 3)', () => {
    expect(strideSyncSpeed(ANIMATION_CONFIG.walkStrideReferenceMps, ANIMATION_CONFIG.walkStrideReferenceMps)).toBe(1);
    expect(strideSyncSpeed(ANIMATION_CONFIG.runStrideReferenceMps, ANIMATION_CONFIG.runStrideReferenceMps)).toBe(1);
  });

  it('scales proportionally below the clamp', () => {
    expect(strideSyncSpeed(0.7 * ANIMATION_CONFIG.walkStrideReferenceMps, ANIMATION_CONFIG.walkStrideReferenceMps)).toBeCloseTo(0.7, 10);
  });

  it('keeps cruise unclamped', () => {
    expect(strideSyncSpeed(3.2, ANIMATION_CONFIG.walkStrideReferenceMps)).toBeCloseTo(3.2 / ANIMATION_CONFIG.walkStrideReferenceMps, 10);
    expect(strideSyncSpeed(6.0, ANIMATION_CONFIG.runStrideReferenceMps)).toBeCloseTo(6.0 / ANIMATION_CONFIG.runStrideReferenceMps, 10);
    expect(strideSyncSpeed(6.0, ANIMATION_CONFIG.runStrideReferenceMps)).toBeLessThan(ANIMATION_CONFIG.playbackSpeedClamp.max);
  });

  it('clamps to the configured floor/ceiling (no sliding at extreme speeds)', () => {
    expect(strideSyncSpeed(0.1, ANIMATION_CONFIG.walkStrideReferenceMps)).toBe(0.6);
    expect(strideSyncSpeed(12, ANIMATION_CONFIG.runStrideReferenceMps))
      .toBe(ANIMATION_CONFIG.playbackSpeedClamp.max);
  });
});

describe('resolver purity', () => {
  it('same input, same output, input not mutated', () => {
    const input = baseInput({ horizontalSpeedMps: 3.2, events: { landed: false, hurt: true, pulse: false, inject: false } });
    const snapshot = JSON.stringify(input);
    const a = resolveAnimation(input);
    const b = resolveAnimation(input);
    expect(a).toEqual(b);
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});
