/**
 * core/input — gameplay mouse gate (issue #163).
 *
 * Master switch for ALL mouse-driven GAMEPLAY input: camera orbit deltas,
 * absorb/inject clicks, wheel slot-cycling and pointer lock requests.
 * Default OFF — the app wiring (`scene/CameraRig`) injects a source that
 * polls `useSettingsStore.getState().mouseEnabled`, keeping `core/input`
 * store-free (dependency invariant: core/input must not import core/store).
 *
 * Scope (issue #163 feasibility analysis):
 * - UI menus (main menu, pause, settings) are plain DOM overlays OUTSIDE
 *   this gate — they stay fully mouse-operable so the option can be
 *   re-enabled with a click.
 * - Keyboard and gamepad input is untouched.
 * - The input-device glyph hint is unaffected: mouse already maps to the
 *   keyboard glyph family (SPEC 11 §4), which remains correct while the
 *   mouse gameplay path is disabled.
 *
 * Until a source is injected the gate reads OPEN (`true`): pure unit tests
 * and headless consumers keep the historical always-on behavior.
 */

/** Source contract: returns true when mouse gameplay input is enabled. */
export type MouseGateSource = () => boolean;

let gateSource: MouseGateSource | null = null;

/**
 * Inject the enabled-source (app entry / scene wiring). Pass `null` to
 * reset to the open default (tests, teardown).
 */
export function setMouseGateSource(source: MouseGateSource | null): void {
  gateSource = source;
}

/** Whether mouse gameplay input may act right now (poll per event/frame). */
export function isMouseInputEnabled(): boolean {
  return gateSource ? gateSource() : true;
}
