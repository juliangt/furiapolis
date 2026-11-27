import { create } from 'zustand';
import { AUDIO_CONFIG, DEFAULT_QUALITY, FREQUENCY_CONFIG, PLAYER_CAMERA_CONFIG, QUALITY_CONFIG } from '../config';
import { gameEvents } from '../events';
import { buildSaveBalance, restoreBalanceDecisions } from '../systems/balance';
import { useBalanceStore } from './balanceStore';
import { useEndingStore } from './endingStore';
import { useHarmonyStore } from './harmonyStore';
import {
  SUBTITLE_SIZES,
  buildDefaultRevealLayers,
  isRevealLayerSettingId,
  useSettingsStore,
} from './settingsStore';

/** Lookup set for the valid subtitle-size ids (save-load guard). */
const SUBTITLE_SIZE_SET = new Set<string>(SUBTITLE_SIZES);
import { useToolStore } from './toolStore';
import {
  buildSaveSettings,
  buildSavedSlots,
  countUnlockedSlots,
  parseSave,
  restoreSlots,
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
  serializeSave,
  type SaveData,
  type SaveDiscardReason,
  type SavedSettings,
} from '../systems/save';

/**
 * Versioned save system v1 (SPEC 02 §4 / SPEC 05 §3, issue #6 part 5).
 *
 * The store owns the ONLY localStorage I/O in the game and the application
 * of parsed saves back into the game stores. All serialization / parsing /
 * validation lives in the pure `core/systems/save.ts`.
 *
 * Write policy (SPEC 05 §3): the full checkpoint snapshot is persisted ONLY
 * on `checkpoint:requested` (calibration; balance confirm / level complete
 * later). Settings changes persist the settings portion independently by
 * merging into the existing save — never touching checkpoint data. There is
 * NO autosave of free position/enemy state.
 *
 * Atomic write: the payload is stringified in a try/catch first; a single
 * `localStorage.setItem` then replaces the key, so a failure mid-write can
 * never leave a truncated save behind.
 */

export interface SaveCheckpointRef {
  levelId: string;
  checkpointId: string | null;
}

export interface SaveStoreState {
  /** Level + station of the last requested checkpoint (`null` before one). */
  lastCheckpoint: SaveCheckpointRef | null;
  /**
   * Notice flag: why the last boot load was discarded ('corrupt' or
   * 'version-mismatch'). Cleared on acknowledge; the on-screen notice is E19.
   */
  discardedReason: SaveDiscardReason | null;
  /**
   * Puzzle registry: solved puzzle ids (`PUZ-01-A`) PLUS namespaced per-step
   * latches (`PUZ-01-C.rx.n1.sub-1`) — one flat list, exactly the SPEC 02 §4
   * `puzzlesSolved: string[]` field. The puzzle system (later episode) counts
   * only bare puzzle ids as "solved"; sub-flag ids carry intermediate RF-087
   * state. (E07 review: no `puzzleFlags` extension — schema v1 stays frozen
   * and saves written before E07 remain loadable.)
   */
  puzzlesSolved: string[];
  /**
   * Unique story beats already fired (RF-094, issue #41): the narrative
   * runtime seeds the pure story engine's fired registry from this list at
   * boot/load, and registers a beat here the first time it fires so a unique
   * beat never replays after reload (SPEC 02 §4 additive optional field —
   * schemaVersion stays 1).
   */
  storyBeatsFired: string[];
  /**
   * Register a solved puzzle id in the registry and persist it immediately
   * (idempotent). First consumer: PUZ-01-A wagon latch (E07 part 3) — the
   * solved state must survive death/respawn (RF-087 family) and sessions.
   */
  markPuzzleSolved: (puzzleId: string) => void;
  /**
   * Register a per-step puzzle latch under its namespaced id (e.g.
   * `PUZ-01-C.rx.n1.sub-1`) and persist it immediately (idempotent). Stored
   * in `puzzlesSolved` (schema-pure sub-flag, see above). First consumer:
   * PUZ-01-C substation receiver latches (E07 part 5) — a latched receiver
   * must survive death/respawn even before the whole puzzle is solved
   * (RF-087 family).
   */
  markPuzzleFlag: (flagId: string) => void;

  /**
   * Register a unique story beat as fired (RF-094, issue #41) and persist it
   * immediately (idempotent) — same latch pattern as `markPuzzleFlag`: the
   * beat must never replay after death/respawn or a session reload.
   */
  markStoryBeatFired: (beatId: string) => void;

  /** Persist the full checkpoint snapshot under the given level/station ids. */
  requestCheckpoint: (levelId: string, checkpointId: string | null) => void;
  /**
   * Re-persist the full snapshot WITHOUT touching the checkpoint reference
   * (slot-upgrade interlude, issue #41 part 5: slots change outside a
   * calibration/decision moment and the grant must survive a reload —
   * SPEC 05 §3: slots are checkpoint content).
   */
  persistSnapshot: () => void;
  /** Persist the settings portion only, merging into the existing save. */
  saveSettingsPortion: () => void;
  /** Read + validate the save from localStorage; apply it or discard clean. */
  loadSave: () => void;
  /** Clear the discarded-notice flag (E19 will call this after showing it). */
  clearDiscarded: () => void;
  /** True when a valid save exists in localStorage. */
  hasSave: () => boolean;
  /** Remove the save from localStorage (new-game / reset paths). */
  clearSave: () => void;
}

/** Build the full snapshot from the current game stores. */
function buildSnapshot(
  checkpoint: SaveCheckpointRef | null,
  puzzlesSolved: string[],
  storyBeatsFired: string[],
): SaveData {
  const settings = useSettingsStore.getState();
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    levelId: checkpoint?.levelId ?? '',
    checkpointId: checkpoint?.checkpointId ?? null,
    harmony: useHarmonyStore.getState().stability,
    slots: buildSavedSlots(useToolStore.getState().slots),
    slotsUnlocked: countUnlockedSlots(useToolStore.getState().slots),
    balance: buildSaveBalance(useBalanceStore.getState().decisions),
    puzzlesSolved: [...puzzlesSolved],
    settings: buildSaveSettings(settings),
    storyBeatsFired: [...storyBeatsFired],
  };
}

/**
 * Atomic write: stringify first (throws stay here, storage untouched), then
 * a single setItem replaces the key.
 */
function atomicWrite(data: SaveData): boolean {
  try {
    const raw = serializeSave(data);
    localStorage.setItem(SAVE_STORAGE_KEY, raw);
    return true;
  } catch {
    // Quota errors, cyclic payloads, unavailable storage: keep the previous
    // save intact (nothing was written) and fail soft.
    return false;
  }
}

/** Read + parse the stored save. Returns `null` when absent or discarded. */
function readSave(): { data: SaveData | null; discard: SaveDiscardReason | null } {
  let raw: string | null;
  try {
    raw = localStorage.getItem(SAVE_STORAGE_KEY);
  } catch {
    return { data: null, discard: null };
  }
  if (raw === null) return { data: null, discard: null };
  const result = parseSave(raw);
  if (result.ok) return { data: result.data, discard: null };
  return { data: null, discard: result.reason };
}

/** Apply a validated save's checkpoint content back into the game stores. */
function applyCheckpoint(data: SaveData): void {
  useToolStore.setState((state) => ({
    slots: restoreSlots(data, FREQUENCY_CONFIG.slots.count),
    // Keep the mode; the checkpoint does not encode it (SPEC 05 §3).
    activeSlotIndex: state.activeSlotIndex,
    capture: { active: false, progress: 0, sourceId: null },
    pulseCharge: { active: false, progress: 0, sourceId: null },
  }));
  // Calibration checkpoints always carry full Stability (SPEC 05 §3).
  useHarmonyStore.getState().restore();
}

/** Apply a validated save's settings portion into the settings store. */
function applySettings(settings: SavedSettings): void {
  const store = useSettingsStore.getState();
  // The validator only checks `typeof === 'string'`, so a corrupt/tampered
  // save can carry an unknown quality id — guard against feeding it into
  // `QUALITY_CONFIG` lookups (undefined preset = black screen at boot).
  const quality = settings.quality in QUALITY_CONFIG
    ? (settings.quality as Parameters<typeof store.setQuality>[0])
    : DEFAULT_QUALITY;
  store.setQuality(quality);
  store.setSubtitles(settings.subs);
  store.setColorblindMode(settings.colorblind);
  // Optional additive fields (issue #34): legacy schemaVersion-1 saves lack
  // them — fall back to the config/store defaults.
  store.setReduceAberration(settings.reduceAberration ?? false);
  store.setCameraSensitivity(settings.sensitivity ?? PLAYER_CAMERA_CONFIG.sensitivity);
  // Optional additive field (issue #20 part 4): legacy v1 saves lack it.
  // The validator only checks `typeof === 'string'`, so guard unknown ids
  // (same pattern as the quality guard above).
  store.setSubtitleSize(
    settings.subtitleSize !== undefined &&
    SUBTITLE_SIZE_SET.has(settings.subtitleSize)
      ? (settings.subtitleSize as Parameters<typeof store.setSubtitleSize>[0])
      : 'normal',
  );
  // Optional additive fields (issue #124, SPEC 04 §4 — RF-022/RF-106):
  // legacy v1 saves lack them — fall back to every layer enabled / off.
  const revealLayers = buildDefaultRevealLayers();
  if (settings.revealLayers) {
    for (const [key, value] of Object.entries(settings.revealLayers)) {
      if (isRevealLayerSettingId(key)) revealLayers[key] = value;
    }
  }
  store.setRevealLayers(revealLayers);
  store.setReduceFlicker(settings.reduceFlicker ?? false);
  // Optional additive field (issue #163): legacy v1 saves lack it — the
  // default (mouse gameplay input off) applies.
  store.setMouseEnabled(settings.mouseEnabled ?? false);
  // Optional additive field (issue #181): legacy v1 saves lack it — music
  // stays at the config default (0, off) unless the save carries a value.
  store.setMusicVolume(settings.musicVolume ?? AUDIO_CONFIG.musicVolumeDefault);
  store.setAudioVolume('master', settings.volumes.master);
  store.setAudioVolume('ambient', settings.volumes.ambient);
  store.setAudioVolume('mechanics', settings.volumes.mechanic);
  store.setAudioVolume('ui', settings.volumes.ui);
}

export const useSaveStore = create<SaveStoreState>()((set, get) => ({
  lastCheckpoint: null,
  discardedReason: null,
  puzzlesSolved: [],
  storyBeatsFired: [],

  markPuzzleSolved: (puzzleId) => {
    const puzzles = get().puzzlesSolved;
    if (puzzles.includes(puzzleId)) return;
    set({ puzzlesSolved: [...puzzles, puzzleId] });
    // Persist right away so the latch survives death/respawn and sessions.
    atomicWrite(buildSnapshot(get().lastCheckpoint, get().puzzlesSolved, get().storyBeatsFired));
    // Announce the latch on the bus ONCE (E09b part 6): the narrative
    // conductor maps it to `puzzle:<puzzleId>` (SPEC 10 §6 trigger
    // convention) so event-trigger beats can fire on puzzle solves.
    gameEvents.emit('puzzle:solved', { puzzleId });
  },

  markPuzzleFlag: (flagId) => {
    const puzzles = get().puzzlesSolved;
    if (puzzles.includes(flagId)) return;
    set({ puzzlesSolved: [...puzzles, flagId] });
    // Persist right away: a mid-puzzle death must keep the step latches.
    atomicWrite(buildSnapshot(get().lastCheckpoint, get().puzzlesSolved, get().storyBeatsFired));
  },

  markStoryBeatFired: (beatId) => {
    const fired = get().storyBeatsFired;
    if (fired.includes(beatId)) return;
    set({ storyBeatsFired: [...fired, beatId] });
    // Persist right away: a unique beat must never replay after death or a
    // session reload (RF-094, issue #41).
    atomicWrite(buildSnapshot(get().lastCheckpoint, get().puzzlesSolved, get().storyBeatsFired));
  },

  requestCheckpoint: (levelId, checkpointId) => {
    const checkpoint = { levelId, checkpointId };
    set({ lastCheckpoint: checkpoint });
    atomicWrite(buildSnapshot(checkpoint, get().puzzlesSolved, get().storyBeatsFired));
  },

  persistSnapshot: () => {
    atomicWrite(buildSnapshot(get().lastCheckpoint, get().puzzlesSolved, get().storyBeatsFired));
  },

  saveSettingsPortion: () => {
    // Merge the new settings into whatever is already persisted so the
    // checkpoint content is untouched by a settings-only change.
    const { data } = readSave();
    if (!data) {
      // No checkpoint yet: write a minimal save carrying settings only
      // (empty level/station). A later checkpoint overwrites levelId.
      atomicWrite(buildSnapshot(get().lastCheckpoint, get().puzzlesSolved, get().storyBeatsFired));
      return;
    }
    const settings = buildSaveSettings(useSettingsStore.getState());
    atomicWrite({ ...data, settings });
  },

  loadSave: () => {
    const { data, discard } = readSave();
    if (discard) {
      // Corrupt or version-mismatched: discard and start clean (SPEC 02 §4),
      // exposing the notice flag + bus event (on-screen notice is E19).
      set({ discardedReason: discard });
      gameEvents.emit('save:discarded', { reason: discard });
      return;
    }
    if (!data) return; // No save: fresh start.
    // Optional additive field (RF-094, issue #41): legacy v1 saves lack it.
    set({ puzzlesSolved: [...data.puzzlesSolved], storyBeatsFired: [...(data.storyBeatsFired ?? [])] });
    // Balance decisions are checkpoint content (SPEC 05 §3): RF-044 keeps
    // them across death — restoring the save restores them verbatim.
    const balance = restoreBalanceDecisions(data.balance);
    if (balance !== null) {
      useBalanceStore.getState().restore(balance);
    }
    // The checkpoint reference is restored EVEN when `checkpointId` is null:
    // a level-entry save written by `advanceTo` (SPEC 05 §4.1 — the valve
    // checkpoint points at the NEXT level's entry, spawn baseline) must boot
    // into that level on reload, not fall back to N1 (issue #15 integration).
    set({ lastCheckpoint: { levelId: data.levelId, checkpointId: data.checkpointId } });
    applyCheckpoint(data);
    applySettings(data.settings);
  },

  clearDiscarded: () => set({ discardedReason: null }),

  hasSave: () => {
    try {
      return localStorage.getItem(SAVE_STORAGE_KEY) !== null;
    } catch {
      return false;
    }
  },

  clearSave: () => {
    try {
      localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // Storage unavailable: nothing to clean.
    }
    set({ lastCheckpoint: null, puzzlesSolved: [], storyBeatsFired: [] });
    useBalanceStore.getState().reset();
    // E17 part 3: clear the ending-flow latch too (issue #18).
    useEndingStore.getState().reset();
  },
}));

let persistenceAttached = false;

/**
 * Wire the write policy: checkpoints on `checkpoint:requested`, settings
 * portion on any settings change. Idempotent — safe to call from the app
 * entry even under React StrictMode double-mounts.
 */
export function attachSavePersistence(): void {
  if (persistenceAttached) return;
  persistenceAttached = true;
  gameEvents.on('checkpoint:requested', ({ stationId, levelId }) => {
    useSaveStore.getState().requestCheckpoint(levelId, stationId);
  });
  useSettingsStore.subscribe(() => {
    useSaveStore.getState().saveSettingsPortion();
  });
}
