import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { forceInputDevice, getLastInputDevice, subscribeLastInputDevice } from './input';
import { actionGlyph, formatActionTokens, keyboardKeyLabel } from './glyphs';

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

  it('returns the standard gamepad button label (SPEC 11 §6)', () => {
    expect(actionGlyph('invertPhase', 'gamepad')).toBe('LB');
    expect(actionGlyph('interact', 'gamepad')).toBe('X');
    expect(actionGlyph('jump', 'gamepad')).toBe('A');
    expect(actionGlyph('absorb', 'gamepad')).toBe('LT');
    expect(actionGlyph('pulse', 'gamepad')).toBe('RB');
  });

  it('returns null for actions without a binding on the device', () => {
    expect(actionGlyph('absorb', 'keyboard')).toBeNull(); // mouse-only
    expect(actionGlyph('inject', 'keyboard')).toBeNull();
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
    expect(formatActionTokens('{action:absorb}')).toBe('{action:absorb}'); // no keyboard binding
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
