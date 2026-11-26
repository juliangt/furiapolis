import { beforeEach, describe, expect, it } from 'vitest';
import { useKeymapStore } from './keymapStore';

/**
 * Keymap overlay visibility (issue #70 / SPEC 06 §3, SPEC 11 §4): pure
 * UI-flow slice — toggled with `H` or the pause-menu button, explicitly
 * closed when the phase leaves playing/paused.
 */

describe('keymapStore', () => {
  beforeEach(() => {
    useKeymapStore.setState({ open: false });
  });

  it('starts closed', () => {
    expect(useKeymapStore.getState().open).toBe(false);
  });

  it('toggle opens the overlay', () => {
    useKeymapStore.getState().toggle();
    expect(useKeymapStore.getState().open).toBe(true);
  });

  it('toggle twice closes the overlay again', () => {
    useKeymapStore.getState().toggle();
    useKeymapStore.getState().toggle();
    expect(useKeymapStore.getState().open).toBe(false);
  });

  it('close hides the overlay even when already open', () => {
    useKeymapStore.getState().toggle();
    useKeymapStore.getState().close();
    expect(useKeymapStore.getState().open).toBe(false);
  });

  it('close on an already-closed overlay stays closed', () => {
    useKeymapStore.getState().close();
    expect(useKeymapStore.getState().open).toBe(false);
  });
});
