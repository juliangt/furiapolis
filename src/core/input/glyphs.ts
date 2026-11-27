/**
 * core/input — device-aware action glyphs (SPEC 11 §4/§6, issue #40 E07e
 * part 2).
 *
 * Resolves `{action:<name>}` tokens found in i18n catalog strings to the
 * glyph/label of the LAST input device the player used: keyboard/mouse
 * render the bound key name (from `core/config/input.config.ts` bindings),
 * gamepad renders the standard Xbox button label (LB, X, A…). No text in
 * the catalog ever embeds a key name.
 *
 * Pure TypeScript: depends only on `core/config` + sibling `input.ts`
 * module state (dependency invariant — safe for `ui/` and `scene/`).
 */
import {
  GAMEPAD_BUTTON_MAP,
  GAMEPAD_SLOT_BUTTONS,
  KEYBOARD_MAP,
  KEYBOARD_SLOT_KEYS,
  MOUSE_MAP,
  type InputAction,
} from '../config';
import { getLastInputDevice, type InputDeviceId } from './input';

/** Standard-gamepad button index → Xbox glyph label (SPEC 11 §6). */
const GAMEPAD_GLYPHS: Record<number, string> = {
  0: 'A',
  1: 'B',
  2: 'X',
  3: 'Y',
  4: 'LB',
  5: 'RB',
  6: 'LT',
  7: 'RT',
  8: 'VIEW',
  9: 'START',
  10: 'L3',
  11: 'R3',
  12: 'D-UP',
  13: 'D-DOWN',
  14: 'D-LEFT',
  15: 'D-RIGHT',
};

/** Friendly names for non-letter keyboard codes. */
const KEYBOARD_CODE_ALIASES: Record<string, string> = {
  Space: 'SPACE',
  Tab: 'TAB',
  Escape: 'ESC',
  ShiftLeft: 'SHIFT',
  ShiftRight: 'SHIFT',
  ControlLeft: 'CTRL',
  ControlRight: 'CTRL',
  AltLeft: 'ALT',
  AltRight: 'ALT',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};

/** Human label for a keyboard `event.code` (e.g. `KeyQ` → `Q`). */
export function keyboardKeyLabel(code: string): string {
  const alias = KEYBOARD_CODE_ALIASES[code];
  if (alias) return alias;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code.toUpperCase();
}

/**
 * Glyph/label for one semantic action on the given device. Returns the
 * first binding's label (actions can list alternates; the first is the
 * canonical one shown to the player). Unknown gamepad indices or actions
 * without a binding on the device render the token's fallback
 * (see `formatActionTokens`).
 */
export function actionGlyph(action: InputAction, device: InputDeviceId): string | null {
  if (device === 'gamepad') {
    const indices = GAMEPAD_BUTTON_MAP[action];
    return indices && indices.length > 0 ? (GAMEPAD_GLYPHS[indices[0]] ?? null) : null;
  }
  const codes = KEYBOARD_MAP[action];
  return codes && codes.length > 0 ? keyboardKeyLabel(codes[0]) : null;
}

/** Glyph/label for one action on the last device the player used. */
export function resolveActionGlyph(action: InputAction): string | null {
  return actionGlyph(action, getLastInputDevice());
}

/**
 * Friendly labels for mouse-button bindings (issue #185 HUD action legend).
 * The keyboard/mouse scheme binds Absorb/Inject to LMB/RMB (SPEC 06 §3);
 * the plain `keyboardKeyLabel` path would show the alternates Z/C instead.
 */
const MOUSE_BUTTON_LABELS: Record<number, string> = {
  0: 'LMB',
  1: 'MMB',
  2: 'RMB',
};

/**
 * Glyph for a Diapasón action on the given device, mouse-aware (issue
 * #185): on keyboard/mouse, actions with a MOUSE_MAP binding show the
 * mouse button label (LMB / RMB) — their canonical binding — while every
 * other action falls back to `actionGlyph` (key letter or pad glyph).
 */
export function toolActionGlyph(action: InputAction, device: InputDeviceId): string | null {
  if (device !== 'gamepad') {
    const button = MOUSE_MAP[action];
    if (button !== undefined) return MOUSE_BUTTON_LABELS[button] ?? null;
  }
  return actionGlyph(action, device);
}

const ACTION_TOKEN_PATTERN = /\{action:(\w+)\}/g;

/**
 * Per-slot glyphs (SPEC 06 §3 "Ranura activa", issue #70): keyboard shows
 * the direct letter pick for each slot (Z / C / B); gamepad shows the
 * D-pad left/right cycle buttons and the Y cycle button (gamepad slots are
 * relative cycling, not absolute picks — the HUD labels the three medallions
 * with the keyboard letters only when the last device is a keyboard).
 */
export function slotGlyphs(device: InputDeviceId): string[] {
  if (device === 'gamepad') {
    return [
      GAMEPAD_GLYPHS[GAMEPAD_SLOT_BUTTONS.prev] ?? '?',
      GAMEPAD_GLYPHS[GAMEPAD_SLOT_BUTTONS.next] ?? '?',
      GAMEPAD_GLYPHS[GAMEPAD_SLOT_BUTTONS.cycle] ?? '?',
    ];
  }
  return KEYBOARD_SLOT_KEYS.map((code) => keyboardKeyLabel(code));
}

/**
 * Resolve `{action:<name>}` tokens in a (catalog) string to the glyph of
 * the last-used device. An action without a resolvable glyph (or with an
 * unknown name) keeps its literal token — loud and visible, never blank.
 */
export function formatActionTokens(text: string): string {
  return text.replace(ACTION_TOKEN_PATTERN, (match, name: string) => {
    const glyph = resolveActionGlyph(name as InputAction);
    return glyph ?? match;
  });
}
