/**
 * UI focus navigation — pure logic (RF-105 family / SPEC 11 §4, issue #20
 * part 7). Everything here is framework-free and unit-tested; the React
 * binding lives in `useUiGamepadIntents.ts`.
 *
 * Model: each screen keeps a roving focus index over its ordered list of
 * focusable controls. Directional intents (D-pad / left stick / arrows)
 * move the index (wrapping); `activate` (A/cross, Enter) triggers the
 * focused control; `back` (B/circle, Esc) closes the screen; `start`
 * (Start button) maps to pause where applicable.
 *
 * Depends only on `core/input` (device reading + deadzone helpers) — safe
 * for `ui/` under the dependency invariant.
 */
import { INPUT_DEADZONE } from '@/core/config';
import { applyRadialDeadzone, type GamepadLike } from '@/core/input';

/** Navigational intents a screen can react to. */
export type UiIntent =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'activate'
  | 'back'
  | 'start';

/** Raw per-poll UI button state of one gamepad (booleans, already edge-free). */
export interface UiPadSnapshot {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  activate: boolean;
  back: boolean;
  start: boolean;
}

/** Standard-gamepad button indices used for UI navigation (Xbox layout). */
const UI_BUTTONS = {
  activate: 0, // A / cross
  back: 1, // B / circle
  start: 9, // Start
  dpadUp: 12,
  dpadDown: 13,
  dpadLeft: 14,
  dpadRight: 15,
} as const;

function padButtonHeld(pad: GamepadLike, index: number): boolean {
  const btn = pad.buttons[index];
  return !!btn && (btn.pressed || btn.value > 0.5);
}

/**
 * Read the UI-navigation snapshot from the first connected gamepad (or all
 * false when none). D-pad buttons and the LEFT stick both produce
 * directions; the stick goes through the shared radial deadzone so a
 * resting pad never drifts the focus.
 */
export function readUiSnapshot(pad: GamepadLike | null): UiPadSnapshot {
  if (!pad) {
    return { up: false, down: false, left: false, right: false, activate: false, back: false, start: false };
  }
  const rawX = pad.axes[0] ?? 0;
  const rawY = pad.axes[1] ?? 0;
  const stick = applyRadialDeadzone(rawX, -rawY, INPUT_DEADZONE);
  return {
    up: padButtonHeld(pad, UI_BUTTONS.dpadUp) || stick.y > 0.5,
    down: padButtonHeld(pad, UI_BUTTONS.dpadDown) || stick.y < -0.5,
    left: padButtonHeld(pad, UI_BUTTONS.dpadLeft) || stick.x < -0.5,
    right: padButtonHeld(pad, UI_BUTTONS.dpadRight) || stick.x > 0.5,
    activate: padButtonHeld(pad, UI_BUTTONS.activate),
    back: padButtonHeld(pad, UI_BUTTONS.back),
    start: padButtonHeld(pad, UI_BUTTONS.start),
  };
}

/** Empty snapshot (no pad / nothing held). */
export function emptyUiSnapshot(): UiPadSnapshot {
  return { up: false, down: false, left: false, right: false, activate: false, back: false, start: false };
}

/** Tuning: repeat delay after the initial press, then the repeat cadence. */
export const UI_REPEAT_DELAY_MS = 420;
export const UI_REPEAT_MS = 150;

/**
 * Edge detector + auto-repeat for UI intents. Feed one snapshot per poll
 * (`update`); it returns the intents that fired on this poll (directions
 * repeat while held after `UI_REPEAT_DELAY_MS`; activate/back/start are
 * single-fire per press).
 */
export class UiIntentTracker {
  private prev: UiPadSnapshot = emptyUiSnapshot();
  private repeatAt: Partial<Record<'up' | 'down' | 'left' | 'right', number>> = {};

  /**
   * Advance the tracker. `now` is any monotonic ms clock (performance.now).
   * When the pad is gone / disabled, pass the empty snapshot: held state
   * clears so a re-connect never fires stale presses.
   */
  update(next: UiPadSnapshot, now: number): UiIntent[] {
    const fired: UiIntent[] = [];
    const directions = [
      ['up', next.up],
      ['down', next.down],
      ['left', next.left],
      ['right', next.right],
    ] as const;

    for (const [name, held] of directions) {
      const wasHeld = this.prev[name];
      if (held && !wasHeld) {
        fired.push(name);
        this.repeatAt[name] = now + UI_REPEAT_DELAY_MS;
      } else if (held && wasHeld) {
        const dueAt = this.repeatAt[name] ?? Infinity;
        if (now >= dueAt) {
          fired.push(name);
          this.repeatAt[name] = now + UI_REPEAT_MS;
        }
      } else if (!held && wasHeld) {
        delete this.repeatAt[name];
      }
    }

    if (next.activate && !this.prev.activate) fired.push('activate');
    if (next.back && !this.prev.back) fired.push('back');
    if (next.start && !this.prev.start) fired.push('start');

    this.prev = next;
    return fired;
  }

  /** Reset held history (screen unmount / disable). */
  reset(): void {
    this.prev = emptyUiSnapshot();
    this.repeatAt = {};
  }
}

// ---------------------------------------------------------------------------
// Roving focus helpers
// ---------------------------------------------------------------------------

/** Index shift with wrapping; a no-op when the list is empty. */
export function nextIndex(index: number, count: number, delta: number): number {
  if (count <= 0) return 0;
  return (((index + delta) % count) + count) % count;
}

/**
 * Move a VERTICAL roving focus (rows top→bottom): up/down step by ±1 with
 * wrap; left/right are horizontal intents and leave a vertical layout
 * untouched (screens use them to ADJUST the focused control instead).
 */
export function moveVerticalFocus(
  index: number,
  count: number,
  intent: UiIntent,
): number {
  switch (intent) {
    case 'up':
      return nextIndex(index, count, -1);
    case 'down':
      return nextIndex(index, count, 1);
    default:
      return Math.min(Math.max(index, 0), Math.max(count - 1, 0));
  }
}

/** Pick an adjacent option in a horizontal SEGMENT control (wrapping). */
export function adjacentOption<T>(options: readonly T[], current: T, delta: number): T {
  const index = options.indexOf(current);
  const safe = index < 0 ? 0 : index;
  return options[nextIndex(safe, options.length, delta)];
}

/**
 * Adjust a slider-style scalar by ±`step` on the control's step grid,
 * clamped to [min, max] and rounded to the grid to stop float drift
 * (e.g. 0.1 + 0.05 must not read 0.15000000000000002).
 */
export function adjustScalarValue(value: number, delta: number, min: number, max: number, step: number): number {
  const grid = Math.round(value / step) * step + delta * step;
  const clamped = Math.min(Math.max(grid, min), max);
  // Round to a sane decimal count derived from the step (0.05 → 2 decimals).
  const decimals = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));
  return Number(clamped.toFixed(Math.min(decimals, 8)));
}

// ---------------------------------------------------------------------------
// UI glyph tokens (device-aware hints, SPEC 11 §4/§6)
// ---------------------------------------------------------------------------

/** Kinds of UI hints a screen can reference via `{ui:<kind>}` tokens. */
export type UiGlyphKind = 'activate' | 'back' | 'start' | 'nav' | 'adjust';

/**
 * Device-aware glyph for a UI navigation affordance: gamepad shows the
 * standard Xbox button label, keyboard shows the bound key. Labels are
 * glyph names (never player sentences) — the surrounding text is i18n.
 */
export function uiGlyph(kind: UiGlyphKind, device: 'keyboard' | 'gamepad'): string {
  if (device === 'gamepad') {
    switch (kind) {
      case 'activate':
        return 'A';
      case 'back':
        return 'B';
      case 'start':
        return 'START';
      case 'nav':
        return 'D-pad ↑↓';
      case 'adjust':
        return 'D-pad ←→';
    }
  }
  switch (kind) {
    case 'activate':
      return 'ENTER';
    case 'back':
      return 'ESC';
    case 'start':
      return 'ESC';
    case 'nav':
      return '↑ ↓';
    case 'adjust':
      return '← →';
  }
}

const UI_TOKEN_PATTERN = /\{ui:(\w+)\}/g;

/**
 * Resolve `{ui:<kind>}` tokens in an i18n catalog string to the glyph of
 * the last-used device (same contract as `formatActionTokens` in
 * `core/input`, but for UI navigation buttons). An unknown kind keeps its
 * literal token — loud, never blank.
 */
export function formatUiTokens(text: string, device: 'keyboard' | 'gamepad'): string {
  return text.replace(UI_TOKEN_PATTERN, (match, kind: string) => {
    const known = ['activate', 'back', 'start', 'nav', 'adjust'] as const;
    return known.includes(kind as UiGlyphKind)
      ? uiGlyph(kind as UiGlyphKind, device)
      : match;
  });
}
