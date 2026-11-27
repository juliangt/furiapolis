/**
 * GENERIC detection-suppression runtime (SPEC 07 §0 detection condition
 * extension, issue #129): scene conductors register NAMED sources while an
 * effect that denies visibility is active (e.g. the boss dome-reflector
 * blind). `WatcherAutomaton` (and any D-17 consumer) checks the runtime in
 * its tick and fails its own detection while any source is present.
 *
 * Genre-free by design (AGENTS.md rule 2): the base entity knows only
 * "detection is suppressed now", never WHY. Registration is idempotent
 * (Set semantics); module-singleton like `playerRuntime`.
 */

const sources = new Set<string>();

/** Register a suppression source (idempotent per id). */
export function addDetectionSuppression(id: string): void {
  sources.add(id);
}

/** Remove a suppression source (no-op if absent). */
export function removeDetectionSuppression(id: string): void {
  sources.delete(id);
}

/** True while at least one suppression source is registered. */
export function detectionSuppressed(): boolean {
  return sources.size > 0;
}

/** Clear every source (test isolation / scene teardown). */
export function resetDetectionSuppressions(): void {
  sources.clear();
}
