import { create } from 'zustand';
import { gameEvents } from '../events';
import {
  createStoryEngineState,
  feedStoryEvents,
  finishStoryBeat,
  type StartedStoryBeat,
  type StoryBeat,
  type StoryEngineEvent,
  type StoryEngineState,
} from '../systems/story';
import { useSaveStore } from './saveStore';

/**
 * Narrative runtime conductor (SPEC 10 §6, issue #41 parts 2–3): the thin
 * bridge between the pure story engine (`core/systems/story.ts`) and the
 * bus. It owns the engine state, feeds it the gameplay signals it maps from
 * bus events (`trigger:entered`, `level:completed`,
 * `balance:decision-confirmed`), and announces every beat transition on the
 * bus so the subtitle layer (`ui/Subtitles.tsx`) stays bus-only — the UI
 * never touches the engine, it just calls `advanceStoryBeat()` when a line
 * finishes or the player skips (completed OR skipped release the queue
 * identically, SPEC 10 §1.1).
 *
 * The engine state is deliberately NOT reactive: nothing renders from it —
 * consumers learn about beats through `story:beat-started` /
 * `story:beat-completed` only. Unique-beat latches mirror into
 * `saveStore.markStoryBeatFired` at START (RF-094: persisted debounce).
 */

interface StoryRuntimeState {
  /** Level whose beat registry is loaded (`null` = nothing fires). */
  levelId: string | null;
  /**
   * Declares the active level's beat registry and re-seeds the engine from
   * the persistent save (`storyBeatsFired`). Called by level composition;
   * with `null` the runtime idles (nothing fires between levels).
   */
  setStoryLevel: (levelId: string | null, beats: readonly StoryBeat[]) => void;
  /**
   * Finishes the beat currently playing (completed or skipped — same queue
   * release) and emits `story:beat-completed`, plus `story:beat-started`
   * for the next queued beat, if any. Called by the subtitle layer when its
   * last line ends or the player presses interact.
   */
  advanceStoryBeat: () => void;
}

/** Non-reactive engine state (nothing renders from it — see module doc). */
let engine: StoryEngineState = createStoryEngineState();
/** Beat registry of the active level (data, not state). */
let beats: StoryBeat[] = [];

/** Monotonic clock in seconds for debounce/cooldown math. */
function nowS(): number {
  return performance.now() / 1000;
}

/** Announces a started beat on the bus and latches uniques into the save. */
function announceStarted(started: StartedStoryBeat): void {
  const beat = beats.find((entry) => entry.id === started.beatId);
  if (beat?.unique) useSaveStore.getState().markStoryBeatFired(beat.id);
  gameEvents.emit('story:beat-started', {
    beatId: started.beatId,
    channel: started.channel,
    lines: started.lines,
  });
}

/** Feeds one mapped bus event into the engine, announcing what it starts. */
function feedEvent(event: StoryEngineEvent): void {
  for (const started of feedStoryEvents(engine, beats, [event], nowS())) {
    announceStarted(started);
  }
}

export const useStoryStore = create<StoryRuntimeState>()((set) => ({
  levelId: null,

  setStoryLevel: (levelId, nextBeats) => {
    // Fresh engine seeded from the persistent save (RF-094: unique beats
    // fired in previous sessions never replay); re-set with the same id is
    // idempotent-safe (level remounts after death rebuild the registry).
    engine = createStoryEngineState({
      levelId,
      firedUniques: useSaveStore.getState().storyBeatsFired,
    });
    beats = [...nextBeats];
    set({ levelId });
  },

  advanceStoryBeat: () => {
    const finishedId = engine.playing;
    if (finishedId === null) return;
    const next = finishStoryBeat(engine, beats, finishedId, nowS());
    gameEvents.emit('story:beat-completed', { beatId: finishedId });
    if (next) announceStarted(next);
  },
}));

// ---------------------------------------------------------------------------
// Bus wiring (store → engine; results go back out on the bus)
// ---------------------------------------------------------------------------

gameEvents.on('trigger:entered', ({ id }) => {
  feedEvent({ kind: 'zone-entered', volumeId: id });
});

// Accepted for symmetry; the engine ignores exits (edge-triggered zones).
gameEvents.on('trigger:exited', ({ id }) => {
  feedEvent({ kind: 'zone-exited', volumeId: id });
});

gameEvents.on('level:completed', ({ levelId }) => {
  feedEvent({ kind: 'gameplay', eventId: `level:completed:${levelId}` });
});

// Puzzle latches (E09b part 6): `saveStore.markPuzzleSolved` announces each
// solve ONCE on the bus; the conductor maps it to the engine's gameplay id
// `puzzle:<puzzleId>` (SPEC 10 §6 trigger convention — e.g. `puzzle:PUZ-01-C`
// fires Vance's N1 substation beat).
gameEvents.on('puzzle:solved', ({ puzzleId }) => {
  feedEvent({ kind: 'gameplay', eventId: `puzzle:${puzzleId}` });
});

gameEvents.on('balance:decision-confirmed', () => {
  feedEvent({ kind: 'gameplay', eventId: 'balance:decision-confirmed' });
});

// Boss beats (E17 part 2, SPEC 10 §3 N8 row): `bossStore` announces phase
// transitions and the Armonía Cero victory on the bus; the conductor maps
// them to the engine's gameplay convention (`boss:phase-changed:<next>` /
// `boss:defeated`) so N8's closure beats fire at the scripted moments.
gameEvents.on('boss:phase-changed', ({ next }) => {
  feedEvent({ kind: 'gameplay', eventId: `boss:phase-changed:${next}` });
});

gameEvents.on('boss:defeated', () => {
  feedEvent({ kind: 'gameplay', eventId: 'boss:defeated' });
});

// Slot-upgrade interlude (RF-088, issue #41 part 5): the conductor
// (`interludeStore`) registers the Confitería beat via `setStoryLevel`
// right before emitting this trigger, so it goes through the REAL engine
// path (queue, unique latch, subtitles, murmur) like any other beat.
gameEvents.on('interlude:beat-trigger', ({ beatId }) => {
  feedEvent({ kind: 'gameplay', eventId: `interlude:beat-trigger:${beatId}` });
});
