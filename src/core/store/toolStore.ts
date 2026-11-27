import { create } from 'zustand';
import { FREQUENCY_CONFIG } from '../config';
import { gameEvents } from '../events';
import {
  commitCapture,
  createSlots,
  discardActiveSample,
  invertPhase,
  applyPulse,
  type CaptureSession,
  type PulseResult,
  type SlotState,
} from '../systems/frequency';

// ---------------------------------------------------------------------------
// Domain types (SPEC 03)
// ---------------------------------------------------------------------------

/** The four operation modes of the Diapasón (SPEC 03 §3). */
export type ToolMode = 'absorb' | 'inject' | 'invert' | 'pulse';

/**
 * Shriek lock state (SPEC 03 §3.2 `locked-diapason`). `lockedAt` is the
 * timestamp (in the injectable clock's units) when the lock was applied;
 * `null` while unlocked.
 */
export interface ToolLock {
  locked: boolean;
  lockedAt: number | null;
}

/**
 * Capture-in-progress data (SPEC 03 §3.1 channeling). Purely data-only and
 * mutated per frame via `updateCaptureProgress`: subscribers are opt-in
 * selectors, so per-frame writes cause no React churn.
 */
export interface CaptureState {
  active: boolean;
  /** 0..1 channeling progress. */
  progress: number;
  /** Emitter node id being channeled; `null` when idle. */
  sourceId: string | null;
}

/** Checkpoint snapshot of tool state (SPEC 03 §7 case 5). */
export interface ToolCheckpoint {
  slots: SlotState[];
  activeSlotIndex: number;
}

export interface ToolState {
  /** Slot states, built from `createSlots`; slot 0 starts unlocked (N1). */
  slots: SlotState[];
  activeSlotIndex: number;
  /** Current operation mode; Absorber is the default (SPEC 03 §3.1). */
  mode: ToolMode;
  /** Vigía screech lock (5 s per `FREQUENCY_CONFIG.lock.duration`). */
  lock: ToolLock;
  capture: CaptureState;
  /**
   * Inject cast-in-progress (SPEC 03 §3.2, issue #182). Same data-only /
   * per-frame-write pattern as `capture` — the reticle, HUD progress ring
   * and Kael's cast animation subscribe via opt-in selectors.
   */
  injectCast: CaptureState;
  /**
   * Pulse hold-in-progress (SPEC 03 §3.4). Data-only, mutated per frame via
   * `updatePulseProgress` — subscribers are opt-in selectors, so per-frame
   * writes cause no React churn (same pattern as `capture`).
   */
  pulseCharge: CaptureState;
  /** Last saved checkpoint; `null` until the first `saveCheckpoint`. */
  checkpoint: ToolCheckpoint | null;

  // -- Mode / slot selection ----------------------------------------------
  setMode: (mode: ToolMode) => void;
  /** Activate a slot; only unlocked (non-locked) slots are valid. */
  setActiveSlot: (index: number) => boolean;

  // -- Capture (Absorber channeling; commit path reuses the pure system) ---
  startCapture: (sourceId: string) => void;
  /** Per-frame progress write (0..1). No-op when no capture is active. */
  updateCaptureProgress: (progress: number) => void;
  cancelCapture: () => void;
  /** Commit a finished capture into the active slot via `commitCapture`. */
  commitCaptureToActiveSlot: (capture: CaptureSession) => void;

  // -- Slot content ---------------------------------------------------------
  /** Toggle the phase of the active slot's sample (SPEC 03 §3.3). */
  invertActivePhase: () => void;
  /**
   * Empty the active slot, discarding its sample (SPEC 03 §2.1 / RF-058).
   * No-op (and `false`) when the active slot is empty or locked.
   */
  discardActiveSlot: () => boolean;

  // -- Pulse charge (SPEC 03 §3.4 hold) ------------------------------------
  startPulseCharge: () => void;
  /** Per-frame progress write (0..1). No-op when no charge is active. */
  updatePulseProgress: (progress: number) => void;
  cancelPulseCharge: () => void;

  // -- Inject cast (SPEC 03 §3.2, issue #182 feedback) ---------------------
  /** Mark a cast as in-flight on `receiverId` (progress 0). */
  beginInjectCast: (receiverId: string) => void;
  /** Per-frame progress write (0..1). No-op when no cast is active. */
  updateInjectCastProgress: (progress: number) => void;
  /** Clear the cast (completed or cancelled — same idle shape either way). */
  clearInjectCast: () => void;

  // -- Shriek lock (injectable time; no real timers) -----------------------
  lockTool: (now: number) => void;
  /**
   * Advance lock expiry: clears the lock once `LOCK_CONFIG.duration` has
   * elapsed since `lockTool`. Call per frame with the current time.
   */
  tickLock: (now: number) => void;
  /** Lock check against an injected `now` (testable without timers). */
  isLocked: (now: number) => boolean;

  // -- Resonance Pulse (SPEC 03 §3.4) --------------------------------------
  /**
   * Attempt a pulse paying the Stability cost via the pure `applyPulse`.
   * NOTE: Stability does NOT live here — per SPEC 02 it belongs to the
   * (future) `harmonyStore`. This action is therefore side-effect-free: the
   * caller passes the current stability and applies the returned value to
   * the harmony store. Slots are never touched (SPEC 03 §7 case 4).
   */
  tryPulse: (stability: number) => PulseResult;

  // -- Checkpoints (death/respawn, SPEC 03 §7 case 5) ----------------------
  saveCheckpoint: () => void;
  /** Restore the last checkpoint (slots + active slot); clears the capture. */
  restoreCheckpoint: () => void;
}

/**
 * Runtime state of the Diapasón, decoupled from React (SPEC 03 §6:
 * `toolStore` ← `core/systems/frequency.ts` ← `frequency.config.ts`).
 * All slot mutations reuse the pure system's functions; components subscribe
 * via opt-in selectors. No three/React imports.
 */
export const useToolStore = create<ToolState>()((set, get) => ({
  slots: createSlots(1),
  activeSlotIndex: 0,
  mode: 'absorb',
  lock: { locked: false, lockedAt: null },
  capture: { active: false, progress: 0, sourceId: null },
  pulseCharge: { active: false, progress: 0, sourceId: null },
  injectCast: { active: false, progress: 0, sourceId: null },
  checkpoint: null,

  // -- Mode / slot selection ----------------------------------------------

  setMode: (mode) => {
    if (get().mode === mode) return;
    set({ mode });
    // SPEC 02 §2.3: mode switches travel on the bus so UI/audio react
    // without importing the store's consumers.
    gameEvents.emit('tool:mode-changed', { mode });
  },

  setActiveSlot: (index) => {
    const { slots, activeSlotIndex } = get();
    if (index < 0 || index >= slots.length) return false;
    if (slots[index].kind === 'locked') return false;
    if (index === activeSlotIndex) return true;
    set({ activeSlotIndex: index });
    gameEvents.emit('tool:slot-changed', { slot: index });
    return true;
  },

  // -- Capture -------------------------------------------------------------

  startCapture: (sourceId) =>
    set({ capture: { active: true, progress: 0, sourceId } }),

  updateCaptureProgress: (progress) => {
    if (!get().capture.active) return;
    set({ capture: { ...get().capture, progress } });
  },

  cancelCapture: () =>
    set({ capture: { active: false, progress: 0, sourceId: null } }),

  commitCaptureToActiveSlot: (capture) => {
    const { slots, activeSlotIndex } = get();
    const next = commitCapture(slots, activeSlotIndex, capture);
    // `commitCapture` returns the same array reference when the active slot
    // is locked; skip the write in that case.
    if (next !== slots) set({ slots: next });
    set({ capture: { active: false, progress: 0, sourceId: null } });
  },

  // -- Slot content ----------------------------------------------------------

  invertActivePhase: () => {
    const { slots, activeSlotIndex } = get();
    const slot = slots[activeSlotIndex];
    if (slot.kind !== 'filled') return;
    const sample = invertPhase(slot.sample);
    const next = [...slots];
    next[activeSlotIndex] = { kind: 'filled', sample };
    set({ slots: next });
    // RF-018: the HUD slot icon mirrors `phase` from the store; the event
    // feeds audio (metallic click + tone inversion) and future hooks.
    gameEvents.emit('tool:invert-toggled', { slotIndex: activeSlotIndex, phase: sample.phase });
  },

  discardActiveSlot: () => {
    const { slots, activeSlotIndex } = get();
    const next = discardActiveSample(slots, activeSlotIndex);
    // `discardActiveSample` returns the same content when the active slot is
    // not filled; skip the write and report the no-op.
    const emptied = next[activeSlotIndex] !== slots[activeSlotIndex];
    if (!emptied) return false;
    set({ slots: next });
    // RF-058 feedback: the HUD slot flashes and shows empty; the reticle
    // blinks as in inversion; the event feeds audio hooks.
    gameEvents.emit('tool:sample-discarded', { slotIndex: activeSlotIndex });
    return true;
  },

  // -- Pulse charge ------------------------------------------------------------

  startPulseCharge: () =>
    set({ pulseCharge: { active: true, progress: 0, sourceId: null } }),

  updatePulseProgress: (progress) => {
    if (!get().pulseCharge.active) return;
    set({ pulseCharge: { ...get().pulseCharge, progress } });
  },

  cancelPulseCharge: () =>
    set({ pulseCharge: { active: false, progress: 0, sourceId: null } }),

  // -- Inject cast (issue #182) ---------------------------------------------

  beginInjectCast: (receiverId) =>
    set({ injectCast: { active: true, progress: 0, sourceId: receiverId } }),

  updateInjectCastProgress: (progress) => {
    if (!get().injectCast.active) return;
    set({ injectCast: { ...get().injectCast, progress } });
  },

  clearInjectCast: () =>
    set({ injectCast: { active: false, progress: 0, sourceId: null } }),

  // -- Shriek lock -----------------------------------------------------------

  lockTool: (now) => {
    if (get().lock.locked) return;
    set({ lock: { locked: true, lockedAt: now } });
    // SPEC 02 §2.3: `tool:locked { durationMs, reason: 'watcher-shriek' }`.
    gameEvents.emit('tool:locked', {
      durationMs: FREQUENCY_CONFIG.lock.duration * 1000,
      reason: 'watcher-shriek',
    });
  },

  tickLock: (now) => {
    const { lock } = get();
    if (!lock.locked || lock.lockedAt === null) return;
    const elapsed = (now - lock.lockedAt) / 1000;
    if (elapsed >= FREQUENCY_CONFIG.lock.duration) {
      set({ lock: { locked: false, lockedAt: null } });
      gameEvents.emit('tool:unlocked', {});
    }
  },

  isLocked: (now) => {
    const { lock } = get();
    if (!lock.locked || lock.lockedAt === null) return false;
    return (now - lock.lockedAt) / 1000 < FREQUENCY_CONFIG.lock.duration;
  },

  // -- Resonance Pulse ---------------------------------------------------------

  tryPulse: (stability) => applyPulse(stability),

  // -- Checkpoints ---------------------------------------------------------

  saveCheckpoint: () => {
    const { slots, activeSlotIndex } = get();
    set({ checkpoint: { slots: [...slots], activeSlotIndex } });
  },

  restoreCheckpoint: () => {
    const { checkpoint } = get();
    if (!checkpoint) return;
    set({
      slots: [...checkpoint.slots],
      activeSlotIndex: checkpoint.activeSlotIndex,
      capture: { active: false, progress: 0, sourceId: null },
      pulseCharge: { active: false, progress: 0, sourceId: null },
      injectCast: { active: false, progress: 0, sourceId: null },
    });
  },
}));

/** Selector: the active slot state (atomic, avoids re-renders on other slots). */
export const selectActiveSlot = (state: ToolState): SlotState =>
  state.slots[state.activeSlotIndex];
