/**
 * PUZ-07-D — 3-step emitter disconnection (SPEC 09 §N7, issue #16 part 4).
 *
 * Pure step sequencer for Varga's lab: the pulse emitter is disconnected in
 * 3 ordered steps; EACH completed step (1) latches a namespaced per-step
 * flag (RF-087 — the caller persists it via `saveStore.markPuzzleSolved`,
 * which also announces `puzzle:solved` so the story conductor fires Varga's
 * per-step beat) and (2) spawns the step's SETBACK: Varga activates a
 * Watcher (the scene mounts the matching `WatcherAutomaton` route — the #10
 * spawn API: data-driven route + conditional mount).
 *
 * Reset/respawn safety (RF-087): completed steps live in the state (and in
 * the persistent save via the flags); `restoreFromLatches` rebuilds the
 * state from the save's flag list so a death mid-puzzle never replays a
 * step or re-spawns an already-paid setback.
 *
 * Zero three.js / React / bus imports — same pattern as `resonanceChain`.
 */

import type { CoilXZ } from './coilCorridor';

/** Namespace of the per-step latch flags stored in `saveStore.puzzlesSolved`. */
export const EMITTER_DISCONNECT_FLAG_PREFIX = 'PUZ-07-D.em.step-';

/** One disconnection step, declared in scene/level data. */
export interface EmitterDisconnectStepDef {
  /** Step id (`em.n7.lab.disconnect-1` style — telemetry / dev bridges). */
  id: string;
  /** World lever position (interaction prompt anchor). */
  position: CoilXZ;
  /** Watcher route id Varga activates when this step completes (setback). */
  watcherId: string;
}

export interface EmitterDisconnectState {
  /** Declared steps, in disconnection ORDER. */
  steps: EmitterDisconnectStepDef[];
  /** Def ids completed so far, in completion order. */
  completed: string[];
}

export function createEmitterDisconnectState(
  steps: readonly EmitterDisconnectStepDef[],
): EmitterDisconnectState {
  return { steps: [...steps], completed: [] };
}

/** Attempt outcome. */
export type EmitterDisconnectAttempt =
  | {
      accepted: true;
      /** The completed step's def id. */
      stepId: string;
      /** Flag to persist: `<prefix><index+1>` (1-based, save-stable). */
      latchFlag: string;
      /** Watcher to activate (setback — scene mounts this route now). */
      watcherId: string;
      /** Whether this was the LAST step (whole puzzle solved). */
      finished: boolean;
    }
  | { accepted: false; reason: 'unknown-step' | 'already-done' | 'out-of-order' };

/** 1-based latch flag for the def at `index` (order = declaration order). */
export function emitterDisconnectFlag(
  steps: readonly EmitterDisconnectStepDef[],
  defId: string,
): string | null {
  const index = steps.findIndex((step) => step.id === defId);
  return index === -1 ? null : `${EMITTER_DISCONNECT_FLAG_PREFIX}${index + 1}`;
}

/**
 * Attempts to disconnect the step `stepId`. Ordered: only the FIRST
 * not-yet-completed def may be disconnected; anything else is rejected
 * WITHOUT latching (pulling a later lever first does nothing — the lab
 * interlocks, so setback pacing stays fair: one watcher per paid step).
 */
export function attemptEmitterDisconnect(
  state: EmitterDisconnectState,
  stepId: string,
): EmitterDisconnectAttempt {
  const def = state.steps.find((entry) => entry.id === stepId);
  if (!def) return { accepted: false, reason: 'unknown-step' };
  if (state.completed.includes(def.id)) {
    return { accepted: false, reason: 'already-done' };
  }
  const next = state.steps.find((entry) => !state.completed.includes(entry.id));
  if (next?.id !== def.id) {
    return { accepted: false, reason: 'out-of-order' };
  }
  const flag = emitterDisconnectFlag(state.steps, def.id);
  if (flag === null) return { accepted: false, reason: 'unknown-step' };
  state.completed.push(def.id);
  return {
    accepted: true,
    stepId: def.id,
    latchFlag: flag,
    watcherId: def.watcherId,
    finished: state.completed.length === state.steps.length,
  };
}

/**
 * RF-087 restore: rebuilds `completed` from the persisted latch flags
 * (`saveStore.puzzlesSolved`). Idempotent; unknown flags are ignored (save
 * hygiene — the flags are namespaced and validated by prefix + index).
 */
export function restoreEmitterDisconnectFromLatches(
  state: EmitterDisconnectState,
  flags: readonly string[],
): EmitterDisconnectState {
  const restored: string[] = [];
  for (const flag of flags) {
    if (!flag.startsWith(EMITTER_DISCONNECT_FLAG_PREFIX)) continue;
    const index = Number(flag.slice(EMITTER_DISCONNECT_FLAG_PREFIX.length)) - 1;
    const def = state.steps[index];
    if (def && !restored.includes(def.id)) restored.push(def.id);
  }
  // Keep declaration order (defensive: flags may arrive unordered).
  restored.sort(
    (a, b) => state.steps.findIndex((s) => s.id === a) - state.steps.findIndex((s) => s.id === b),
  );
  state.completed = restored;
  return state;
}

/** Watcher routes that should be ACTIVE given a state (setback mounting). */
export function activeWatcherIds(state: EmitterDisconnectState): string[] {
  return state.completed
    .map((id) => state.steps.find((step) => step.id === id)?.watcherId)
    .filter((id): id is string => typeof id === 'string');
}
