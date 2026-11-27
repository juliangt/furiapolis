/**
 * Interaction markers runtime (issue #91 phase 1, AC1) — module-level
 * snapshot store, same pattern as `interactionRuntime` / `playerRuntime`:
 *
 * - `scene/InteractionMarkers` writes the per-frame marker list (screen
 *   positions projected from the camera; nearest-N already selected).
 * - `ui/InteractionMarkers` polls the version counter at a low rate
 *   (10-15 Hz) and re-renders only when the list actually changed — never
 *   at frame rate (AGENTS.md rule 1).
 *
 * Display strings (`name`/`action`) come straight from the interaction
 * registry candidates, which resolve i18n catalog keys at registration
 * (RF-109) — the markers reuse the exact same strings as the prompt.
 *
 * Zero three.js / React imports (core stays leaf-level).
 */

/** One on-screen marker, ready for the HUD to render. */
export interface InteractionMarkerSnapshot {
  /** Interaction registry candidate id. */
  readonly id: string;
  /** Display name + action (already localized by the registering entity). */
  readonly name: string;
  readonly action: string;
  /** CSS pixel position (top-left viewport origin), edge-clamped. */
  readonly screenX: number;
  readonly screenY: number;
  /** Inside the viewport; false → render as an edge indicator. */
  readonly onScreen: boolean;
  /** CSS rotation (deg, 0 = up) pointing outward for edge markers. */
  readonly rotationDeg: number;
  /** Which side of the diamond the label renders on (issue #190). */
  readonly labelSide: 'right' | 'left';
  /** XZ distance player → interactable, in meters. */
  readonly distanceM: number;
}

/** Monotonic counter bumped on every frame write (change gate for the UI). */
let version = 0;

/** Latest marker list (a fresh array each write; empty when none visible). */
let markers: readonly InteractionMarkerSnapshot[] = [];

/** Write the frame's marker list (scene writer only). */
export function setInteractionMarkers(next: readonly InteractionMarkerSnapshot[]): void {
  markers = next;
  version += 1;
}

/** Current marker list (read-only; the array is replaced, never mutated). */
export function getInteractionMarkers(): readonly InteractionMarkerSnapshot[] {
  return markers;
}

/** Version of the marker list — the UI's cheap change gate. */
export function getInteractionMarkersVersion(): number {
  return version;
}

/** Test/teardown helper. */
export function resetInteractionMarkers(): void {
  markers = [];
  version += 1;
}
