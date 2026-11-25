/**
 * UI focus navigation logic tests (issue #20 part 7): roving index
 * movement + wrapping, segment stepping, scalar grid adjustment, intent
 * edge detection with auto-repeat, and UI glyph tokens. Mirrors the
 * patterns of `core/input/input.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import {
  UiIntentTracker,
  adjacentOption,
  adjustScalarValue,
  emptyUiSnapshot,
  formatUiTokens,
  moveVerticalFocus,
  nextIndex,
  readUiSnapshot,
  uiGlyph,
  type UiPadSnapshot,
} from './uiFocus';

/** Fake standard-layout pad with a compact config surface. */
function fakePad(config: {
  axes?: number[];
  buttons?: Record<number, boolean>;
}): { index: 0; axes: number[]; buttons: { pressed: boolean; value: number }[] } {
  const buttons = Array.from({ length: 16 }, (_, i) => ({
    pressed: config.buttons?.[i] ?? false,
    value: config.buttons?.[i] ? 1 : 0,
  }));
  return { index: 0, axes: config.axes ?? [0, 0], buttons };
}

describe('nextIndex', () => {
  it('wraps forward and backward', () => {
    expect(nextIndex(0, 4, 1)).toBe(1);
    expect(nextIndex(3, 4, 1)).toBe(0);
    expect(nextIndex(0, 4, -1)).toBe(3);
    expect(nextIndex(2, 4, -5)).toBe(1);
  });

  it('is a no-op on empty and single-element lists', () => {
    expect(nextIndex(0, 0, 1)).toBe(0);
    expect(nextIndex(0, 1, -1)).toBe(0);
  });
});

describe('moveVerticalFocus', () => {
  it('steps with wrap on up/down', () => {
    expect(moveVerticalFocus(0, 3, 'up')).toBe(2);
    expect(moveVerticalFocus(2, 3, 'down')).toBe(0);
    expect(moveVerticalFocus(1, 3, 'down')).toBe(2);
  });

  it('ignores horizontal intents', () => {
    expect(moveVerticalFocus(1, 3, 'left')).toBe(1);
    expect(moveVerticalFocus(1, 3, 'right')).toBe(1);
  });

  it('clamps out-of-range indexes and empty lists', () => {
    expect(moveVerticalFocus(9, 3, 'left')).toBe(2);
    expect(moveVerticalFocus(0, 0, 'down')).toBe(0);
  });
});

describe('adjacentOption', () => {
  it('steps through segments with wrap', () => {
    const sizes = ['small', 'normal', 'large'] as const;
    expect(adjacentOption(sizes, 'small', 1)).toBe('normal');
    expect(adjacentOption(sizes, 'large', 1)).toBe('small');
    expect(adjacentOption(sizes, 'small', -1)).toBe('large');
  });

  it('falls back to the first option when current is absent', () => {
    const sizes = ['small', 'normal'] as const;
    expect(adjacentOption(sizes, 'huge' as never, 1)).toBe('normal');
  });
});

describe('adjustScalarValue', () => {
  it('steps and clamps on the step grid', () => {
    expect(adjustScalarValue(0.5, 1, 0, 1, 0.05)).toBeCloseTo(0.55, 10);
    expect(adjustScalarValue(0, -1, 0, 1, 0.05)).toBe(0);
    expect(adjustScalarValue(1, 1, 0, 1, 0.05)).toBe(1);
  });

  it('snaps values near the grid and avoids float drift', () => {
    expect(adjustScalarValue(0.1, 1, 0, 1, 0.05)).toBeCloseTo(0.15, 10);
    expect(adjustScalarValue(0.15000000000000002, 1, 0, 1, 0.05)).toBeCloseTo(0.2, 10);
  });

  it('handles whole-number grids (sensitivity step 0.01)', () => {
    expect(adjustScalarValue(1.23, -1, 0.5, 3, 0.01)).toBeCloseTo(1.22, 10);
  });
});

describe('readUiSnapshot', () => {
  it('reads all false without a pad', () => {
    expect(readUiSnapshot(null)).toEqual(emptyUiSnapshot());
  });

  it('maps D-pad buttons (standard indices)', () => {
    const snap = readUiSnapshot(fakePad({ buttons: { 12: true, 15: true, 0: true, 9: true } }));
    expect(snap).toEqual({ up: true, down: false, left: false, right: true, activate: true, back: false, start: true });
  });

  it('maps the left stick through the deadzone', () => {
    const resting = readUiSnapshot(fakePad({ axes: [0.05, -0.05] }));
    expect(resting.up).toBe(false);
    const pushed = readUiSnapshot(fakePad({ axes: [0, -1] }));
    expect(pushed.up).toBe(true);
    const sideways = readUiSnapshot(fakePad({ axes: [-1, 0] }));
    expect(sideways.left).toBe(true);
    expect(sideways.up).toBe(false);
  });

  it('reads A as activate and B as back', () => {
    const snap = readUiSnapshot(fakePad({ buttons: { 0: true, 1: true } }));
    expect(snap.activate).toBe(true);
    expect(snap.back).toBe(true);
    expect(snap.start).toBe(false);
  });
});

describe('UiIntentTracker', () => {
  const snap = (over: Partial<UiPadSnapshot>): UiPadSnapshot => ({ ...emptyUiSnapshot(), ...over });

  it('fires an intent once per press edge', () => {
    const tracker = new UiIntentTracker();
    expect(tracker.update(snap({ down: true }), 0)).toEqual(['down']);
    expect(tracker.update(snap({ down: true }), 50)).toEqual([]);
    expect(tracker.update(snap({}), 60)).toEqual([]);
  });

  it('repeats a held direction after the delay, at the cadence', () => {
    const tracker = new UiIntentTracker();
    expect(tracker.update(snap({ down: true }), 0)).toEqual(['down']);
    expect(tracker.update(snap({ down: true }), 419)).toEqual([]);
    expect(tracker.update(snap({ down: true }), 420)).toEqual(['down']);
    expect(tracker.update(snap({ down: true }), 560)).toEqual([]);
    expect(tracker.update(snap({ down: true }), 570)).toEqual(['down']);
  });

  it('fires activate/back/start only on edges (no repeat)', () => {
    const tracker = new UiIntentTracker();
    expect(tracker.update(snap({ activate: true, back: true, start: true }), 0)).toEqual([
      'activate',
      'back',
      'start',
    ]);
    expect(tracker.update(snap({ activate: true, back: true, start: true }), 5000)).toEqual([]);
  });

  it('clears held state on reset', () => {
    const tracker = new UiIntentTracker();
    tracker.update(snap({ up: true }), 0);
    tracker.reset();
    expect(tracker.update(snap({ up: true }), 10)).toEqual(['up']);
  });

  it('can merge several directions in one poll', () => {
    const tracker = new UiIntentTracker();
    expect(tracker.update(snap({ left: true, down: true }), 0)).toEqual(['down', 'left']);
  });
});

describe('uiGlyph / formatUiTokens', () => {
  it('returns Xbox labels for gamepad', () => {
    expect(uiGlyph('activate', 'gamepad')).toBe('A');
    expect(uiGlyph('back', 'gamepad')).toBe('B');
    expect(uiGlyph('start', 'gamepad')).toBe('START');
    expect(uiGlyph('nav', 'gamepad')).toContain('D-pad');
  });

  it('returns key labels for keyboard', () => {
    expect(uiGlyph('activate', 'keyboard')).toBe('ENTER');
    expect(uiGlyph('back', 'keyboard')).toBe('ESC');
    expect(uiGlyph('nav', 'keyboard')).toContain('↑');
  });

  it('resolves {ui:*} tokens per device', () => {
    expect(formatUiTokens('Confirmá con {ui:activate}', 'gamepad')).toBe('Confirmá con A');
    expect(formatUiTokens('Volvé con {ui:back}', 'keyboard')).toBe('Volvé con ESC');
  });

  it('keeps unknown tokens literal', () => {
    expect(formatUiTokens('mystery {ui:teleport}', 'gamepad')).toBe('mystery {ui:teleport}');
  });
});
