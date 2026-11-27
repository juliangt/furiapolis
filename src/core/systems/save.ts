/**
 * Pure save system — SPEC 02 §4 / SPEC 05 §3 (versioned save v1).
 *
 * Serialization, parsing and validation ONLY: zero store, DOM or localStorage
 * imports so every function is pure and unit-testable. The store
 * (`core/store/saveStore.ts`) owns the actual localStorage I/O and applies
 * parsed data back into the game stores.
 *
 * Storage key `furiapolis.save.v1`; schema version gate: a mismatch or a
 * corrupt payload is DISCARDED (start clean) and surfaced as a "discarded"
 * notice flag — the on-screen notice itself is E19.
 *
 * Checkpoint content per SPEC 05 §3: level, station, harmony (100 after
 * calibration), Diapasón slots, unlocks, solved puzzles, confirmed balance —
 * NEVER free player position or enemy state.
 */

import type { Band, Phase } from '../config';
import type { SlotState } from './frequency';
import { restoreBalanceDecisions } from './balance';

/** localStorage key for the versioned save (SPEC 02 §4). */
export const SAVE_STORAGE_KEY = 'furiapolis.save.v1';

/** Current schema version. Bump on any incompatible change. */
export const SAVE_SCHEMA_VERSION = 1;

const VALID_BANDS: readonly Band[] = ['baja', 'media', 'alta'];

/**
 * A saved band is valid when it names a real band OR is `null` (special
 * sample — the 0 Hz braking sample, RF-017 / SPEC 03 §1.2). Any other value
 * is corrupt; legacy fallback stays `'baja'` for non-null junk.
 */
function isValidSavedBand(band: Band | null): boolean {
  return band === null || VALID_BANDS.includes(band);
}

/** Serialized tool slot: `null` = empty or locked (unlocks are counted apart). */
export interface SavedSlot {
  hz: number;
  phase: Phase;
  /** Sample band; `null` = special sample (SPEC 03 §1.2 — 0 Hz, RF-017). */
  band: Band | null;
}

/**
 * Settings portion of the save (SPEC 02 §4). `subs` = subtitles.
 *
 * `reduceAberration` / `sensitivity` are OPTIONAL additive extensions
 * (issue #34): saves written by earlier schemaVersion-1 builds lack them and
 * load with safe defaults (see `applySettings` in `saveStore`), so the
 * schemaVersion stays 1.
 */
export interface SavedSettings {
  quality: string;
  subs: boolean;
  colorblind: boolean;
  /** Accessibility (issue #34): halve the harmony chromatic aberration. */
  reduceAberration?: boolean;
  /** Camera mouse sensitivity in rad/px (issue #34, SPEC 06 §2). */
  sensitivity?: number;
  /** Subtitle text size (RF-093, issue #20 part 4): 'small' | 'normal' | 'large'. */
  subtitleSize?: string;
  /**
   * Per-reveal-layer visibility toggles (SPEC 04 §4 — RF-022, issue #124).
   * OPTIONAL additive extension: legacy v1 saves lack it and load with every
   * layer enabled. Keys are `RevealLayerSettingId` strings, values booleans;
   * absent entries mean enabled.
   */
  revealLayers?: Record<string, boolean>;
  /**
   * Accessibility "reduce flicker" (SPEC 04 §4 — RF-106, issue #124). OPTIONAL
   * additive extension: legacy v1 saves lack it and load with `false`.
   */
  reduceFlicker?: boolean;
  /**
   * Gameplay mouse input master switch (issue #163). OPTIONAL additive
   * extension: legacy v1 saves lack it and load with `false` (the default —
   * mouse gameplay input off unless explicitly enabled).
   */
  mouseEnabled?: boolean;
  /**
   * Music layer volume 0..1 (issue #181). OPTIONAL additive extension:
   * legacy v1 saves lack it and load with the config default (0 — music
   * off). There is intentionally NO migration from older saves: before this
   * setting existed music played unconditionally, and the new default
   * (off unless the player opts in) applies instead.
   */
  musicVolume?: number;
  volumes: {
    master: number;
    ambient: number;
    mechanic: number;
    ui: number;
  };
}

/** Full save schema v1. Field order/naming is the canonical SPEC 02 §4 shape. */
export interface SaveData {
  schemaVersion: number;
  levelId: string;
  /** Station that produced the checkpoint; `null` = no checkpoint yet. */
  checkpointId: string | null;
  /** Stability at save time (100 after calibration, SPEC 05 §3). */
  harmony: number;
  slots: (SavedSlot | null)[];
  slotsUnlocked: number;
  /** Confirmed Balanza decisions in order (SPEC 05 §4.1, max 8). */
  balance: string[];
  /**
   * Solved puzzle ids AND per-step puzzle latches (E07 review): intermediate
   * steps that must persist across death/respawn (RF-087) while the owning
   * puzzle is still unsolved are stored HERE as namespaced sub-flag ids
   * (`PUZ-01-C.rx.n1.sub-1`, `PUZ-01-D.powered`) — the SPEC 02 §4 schema v1
   * shape stays EXACT (no extra fields), so saves written by earlier builds
   * of the same schemaVersion remain loadable. Consumers treat any entry as a
   * persistent latch; full puzzle solves additionally register the bare id
   * (`PUZ-01-C`), which is the only id the future puzzle system counts as
   * "solved".
   */
  puzzlesSolved: string[];
  settings: SavedSettings;
  /**
   * Unique story beats already fired (RF-094, issue #41): OPTIONAL additive
   * extension — saves written by earlier schemaVersion-1 builds lack it and
   * load with an empty registry (beats replay once; from then on they are
   * debounced again), so the schemaVersion stays 1 (SPEC 02 §4 additive
   * change rule). The narrative runtime seeds the pure story engine's fired
   * registry from this list at boot/load.
   */
  storyBeatsFired?: string[];
}

/** Why a loaded save was discarded (notice flag for the future E19 toast). */
export type SaveDiscardReason = 'corrupt' | 'version-mismatch';

export type ParseSaveResult =
  | { ok: true; data: SaveData }
  | { ok: false; reason: SaveDiscardReason };

// ---------------------------------------------------------------------------
// Build (stores → SaveData)
// ---------------------------------------------------------------------------

/** Map runtime Diapasón slots into the save shape. Locked/empty → `null`. */
export function buildSavedSlots(slots: readonly SlotState[]): (SavedSlot | null)[] {
  return slots.map((slot) =>
    slot.kind === 'filled'
      ? { hz: slot.sample.hz, phase: slot.sample.phase, band: slot.sample.band }
      : null,
  );
}

/** Count of unlocked (non-locked) slots. */
export function countUnlockedSlots(slots: readonly SlotState[]): number {
  return slots.filter((slot) => slot.kind !== 'locked').length;
}

/** Narrow a store-side quality string to the serialized shape. */
export function buildSaveSettings(settings: {
  quality: string;
  subtitles: boolean;
  colorblindMode: boolean;
  reduceAberration: boolean;
  cameraSensitivity: number;
  subtitleSize: string;
  revealLayers: Record<string, boolean>;
  reduceFlicker: boolean;
  mouseEnabled: boolean;
  musicVolume: number;
  audioVolumes: Record<'master' | 'ambient' | 'mechanics' | 'ui', number>;
}): SavedSettings {
  return {
    quality: settings.quality,
    subs: settings.subtitles,
    colorblind: settings.colorblindMode,
    reduceAberration: settings.reduceAberration,
    sensitivity: settings.cameraSensitivity,
    subtitleSize: settings.subtitleSize,
    revealLayers: { ...settings.revealLayers },
    reduceFlicker: settings.reduceFlicker,
    mouseEnabled: settings.mouseEnabled,
    musicVolume: settings.musicVolume,
    // Schema names the bus `mechanic`; the store/audio bus is `mechanics`.
    volumes: {
      master: settings.audioVolumes.master,
      ambient: settings.audioVolumes.ambient,
      mechanic: settings.audioVolumes.mechanics,
      ui: settings.audioVolumes.ui,
    },
  };
}

// ---------------------------------------------------------------------------
// Restore (SaveData → stores)
// ---------------------------------------------------------------------------

/**
 * Rebuild runtime slot states from the save: `slotsUnlocked` empty slots
 * first, the rest locked, then fill the saved samples back in.
 */
export function restoreSlots(
  data: Pick<SaveData, 'slots' | 'slotsUnlocked'>,
  totalSlots: number,
): SlotState[] {
  const unlocked = Math.max(0, Math.min(totalSlots, Math.floor(data.slotsUnlocked)));
  return Array.from({ length: totalSlots }, (_, i) => {
    const saved = i < unlocked ? data.slots[i] : undefined;
    if (
      saved &&
      typeof saved.hz === 'number' &&
      Number.isFinite(saved.hz) &&
      (saved.phase === 1 || saved.phase === -1)
    ) {
      return {
        kind: 'filled',
        sample: {
          hz: saved.hz,
          phase: saved.phase,
          band: isValidSavedBand(saved.band) ? saved.band : 'baja',
          sourceId: 'save',
        },
      } as SlotState;
    }
    return i < unlocked ? ({ kind: 'empty' } as SlotState) : ({ kind: 'locked' } as SlotState);
  });
}

// ---------------------------------------------------------------------------
// Serialize / parse
// ---------------------------------------------------------------------------

/** Serialize to a JSON string (may throw on cyclic input — caller wraps). */
export function serializeSave(data: SaveData): string {
  return JSON.stringify(data);
}

/**
 * Parse and validate a raw save string. Any structural problem, invalid
 * field, or `schemaVersion` mismatch discards the whole save (SPEC 02 §4:
 * incompatible versions must never be applied).
 */
export function parseSave(raw: string): ParseSaveResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'corrupt' };
  }
  const data = parsed as Partial<SaveData> | null;
  if (!isRecord(parsed) || data === null) return { ok: false, reason: 'corrupt' };
  if (data.schemaVersion !== SAVE_SCHEMA_VERSION) {
    return { ok: false, reason: 'version-mismatch' };
  }
  if (!isRecord(data.settings) || !isRecord(data.settings.volumes)) {
    return { ok: false, reason: 'corrupt' };
  }
  if (
    typeof data.levelId !== 'string' ||
    !(data.checkpointId === null || typeof data.checkpointId === 'string') ||
    !Array.isArray(data.slots) ||
    !Array.isArray(data.balance) ||
    !Array.isArray(data.puzzlesSolved) ||
    !isFiniteNumber(data.harmony) ||
    !isFiniteNumber(data.slotsUnlocked) ||
    typeof data.settings.quality !== 'string' ||
    typeof data.settings.subs !== 'boolean' ||
    typeof data.settings.colorblind !== 'boolean' ||
    // Optional additive fields (issue #34): validated ONLY when present so
    // legacy v1 saves without them still parse.
    (data.settings.reduceAberration !== undefined &&
      typeof data.settings.reduceAberration !== 'boolean') ||
    (data.settings.sensitivity !== undefined && !isFiniteNumber(data.settings.sensitivity)) ||
    (data.settings.subtitleSize !== undefined &&
      typeof data.settings.subtitleSize !== 'string') ||
    // Optional additive fields (issue #124): validated ONLY when present so
    // legacy v1 saves without them still parse. `revealLayers` entries must
    // all be booleans (a non-boolean entry = corrupt).
    (data.settings.revealLayers !== undefined &&
      (!isRecord(data.settings.revealLayers) ||
        Object.values(data.settings.revealLayers).some((v) => typeof v !== 'boolean'))) ||
    (data.settings.reduceFlicker !== undefined &&
      typeof data.settings.reduceFlicker !== 'boolean') ||
    // Optional additive field (issue #163): validated ONLY when present so
    // legacy v1 saves without it still parse.
    (data.settings.mouseEnabled !== undefined &&
      typeof data.settings.mouseEnabled !== 'boolean') ||
    // Optional additive field (issue #181): validated ONLY when present so
    // legacy v1 saves without it still parse.
    (data.settings.musicVolume !== undefined &&
      (!isFiniteNumber(data.settings.musicVolume) ||
        data.settings.musicVolume < 0 ||
        data.settings.musicVolume > 1)) ||
    // Optional additive field (RF-094, issue #41): validated ONLY when
    // present so legacy v1 saves without it still parse.
    (data.storyBeatsFired !== undefined &&
      (!Array.isArray(data.storyBeatsFired) ||
        data.storyBeatsFired.some((id) => typeof id !== 'string')))
  ) {
    return { ok: false, reason: 'corrupt' };
  }
  for (const key of ['master', 'ambient', 'mechanic', 'ui'] as const) {
    const value = data.settings.volumes[key];
    if (!isFiniteNumber(value) || value < 0 || value > 1) {
      return { ok: false, reason: 'corrupt' };
    }
  }
  for (const slot of data.slots) {
    if (slot === null) continue;
    if (!isRecord(slot) || !isFiniteNumber(slot.hz) || (slot.phase !== 1 && slot.phase !== -1) ||
      !isValidSavedBand(slot.band as Band | null)) {
      return { ok: false, reason: 'corrupt' };
    }
  }
  // Balanza registry: sides must be 'cristal' | 'hierro', max 8 (SPEC 05 §4.1).
  if (restoreBalanceDecisions(data.balance) === null) {
    return { ok: false, reason: 'corrupt' };
  }
  return { ok: true, data: parsed as unknown as SaveData };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
