import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { forceInputDevice, getLastInputDevice, subscribeLastInputDevice } from './input';
import { actionGlyph, formatActionTokens, keyboardKeyLabel, slotGlyphs, toolActionGlyph } from './glyphs';
import { KEYBOARD_KEYMAP_TOGGLE, KEYBOARD_MAP, KEYBOARD_SLOT_KEYS } from '../config';

describe('keyboardKeyLabel', () => {
  it('strips the Key/Digit prefix', () => {
    expect(keyboardKeyLabel('KeyQ')).toBe('Q');
    expect(keyboardKeyLabel('Digit1')).toBe('1');
  });

  it('maps non-letter codes to friendly names', () => {
    expect(keyboardKeyLabel('Space')).toBe('SPACE');
    expect(keyboardKeyLabel('ShiftLeft')).toBe('SHIFT');
    expect(keyboardKeyLabel('Escape')).toBe('ESC');
    expect(keyboardKeyLabel('Tab')).toBe('TAB');
  });
});

describe('actionGlyph', () => {
  it('returns the bound key name for the keyboard device', () => {
    expect(actionGlyph('invertPhase', 'keyboard')).toBe('Q');
    expect(actionGlyph('interact', 'keyboard')).toBe('E');
    expect(actionGlyph('jump', 'keyboard')).toBe('SPACE');
  });

  it('returns the issue #178 keyboard alternates for absorb/inject', () => {
    expect(actionGlyph('absorb', 'keyboard')).toBe('Z');
    expect(actionGlyph('inject', 'keyboard')).toBe('C');
  });

  it('returns the standard gamepad button label (SPEC 11 §6)', () => {
    expect(actionGlyph('invertPhase', 'gamepad')).toBe('LB');
    expect(actionGlyph('interact', 'gamepad')).toBe('X');
    expect(actionGlyph('jump', 'gamepad')).toBe('A');
    expect(actionGlyph('absorb', 'gamepad')).toBe('LT');
    expect(actionGlyph('pulse', 'gamepad')).toBe('RB');
  });

  it('absorb/inject keyboard alternates (Z / C) collide with no other binding (#178)', () => {
    const taken = new Map<string, string>();
    for (const [action, codes] of Object.entries(KEYBOARD_MAP)) {
      for (const code of codes) {
        expect(taken.has(code), `${code} bound to both ${taken.get(code)} and ${action}`).toBe(false);
        taken.set(code, action);
      }
    }
    expect(taken.get('KeyZ')).toBe('absorb');
    expect(taken.get('KeyC')).toBe('inject');
  });
});

describe('toolActionGlyph (issue #185)', () => {
  it('shows the canonical mouse bindings LMB / RMB for absorb/inject on keyboard', () => {
    expect(toolActionGlyph('absorb', 'keyboard')).toBe('LMB');
    expect(toolActionGlyph('inject', 'keyboard')).toBe('RMB');
  });

  it('falls back to the key letter for actions without a mouse binding', () => {
    expect(toolActionGlyph('invertPhase', 'keyboard')).toBe('Q');
    expect(toolActionGlyph('pulse', 'keyboard')).toBe('R');
  });

  it('delegates to the gamepad map unchanged', () => {
    expect(toolActionGlyph('absorb', 'gamepad')).toBe('LT');
    expect(toolActionGlyph('inject', 'gamepad')).toBe('RT');
    expect(toolActionGlyph('invertPhase', 'gamepad')).toBe('LB');
  });
});

describe('slotGlyphs (issue #74)', () => {
  it('returns the keyboard digit picks 1 / 2 / 3', () => {
    expect(slotGlyphs('keyboard')).toEqual(['1', '2', '3']);
  });

  it('returns the gamepad D-pad / Y cycle labels', () => {
    expect(slotGlyphs('gamepad')).toEqual(['D-LEFT', 'D-RIGHT', 'Y']);
  });
});

describe('browser-hostile binding guard (issue #70)', () => {
  it('no keyboard action is bound to Tab or digit keys', () => {
    for (const [action, codes] of Object.entries(KEYBOARD_MAP)) {
      for (const code of codes) {
        expect(code.startsWith('Digit'), `${action}: ${code}`).toBe(false);
        expect(code, `${action}: ${code}`).not.toBe('Tab');
      }
    }
  });

  it('slot keys are conflict-free digit keys (X = discard stays free)', () => {
    const taken = new Set<string>(Object.values(KEYBOARD_MAP).flat());
    for (const code of KEYBOARD_SLOT_KEYS) {
      expect(code.startsWith('Digit'), `${code}`).toBe(true);
      expect(taken.has(code), `${code} collides with an action binding`).toBe(false);
    }
  });

  it('the keymap toggle (H) is a letter key free of Tab/digits and collisions', () => {
    const taken = new Set<string>(Object.values(KEYBOARD_MAP).flat());
    for (const code of KEYBOARD_KEYMAP_TOGGLE) {
      expect(code.startsWith('Key'), `${code}`).toBe(true);
      expect(code.startsWith('Digit'), `${code}`).toBe(false);
      expect(code, `${code}`).not.toBe('Tab');
      expect(taken.has(code), `${code} collides with an action binding`).toBe(false);
    }
  });

  it('vision has a single letter binding (V) with no Tab alternate', () => {
    expect(KEYBOARD_MAP.vision).toEqual(['KeyV']);
  });
});

describe('formatActionTokens', () => {
  afterEach(() => forceInputDevice('keyboard'));

  it('resolves {action:name} tokens to the keyboard key name', () => {
    expect(formatActionTokens('FASE INVERTIDA {action:invertPhase} AHORA')).toBe(
      'FASE INVERTIDA Q AHORA',
    );
  });

  it('resolves {action:name} tokens to the pad glyph after a gamepad', () => {
    forceInputDevice('gamepad');
    expect(formatActionTokens('FASE INVERTIDA {action:invertPhase} AHORA')).toBe(
      'FASE INVERTIDA LB AHORA',
    );
  });

  it('keeps unknown or unresolvable tokens literal (never blank)', () => {
    expect(formatActionTokens('{action:nope}')).toBe('{action:nope}');
    expect(formatActionTokens('{action:absorb}')).toBe('Z'); // issue #178 keyboard binding
  });

  it('leaves plain strings untouched', () => {
    expect(formatActionTokens('FUNICULAR → PUERTO')).toBe('FUNICULAR → PUERTO');
  });
});

describe('last-device plumbing', () => {
  beforeEach(() => forceInputDevice('keyboard'));

  it('forceInputDevice switches the device state', () => {
    expect(getLastInputDevice()).toBe('keyboard');
    forceInputDevice('gamepad');
    expect(getLastInputDevice()).toBe('gamepad');
    forceInputDevice('keyboard');
  });

  it('subscribeLastInputDevice fires on change only', () => {
    const seen: string[] = [];
    const unsubscribe = subscribeLastInputDevice((device) => seen.push(device));
    forceInputDevice('keyboard'); // no change: no notification
    forceInputDevice('gamepad'); // change: notified
    unsubscribe();
    forceInputDevice('keyboard'); // unsubscribed: not notified
    expect(seen).toEqual(['gamepad']);
  });
});
