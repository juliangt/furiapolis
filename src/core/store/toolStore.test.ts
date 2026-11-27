import { beforeEach, describe, expect, it } from 'vitest';
import { FREQUENCY_CONFIG } from '../config';
import { createCapture, type FrequencySample, type SlotState } from '../systems/frequency';
import { useToolStore, type ToolState } from './toolStore';

// The store is a global singleton: reset it before every test.
beforeEach(() => {
  useToolStore.setState({
    slots: [{ kind: 'empty' }, { kind: 'locked' }, { kind: 'locked' }],
    activeSlotIndex: 0,
    mode: 'absorb',
    lock: { locked: false, lockedAt: null },
    capture: { active: false, progress: 0, sourceId: null },
    checkpoint: null,
  });
});

const sample = (hz: number, band: FrequencySample['band'], phase: 1 | -1 = 1): FrequencySample => ({
  hz,
  phase,
  band,
  sourceId: `emitter-${hz}`,
});

const fillSlot = (index: number, s: FrequencySample): void => {
  useToolStore.setState((state) => {
    const slots = [...state.slots];
    slots[index] = { kind: 'filled', sample: s };
    return { slots };
  });
};

const activeSample = (): FrequencySample => {
  const slot = selectActiveSlot(useToolStore.getState());
  if (slot.kind !== 'filled') throw new Error('active slot is not filled');
  return slot.sample;
};

const selectActiveSlot = (state: ToolState): SlotState => state.slots[state.activeSlotIndex];

const emitter = (baseHz = 18.5) => ({
  def: { id: 'em-1', role: 'emisor' as const, baseHz },
  active: true,
});

// ---------------------------------------------------------------------------
// Slot round-trips: create / fill / overwrite / lock (SPEC 03 §2)
// ---------------------------------------------------------------------------

describe('slot round-trips (SPEC 03 §2)', () => {
  it('starts with slot 0 unlocked and empty, 1 and 2 locked', () => {
    const state = useToolStore.getState();
    expect(state.slots).toEqual([{ kind: 'empty' }, { kind: 'locked' }, { kind: 'locked' }]);
    expect(state.activeSlotIndex).toBe(0);
  });

  it('commitCaptureToActiveSlot fills the active slot and clears the capture', () => {
    useToolStore.getState().startCapture('em-1');
    useToolStore.getState().updateCaptureProgress(0.5);
    useToolStore.getState().commitCaptureToActiveSlot(createCapture(emitter(30)));

    expect(activeSample()).toEqual({ hz: 30, phase: 1, band: 'media', sourceId: 'em-1' });
    expect(useToolStore.getState().capture).toEqual({
      active: false,
      progress: 0,
      sourceId: null,
    });
  });

  it('with all slots filled, absorb overwrites only the ACTIVE slot', () => {
    fillSlot(0, sample(18.5, 'baja'));
    fillSlot(1, sample(45, 'media'));
    fillSlot(2, sample(95, 'alta'));
    useToolStore.setState({ activeSlotIndex: 1 });

    useToolStore.getState().commitCaptureToActiveSlot(createCapture(emitter(80)));

    expect(activeSample().hz).toBe(80);
    expect(useToolStore.getState().slots[0]).toEqual({ kind: 'filled', sample: sample(18.5, 'baja') });
    expect(useToolStore.getState().slots[2]).toEqual({ kind: 'filled', sample: sample(95, 'alta') });
  });

  it('committing into a locked active slot is a no-op', () => {
    useToolStore.setState({ activeSlotIndex: 2 }); // locked
    useToolStore.getState().commitCaptureToActiveSlot(createCapture(emitter()));

    expect(useToolStore.getState().slots[2]).toEqual({ kind: 'locked' });
  });
});

// ---------------------------------------------------------------------------
// Mode switching (SPEC 03 §3)
// ---------------------------------------------------------------------------

describe('mode switching', () => {
  it('defaults to absorb mode', () => {
    expect(useToolStore.getState().mode).toBe('absorb');
  });

  it('switches between the four modes', () => {
    const { setMode } = useToolStore.getState();
    setMode('inject');
    expect(useToolStore.getState().mode).toBe('inject');
    setMode('invert');
    expect(useToolStore.getState().mode).toBe('invert');
    setMode('pulse');
    expect(useToolStore.getState().mode).toBe('pulse');
    setMode('absorb');
    expect(useToolStore.getState().mode).toBe('absorb');
  });
});

// ---------------------------------------------------------------------------
// Active-slot constraints (SPEC 03 §2)
// ---------------------------------------------------------------------------

describe('active slot constraints', () => {
  it('cannot activate a locked slot', () => {
    expect(useToolStore.getState().setActiveSlot(1)).toBe(false);
    expect(useToolStore.getState().activeSlotIndex).toBe(0);
  });

  it('activates any unlocked slot and rejects out-of-range indices', () => {
    useToolStore.setState({ slots: [{ kind: 'empty' }, { kind: 'empty' }, { kind: 'locked' }] });
    expect(useToolStore.getState().setActiveSlot(1)).toBe(true);
    expect(useToolStore.getState().activeSlotIndex).toBe(1);
    expect(useToolStore.getState().setActiveSlot(2)).toBe(false);
    expect(useToolStore.getState().setActiveSlot(-1)).toBe(false);
    expect(useToolStore.getState().setActiveSlot(3)).toBe(false);
  });

  it('activating the already-active slot is valid without mutation', () => {
    expect(useToolStore.getState().setActiveSlot(0)).toBe(true);
    expect(useToolStore.getState().activeSlotIndex).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Shriek lock with injected time (SPEC 03 §3.2, 5 s per config)
// ---------------------------------------------------------------------------

describe('shriek lock (injectable time)', () => {
  const durationMs = FREQUENCY_CONFIG.lock.duration * 1000;

  it('isLocked is true while within the duration, false after', () => {
    useToolStore.getState().lockTool(1000);
    expect(useToolStore.getState().isLocked(1000)).toBe(true);
    expect(useToolStore.getState().isLocked(1000 + durationMs - 1)).toBe(true);
    expect(useToolStore.getState().isLocked(1000 + durationMs)).toBe(false);
  });

  it('tickLock clears the lock once the duration has elapsed', () => {
    useToolStore.getState().lockTool(0);
    useToolStore.getState().tickLock(durationMs - 1);
    expect(useToolStore.getState().lock.locked).toBe(true);
    useToolStore.getState().tickLock(durationMs);
    expect(useToolStore.getState().lock).toEqual({ locked: false, lockedAt: null });
  });

  it('tickLock is a no-op when unlocked', () => {
    useToolStore.getState().tickLock(99999);
    expect(useToolStore.getState().lock.locked).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Invert phase toggle (SPEC 03 §3.3)
// ---------------------------------------------------------------------------

describe('invertActivePhase', () => {
  it('toggles the active sample phase 1 ↔ -1, twice returns to original', () => {
    fillSlot(0, sample(18.5, 'baja'));
    const original = activeSample();

    useToolStore.getState().invertActivePhase();
    expect(activeSample()).toEqual({ ...original, phase: -1 });

    useToolStore.getState().invertActivePhase();
    expect(activeSample()).toEqual(original);
  });

  it('is a no-op on an empty active slot', () => {
    useToolStore.getState().invertActivePhase();
    expect(useToolStore.getState().slots[0]).toEqual({ kind: 'empty' });
  });

  it('only affects the active slot', () => {
    fillSlot(0, sample(18.5, 'baja'));
    fillSlot(1, sample(45, 'media'));
    useToolStore.setState({ activeSlotIndex: 1 });

    useToolStore.getState().invertActivePhase();

    expect(useToolStore.getState().slots[0]).toEqual({ kind: 'filled', sample: sample(18.5, 'baja') });
    expect(activeSample().phase).toBe(-1);
  });
});

// ---------------------------------------------------------------------------
// Discard sample (SPEC 03 §2.1, RF-058)
// ---------------------------------------------------------------------------

describe('discardActiveSlot (SPEC 03 §2.1 / RF-058)', () => {
  it('empties the active filled slot, discarding the sample', () => {
    fillSlot(0, sample(18.5, 'baja'));
    expect(useToolStore.getState().discardActiveSlot()).toBe(true);
    expect(useToolStore.getState().slots[0]).toEqual({ kind: 'empty' });
  });

  it('is a no-op on an empty active slot', () => {
    expect(useToolStore.getState().discardActiveSlot()).toBe(false);
    expect(useToolStore.getState().slots[0]).toEqual({ kind: 'empty' });
  });

  it('is a no-op on a locked active slot', () => {
    useToolStore.setState({ activeSlotIndex: 1 }); // locked in the base state
    expect(useToolStore.getState().discardActiveSlot()).toBe(false);
    expect(useToolStore.getState().slots[1]).toEqual({ kind: 'locked' });
  });

  it('only affects the active slot', () => {
    fillSlot(0, sample(18.5, 'baja'));
    fillSlot(1, sample(45, 'media'));
    useToolStore.setState({ activeSlotIndex: 1 });

    useToolStore.getState().discardActiveSlot();

    expect(useToolStore.getState().slots[0]).toEqual({ kind: 'filled', sample: sample(18.5, 'baja') });
    expect(useToolStore.getState().slots[1]).toEqual({ kind: 'empty' });
  });
});

// ---------------------------------------------------------------------------
// Capture progress / cancel (data for Part 5 channeling)
// ---------------------------------------------------------------------------

describe('capture channeling state', () => {
  it('startCapture resets progress and tracks the source', () => {
    useToolStore.getState().startCapture('em-9');
    expect(useToolStore.getState().capture).toEqual({
      active: true,
      progress: 0,
      sourceId: 'em-9',
    });
  });

  it('updateCaptureProgress writes per-frame progress', () => {
    useToolStore.getState().startCapture('em-9');
    useToolStore.getState().updateCaptureProgress(0.75);
    expect(useToolStore.getState().capture.progress).toBe(0.75);
  });

  it('updateCaptureProgress is a no-op when no capture is active', () => {
    useToolStore.getState().updateCaptureProgress(0.75);
    expect(useToolStore.getState().capture).toEqual({
      active: false,
      progress: 0,
      sourceId: null,
    });
  });

  it('cancelCapture clears the capture without touching slots', () => {
    fillSlot(0, sample(18.5, 'baja'));
    useToolStore.getState().startCapture('em-9');
    useToolStore.getState().cancelCapture();

    expect(useToolStore.getState().capture.active).toBe(false);
    expect(useToolStore.getState().slots[0]).toEqual({ kind: 'filled', sample: sample(18.5, 'baja') });
  });
});

// ---------------------------------------------------------------------------
// Inject cast feedback state (issue #182)
// ---------------------------------------------------------------------------

describe('injectCast feedback state (issue #182)', () => {
  beforeEach(() => useToolStore.getState().clearInjectCast());

  it('beginInjectCast activates at progress 0 and tracks the receiver', () => {
    useToolStore.getState().beginInjectCast('rx-1');
    expect(useToolStore.getState().injectCast).toEqual({
      active: true,
      progress: 0,
      sourceId: 'rx-1',
    });
  });

  it('updateInjectCastProgress writes per-frame progress while casting', () => {
    useToolStore.getState().beginInjectCast('rx-1');
    useToolStore.getState().updateInjectCastProgress(0.5);
    expect(useToolStore.getState().injectCast.progress).toBe(0.5);
  });

  it('updateInjectCastProgress is a no-op when no cast is active', () => {
    useToolStore.getState().updateInjectCastProgress(0.5);
    expect(useToolStore.getState().injectCast).toEqual({
      active: false,
      progress: 0,
      sourceId: null,
    });
  });

  it('clearInjectCast resets to idle after completion or cancellation', () => {
    useToolStore.getState().beginInjectCast('rx-1');
    useToolStore.getState().updateInjectCastProgress(0.9);
    useToolStore.getState().clearInjectCast();
    expect(useToolStore.getState().injectCast).toEqual({
      active: false,
      progress: 0,
      sourceId: null,
    });
  });

  it('checkpoint restore clears an in-flight inject cast', () => {
    useToolStore.getState().saveCheckpoint();
    useToolStore.getState().beginInjectCast('rx-1');
    useToolStore.getState().restoreCheckpoint();
    expect(useToolStore.getState().injectCast.active).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Checkpoint restore (death/respawn, SPEC 03 §7 case 5)
// ---------------------------------------------------------------------------

describe('checkpoint restore (SPEC 03 §7 case 5)', () => {
  it('saveCheckpoint snapshots slots + active slot; restore brings them back', () => {
    fillSlot(0, sample(18.5, 'baja'));
    useToolStore.getState().saveCheckpoint();

    // Mutate everything after the checkpoint: overwrite slot 0, unlock slot 1.
    useToolStore.getState().commitCaptureToActiveSlot(createCapture(emitter(80)));
    useToolStore.setState((state) => {
      const slots = [...state.slots];
      slots[1] = { kind: 'empty' };
      return { slots };
    });
    useToolStore.setState({ activeSlotIndex: 1 });

    useToolStore.getState().restoreCheckpoint();

    expect(useToolStore.getState().slots).toEqual([
      { kind: 'filled', sample: sample(18.5, 'baja') },
      { kind: 'locked' },
      { kind: 'locked' },
    ]);
    expect(useToolStore.getState().activeSlotIndex).toBe(0);
  });

  it('restore clears any in-flight capture (dying mid-channel)', () => {
    fillSlot(0, sample(45, 'media'));
    useToolStore.getState().saveCheckpoint();
    useToolStore.getState().startCapture('em-1');
    useToolStore.getState().updateCaptureProgress(0.4);

    useToolStore.getState().restoreCheckpoint();

    expect(useToolStore.getState().capture).toEqual({ active: false, progress: 0, sourceId: null });
    expect(activeSample()).toEqual(sample(45, 'media'));
  });

  it('restore is a no-op without a saved checkpoint', () => {
    useToolStore.getState().restoreCheckpoint();
    expect(useToolStore.getState().checkpoint).toBeNull();
    expect(useToolStore.getState().slots[0]).toEqual({ kind: 'empty' });
  });
});

// ---------------------------------------------------------------------------
// Pulse cost via the pure system (SPEC 03 §3.4, §7 case 4)
// ---------------------------------------------------------------------------

describe('tryPulse (stability does NOT live in toolStore)', () => {
  it('pays the configured cost and returns the new stability', () => {
    const stability = 100;
    const result = useToolStore.getState().tryPulse(stability);
    expect(result).toEqual({ ok: true, stability: stability - FREQUENCY_CONFIG.pulse.cost });
  });

  it('rejects with insufficient-stability when below the cost', () => {
    const stability = FREQUENCY_CONFIG.pulse.cost - 1;
    expect(useToolStore.getState().tryPulse(stability)).toEqual({
      ok: false,
      reason: 'insufficient-stability',
      stability,
    });
  });

  it('pulse never alters slots, even with all slots filled (§7 case 4)', () => {
    fillSlot(0, sample(18.5, 'baja'));
    fillSlot(1, sample(45, 'media'));
    fillSlot(2, sample(95, 'alta'));

    useToolStore.getState().tryPulse(100);

    const { slots } = useToolStore.getState();
    expect(slots.map((s) => (s.kind === 'filled' ? s.sample.hz : s.kind))).toEqual([18.5, 45, 95]);
  });

  it('toolStore stores no stability value (it belongs to the future harmonyStore per SPEC 02)', () => {
    const state = useToolStore.getState();
    expect('stability' in state).toBe(false);
  });
});
