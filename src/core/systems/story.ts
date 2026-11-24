/**
 * Pure story-beat trigger engine (RF-094, SPEC 10 §6, issue #41 part 2).
 *
 * Zero three.js / React / store imports: deterministic rules only, state
 * held by the caller — same pattern as `carrier.ts` / `harmony.ts`. The
 * scene-side narrative runtime (part 3) feeds it bus events
 * (`trigger:entered`, gameplay events like `level:completed` /
 * `balance:decision-confirmed` mapped to `StoryEngineEvent`) and consumes
 * the beats it starts; nothing here knows about the bus or the scene.
 *
 * Semantics:
 * - **Debounce (RF-094):** a unique beat fires ONCE for the lifetime of the
 *   engine state — zone re-entry and death/respawn never replay it, because
 *   the fired registry lives in the engine state (not in the player), and
 *   it is seeded/restored from the persistent save (SPEC 02 §4: additive
 *   `storyBeatsFired` field, see `save.ts`).
 * - **Repeatable beats** re-arm after a cooldown (`cooldownS`, 0 = rearmed
 *   as soon as the beat finishes).
 * - **Queueing:** back-to-back triggers ENQUEUE, they never drop (plan risk
 *   "solapado de líneas"). One beat plays at a time; when the runtime
 *   reports it finished (completed OR skipped), the next queued beat starts.
 * - **Lines:** every line is an i18n catalog key (RF-109); `findInvalidStoryBeats`
 *   validates keys at data-definition time (dev guard, not runtime path).
 */

import { isTranslationKey } from '../i18n';

// ---------------------------------------------------------------------------
// Data model (SPEC 10 §6: beats declared in data)
// ---------------------------------------------------------------------------

/** Diegetic dialogue channel (SPEC 10 §2). */
export type StoryChannel = 'clara-tube' | 'vance-screen' | 'varga-speaker';

/** What fires a beat (SPEC 13 §4 / SPEC 10 §6). */
export type StoryTrigger =
  /** Player's capsule center entered a `TriggerVolume` with this id. */
  | { kind: 'zone'; volumeId: string }
  /**
   * A gameplay event id, by convention `<bus-event>:<id>` — e.g.
   * `level:completed:N1`, `balance:decision-confirmed`, or
   * `puzzle:PUZ-01-C` (puzzle latches surface as gameplay ids; the engine
   * is convention-agnostic — the runtime maps bus/store signals to ids).
   */
  | { kind: 'event'; eventId: string };

/** One narrative beat, declared entirely in data. */
export interface StoryBeat {
  id: string;
  /** Level the beat belongs to; only beats of the active level can fire. */
  levelId: string;
  channel: StoryChannel;
  trigger: StoryTrigger;
  /** Subtitle lines, in order — each an i18n catalog key (RF-109). */
  lines: string[];
  /** Unique beats fire once ever; repeatables respect `cooldownS`. */
  unique: boolean;
  /** Repeatable reload in seconds (default 0: rearmed when it finishes). */
  cooldownS?: number;
}

/** Input event for the engine (structural; the runtime derives it from the bus). */
export type StoryEngineEvent =
  /** Bus `trigger:entered` (E07c edge-trigger: once per entry). */
  | { kind: 'zone-entered'; volumeId: string }
  /** Bus `trigger:exited` — accepted for symmetry, ignored by the rules. */
  | { kind: 'zone-exited'; volumeId: string }
  /** Gameplay signal mapped by the runtime (level completed, puzzle solved…). */
  | { kind: 'gameplay'; eventId: string };

/** A beat the engine started: everything the subtitle layer needs. */
export interface StartedStoryBeat {
  beatId: string;
  channel: StoryChannel;
  /** Catalog keys to resolve via `t()` at display time. */
  lines: string[];
}

// ---------------------------------------------------------------------------
// Engine state (serializable fired-registry; owned by the runtime)
// ---------------------------------------------------------------------------

export interface StoryEngineState {
  /** Active level id; `null` = no level loaded (nothing fires). */
  levelId: string | null;
  /** Unique beats already fired (persisted across sessions — SPEC 02 §4). */
  firedUniques: string[];
  /** Repeatable beats: beat id → earliest clock second it may fire again. */
  cooldownReadyAtS: Record<string, number>;
  /** Beat currently being displayed (`null` = idle). */
  playing: string | null;
  /** FIFO of beat ids waiting while another beat plays. */
  queue: string[];
}

/** Creates the initial state; seeds the fired registry from a save. */
export function createStoryEngineState(options?: {
  levelId?: string | null;
  /** Unique-beat ids already fired (restored from `SaveData.storyBeatsFired`). */
  firedUniques?: readonly string[];
}): StoryEngineState {
  return {
    levelId: options?.levelId ?? null,
    firedUniques: [...(options?.firedUniques ?? [])],
    cooldownReadyAtS: {},
    playing: null,
    queue: [],
  };
}

/** Copy of the fired registry, for building the save (`storyBeatsFired`). */
export function getFiredStoryBeatIds(state: StoryEngineState): string[] {
  return [...state.firedUniques];
}

/** Restores fired unique beats from a save (idempotent, order-preserving). */
export function markStoryBeatsFired(state: StoryEngineState, beatIds: readonly string[]): void {
  for (const id of beatIds) {
    if (!state.firedUniques.includes(id)) state.firedUniques.push(id);
  }
}

/** Sets the active level (level data declares its beats; others never fire). */
export function setStoryEngineLevel(state: StoryEngineState, levelId: string | null): void {
  state.levelId = levelId;
}

// ---------------------------------------------------------------------------
// Firing rules
// ---------------------------------------------------------------------------

/** Whether the beat is eligible to fire right now (level, debounce, cooldown). */
function isBeatEligible(
  state: StoryEngineState,
  beat: StoryBeat,
  nowS: number,
): boolean {
  if (state.levelId === null || beat.levelId !== state.levelId) return false;
  if (beat.unique && state.firedUniques.includes(beat.id)) return false;
  const readyAt = state.cooldownReadyAtS[beat.id];
  if (readyAt !== undefined && nowS < readyAt) return false;
  // Already playing or waiting in the queue: do not duplicate (RF-094).
  if (state.playing === beat.id || state.queue.includes(beat.id)) return false;
  return true;
}

/** Starts the given beat (plays immediately if idle, else FIFO queue). */
function startOrEnqueue(state: StoryEngineState, beat: StoryBeat): StartedStoryBeat | null {
  if (state.playing === null) {
    state.playing = beat.id;
    return { beatId: beat.id, channel: beat.channel, lines: [...beat.lines] };
  }
  if (!state.queue.includes(beat.id)) state.queue.push(beat.id);
  return null;
}

/**
 * Feeds a batch of events (one frame's worth of bus traffic) into the
 * engine and returns the beats it STARTED (at most one per call — the queue
 * only advances when the runtime reports a beat finished). Mutates `state`.
 */
export function feedStoryEvents(
  state: StoryEngineState,
  beats: readonly StoryBeat[],
  events: readonly StoryEngineEvent[],
  nowS: number,
): StartedStoryBeat[] {
  const started: StartedStoryBeat[] = [];
  for (const event of events) {
    if (event.kind === 'zone-exited') continue;
    for (const beat of beats) {
      const matches =
        event.kind === 'zone-entered'
          ? beat.trigger.kind === 'zone' && beat.trigger.volumeId === event.volumeId
          : beat.trigger.kind === 'event' && beat.trigger.eventId === event.eventId;
      if (!matches) continue;
      if (!isBeatEligible(state, beat, nowS)) continue;
      const startedBeat = startOrEnqueue(state, beat);
      // A unique beat is marked fired at START: re-entry while it is still
      // playing/queued must never schedule a second run (RF-094).
      if (beat.unique && !state.firedUniques.includes(beat.id)) {
        state.firedUniques.push(beat.id);
      }
      if (startedBeat) started.push(startedBeat);
    }
  }
  return started;
}

/**
 * Reports the currently playing beat as finished (completed or skipped —
 * both release the queue identically: no beat blocks control beyond its
 * lines, SPEC 10 §1.1). Applies the repeatable cooldown and starts the next
 * queued beat, if any. Returns the beat that just started, or `null`.
 */
export function finishStoryBeat(
  state: StoryEngineState,
  beats: readonly StoryBeat[],
  beatId: string,
  nowS: number,
): StartedStoryBeat | null {
  if (state.playing !== beatId) return null;
  const finished = beats.find((beat) => beat.id === beatId);
  if (finished && !finished.unique) {
    // Repeatable reload (SPEC 10 §6): re-armed at finish, not at trigger.
    state.cooldownReadyAtS[finished.id] = nowS + (finished.cooldownS ?? 0);
  }
  state.playing = null;
  const nextId = state.queue.shift() ?? null;
  if (nextId !== null) {
    state.playing = nextId;
    // NOTE: eligibility was checked when the beat was queued; cooldowns that
    // expire while queued only delay the NEXT trigger, never drop the beat.
  }
  const next = beats.find((beat) => beat.id === nextId);
  return next ? { beatId: next.id, channel: next.channel, lines: [...next.lines] } : null;
}

// ---------------------------------------------------------------------------
// Data validation (dev guard: every line must be a catalog key, RF-109)
// ---------------------------------------------------------------------------

/**
 * Returns the ids of beats whose line keys are not in the catalog (or in the
 * provided key set — useful in tests with fixture dictionaries).
 */
export function findInvalidStoryBeats(
  beats: readonly StoryBeat[],
  isKnownKey: (key: string) => boolean = isTranslationKey,
): string[] {
  const invalid: string[] = [];
  for (const beat of beats) {
    if (beat.lines.some((line) => !isKnownKey(line)) && !invalid.includes(beat.id)) {
      invalid.push(beat.id);
    }
  }
  return invalid;
}
