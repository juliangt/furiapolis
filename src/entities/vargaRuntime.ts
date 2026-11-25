/**
 * Varga NPC runtime registry (E15 part 4, issue #16).
 *
 * Non-combat NPC (SPEC 09 §N7): present but never fought — no damage
 * volume, no detection, no FSM. The scene's narrative conductor (or a dev
 * bridge) switches the clip through here; the entity consumes the requested
 * clip frame-side (refs only, AGENTS rule 1).
 */

export type VargaClipName =
  | 'idle'
  | 'talk'
  | 'gesture_reveal'
  | 'work'
  | 'collapse';

export interface VargaRuntimeEntry {
  id: string;
  /** Requested clip; the entity resolves the action lazily (asset async). */
  clip: VargaClipName;
  /** Play the clip ONCE and fall back to `returnClip` when it ends. */
  once: boolean;
  returnClip: VargaClipName;
}

const registry = new Map<string, VargaRuntimeEntry>();

export function registerVarga(id: string): void {
  registry.set(id, { id, clip: 'idle', once: false, returnClip: 'idle' });
}

export function unregisterVarga(id: string): void {
  registry.delete(id);
}

export function getVarga(id: string): VargaRuntimeEntry | undefined {
  return registry.get(id);
}

/**
 * Requests a clip. `once` clips (talk / gesture_reveal / collapse) fall
 * back to `returnClip` (default idle) when finished.
 */
export function setVargaClip(
  id: string,
  clip: VargaClipName,
  options?: { once?: boolean },
): void {
  const entry = registry.get(id);
  if (!entry) return;
  entry.clip = clip;
  entry.once = options?.once ?? clip === 'collapse';
  entry.returnClip = 'idle';
}
