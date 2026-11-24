import { create } from 'zustand';
import type { CameraModeId } from '../config/camera.config';
import { gameEvents } from '../events';
import { expandUnlockedSlots } from '../systems/frequency';
import {
  findSlotUpgradeInterlude,
  interludeStoryBeat,
  isInterludeBeat,
  type SlotUpgradeInterlude,
} from '../systems/interlude';
import { useCampaignStore } from './campaignStore';
import { useSaveStore } from './saveStore';
import { useSettingsStore } from './settingsStore';
import { useStoryStore } from './storyStore';
import { useToolStore } from './toolStore';

/**
 * Slot-upgrade interlude conductor (RF-088 / SPEC 10 §3, issue #41 part 5).
 *
 * Trigger: a Balanza decision confirmed at a level whose registry entry
 * declares an interlude (`core/systems/interlude.ts` data — end of N2 and
 * N5 in the full campaign; since E10 part 5 the N1 demo entry is gone and
 * the N2 entry is the real one: decision 2 → 2 slots, SPEC 09/03). Flow:
 *
 * 1. Switch to the scripted `confiteria` camera mode (CameraRig consumes
 *    it from settings — the previous mode is restored on finish; the
 *    camera mode is NOT a persisted setting).
 * 2. Register the beat through `storyStore.setStoryLevel` and fire it via
 *    bus `interlude:beat-trigger` → real engine path: queue, unique latch
 *    (persisted debbounce), Subtitles and the Clara murmur all run for
 *    free. Skippable with interact, exactly like any other line.
 * 3. Grant the slots BEFORE the beat starts (absolute count, content
 *    preserved) and persist the snapshot immediately — dying mid-line can
 *    never lose the grant, and the unique latch keeps it from replaying.
 * 4. On `story:beat-completed` of the interlude beat (completed OR
 *    skipped): restore the camera, close the card, emit `interlude:finished`.
 *
 * The card overlay (`ui/InterludeOverlay.tsx`) reads this store's reactive
 * `active` state; everything else moves on the bus (ui/ ↔ scene/ never
 * import each other).
 */

/** Reactive state the card overlay subscribes to (nothing per-frame). */
export interface ActiveInterlude {
  beatId: string;
  /** 1-based slot numbers newly unlocked by this interlude (e.g. [2, 3]). */
  grantedSlots: number[];
}

interface InterludeStoreState {
  /** Currently playing interlude (`null` = none). */
  active: ActiveInterlude | null;
}

export const useInterludeStore = create<InterludeStoreState>()(() => ({
  active: null,
}));

/** Camera mode used while the interlude plays (declared in CAMERA_CONFIG). */
const INTERLUDE_CAMERA_MODE: CameraModeId = 'confiteria';

/** Previous unlocked count → the 1-based slot numbers a grant hands out. */
function grantedSlotNumbers(previousUnlocked: number, targetUnlocked: number): number[] {
  const granted: number[] = [];
  for (let slot = previousUnlocked; slot < targetUnlocked; slot += 1) granted.push(slot + 1);
  return granted;
}

function startInterlude(interlude: SlotUpgradeInterlude): void {
  // Idempotency gates: the campaign replays decisions only through fresh
  // sessions, but a latched unique beat (persisted) or an already-satisfied
  // count (restored save) must never re-grant.
  const tool = useToolStore.getState();
  const unlockedNow = tool.slots.filter((slot) => slot.kind !== 'locked').length;
  if (unlockedNow >= interlude.unlockedSlots) return;
  if (useSaveStore.getState().storyBeatsFired.includes(interlude.beatId)) return;

  // Grant FIRST (absolute target; locked slots become empty, captured
  // content untouched), then persist right away so a death mid-line keeps
  // the slots (SPEC 05 §3: slots are checkpoint content). Normally the
  // decision already persisted a checkpoint (balanceStore) — we only
  // refresh the snapshot. Without ANY checkpoint yet, write one under a
  // synthetic station id: `loadSave` only applies checkpoint content when
  // `checkpointId` is non-null, and SPEC 05 §4.1 says it must never be null.
  const slots = expandUnlockedSlots(tool.slots, interlude.unlockedSlots);
  if (slots !== tool.slots) useToolStore.setState({ slots });
  const save = useSaveStore.getState();
  if (save.lastCheckpoint === null) {
    save.requestCheckpoint(interlude.levelId, `interlude:${interlude.beatId}`);
  } else {
    save.persistSnapshot();
  }

  // Scripted camera (settings-owned, not persisted): CameraRig remounts on
  // the mode change and drives the Confitería drift. The previous mode was
  // captured by the decision listener (`previousMode`).
  useSettingsStore.getState().setCameraModeId(INTERLUDE_CAMERA_MODE);

  useInterludeStore.setState({
    active: {
      beatId: interlude.beatId,
      grantedSlots: grantedSlotNumbers(unlockedNow, interlude.unlockedSlots),
    },
  });

  // Fire the beat through the REAL story machinery: register it as the
  // level's beat registry, then trigger it on the bus (storyStore maps the
  // event into the engine → `story:beat-started` → subtitles + murmur).
  // Re-registering resets the engine queue; at a decision moment no level
  // beat should be playing (level composition merges its own beats in
  // part 6 of issue #41 — documented merge point).
  useStoryStore.getState().setStoryLevel(interlude.levelId, [interludeStoryBeat(interlude)]);
  gameEvents.emit('interlude:beat-trigger', { beatId: interlude.beatId });
  gameEvents.emit('interlude:started', {
    beatId: interlude.beatId,
    unlockedSlots: interlude.unlockedSlots,
  });
}

function finishInterlude(beatId: string): void {
  if (!isInterludeBeat(beatId)) return;
  const previous = useInterludeStore.getState().active;
  if (previous === null || previous.beatId !== beatId) return;
  // Restore the player's camera (captured at start).
  const settings = useSettingsStore.getState();
  if (settings.cameraModeId === INTERLUDE_CAMERA_MODE) {
    settings.setCameraModeId(previousMode ?? CAMERA_MODE_DEFAULT);
  }
  useInterludeStore.setState({ active: null });
  gameEvents.emit('interlude:finished', { beatId });
}

/** Camera mode captured at start (module-scope: data, not reactive state). */
let previousMode: CameraModeId | null = null;
const CAMERA_MODE_DEFAULT: CameraModeId = 'orbit-player';

// ---------------------------------------------------------------------------
// Bus wiring (store → engine/UI; results come back on the bus)
// ---------------------------------------------------------------------------

let interludeAttached = false;

/**
 * Wire the interlude to the bus. Idempotent — safe to call from the app
 * entry even under React StrictMode double-mounts.
 */
export function attachInterlude(): void {
  if (interludeAttached) return;
  interludeAttached = true;

  gameEvents.on('balance:decision-confirmed', ({ index }) => {
    // The decision closes the level that opened the valve; campaignStore
    // owns the currently composed level id.
    const interlude = findSlotUpgradeInterlude(useCampaignStore.getState().levelId, index);
    if (interlude === null) return;
    previousMode = useSettingsStore.getState().cameraModeId;
    startInterlude(interlude);
  });

  // Completed OR skipped — the subtitle layer releases the queue the same
  // way for both (SPEC 10 §1.1); either closes the interlude.
  gameEvents.on('story:beat-completed', ({ beatId }) => {
    finishInterlude(beatId);
  });
}
