/**
 * Pure ESC decision for the keymap overlay (issue #98): extracted from
 * `KeymapOverlay` so the ESC-closes-modal behavior is unit-testable (the
 * repo has no DOM test harness — same rationale as `scene/*Math.ts`).
 *
 * No player-facing strings and no store/DOM dependencies: inputs in,
 * decision out.
 */

/** What the keymap overlay should do with a keydown event. */
export type KeymapEscDecision =
  /** Close the overlay and consume the key (suppress the `pause` edge). */
  | 'close'
  /** Not our key / not our business: fall through to other handlers. */
  | 'ignore';

/**
 * True when the event target is a text-entry element: never hijack typing
 * (e.g. the dev-only DebugPanel text input). The DOM-global guards keep this
 * safe under the node test environment (no `window`).
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return (
    (typeof HTMLInputElement !== 'undefined' && el instanceof HTMLInputElement) ||
    (typeof HTMLTextAreaElement !== 'undefined' && el instanceof HTMLTextAreaElement) ||
    el?.isContentEditable === true
  );
}

/**
 * Decides whether a keydown closes the keymap overlay (issue #98): ESC with
 * the overlay open closes it — regardless of the phase (`playing` returns to
 * gameplay, `paused` returns to the pause menu; both follow from just
 * closing, since the overlay does not own the phase). Anything else (ESC
 * with the overlay closed, other keys, typing in an editable target) is
 * ignored so the global `pause` binding keeps working.
 */
export function resolveKeymapEsc(
  code: string,
  keymapOpen: boolean,
  targetIsEditable: boolean,
): KeymapEscDecision {
  if (code !== 'Escape') return 'ignore';
  if (targetIsEditable) return 'ignore';
  return keymapOpen ? 'close' : 'ignore';
}
