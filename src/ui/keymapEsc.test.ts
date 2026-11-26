import { describe, expect, it } from 'vitest';
import { isEditableTarget, resolveKeymapEsc } from './keymapEsc';

/**
 * Unit tests for the pure ESC decision of the keymap overlay (issue #98):
 * ESC with the overlay open closes it and consumes the key (so the global
 * `pause` binding must not also fire); anything else falls through.
 */
describe('resolveKeymapEsc (issue #98)', () => {
  it('closes when ESC is pressed with the overlay open', () => {
    expect(resolveKeymapEsc('Escape', true, false)).toBe('close');
  });

  it('ignores ESC when the overlay is closed (global pause keeps working)', () => {
    expect(resolveKeymapEsc('Escape', false, false)).toBe('ignore');
  });

  it('ignores ESC while typing in an editable target even with the overlay open', () => {
    expect(resolveKeymapEsc('Escape', true, true)).toBe('ignore');
  });

  it('ignores non-ESC keys (H toggle and gameplay keys are unaffected)', () => {
    expect(resolveKeymapEsc('KeyH', true, false)).toBe('ignore');
    expect(resolveKeymapEsc('KeyH', false, false)).toBe('ignore');
    expect(resolveKeymapEsc('Space', true, false)).toBe('ignore');
  });
});

describe('isEditableTarget', () => {
  it('detects text-entry elements and content-editable nodes', () => {
    expect(isEditableTarget({ isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(isEditableTarget(null)).toBe(false);
    expect(isEditableTarget({} as EventTarget)).toBe(false);
  });
});
