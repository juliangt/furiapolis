import { beforeEach, describe, expect, it } from 'vitest';
import { FREQUENCY_CONFIG } from '../config';
import { gameEvents } from '../events';
import { useHarmonyStore } from './harmonyStore';
import { selectActiveSlot, useToolStore } from './toolStore';
import type { FrequencySample } from '../systems/frequency';

// The stores are global singletons: reset them before every test.
beforeEach(() => {
  useToolStore.setState({
    slots: [{ kind: 'empty' }, { kind: 'locked' }, { kind: 'locked' }],
    activeSlotIndex: 0,
    mode: 'absorb',
    lock: { locked: false, lockedAt: null },
    capture: { active: false, progress: 0, sourceId: null },
    pulseCharge: { active: false, progress: 0, sourceId: null },
    checkpoint: null,
  });
  useHarmonyStore.setState({ stability: 100 });
});

const sample = (phase: 1 | -1 = 1): FrequencySample => ({
  hz: 18.5,
  phase,
  band: 'baja',
  sourceId: 'em-1',
});

const fillActiveSlot = (phase: 1 | -1 = 1): void => {
  useToolStore.setState((state) => {
    const slots = [...state.slots];
    slots[state.activeSlotIndex] = { kind: 'filled', sample: sample(phase) };
    return { slots };
  });
};

/** Collect payloads of one event into an array; returns the array + unsubscribe. */
function record<K extends Parameters<typeof gameEvents.on>[0]>(event: K) {
  const payloads: unknown[] = [];
  const off = gameEvents.on(event, (payload) => payloads.push(payload));
  return { payloads, off };
}

// ---------------------------------------------------------------------------
// Invert mode event flow (SPEC 03 §3.3, RF-017…018)
// ---------------------------------------------------------------------------

describe('invert event flow (SPEC 03 §3.3)', () => {
  it('toggles the active sample phase and emits tool:invert-toggled', () => {
    fillActiveSlot(1);
    const invert = record('tool:invert-toggled');

    useToolStore.getState().invertActivePhase();
    let slotAfter = selectActiveSlot(useToolStore.getState());
    expect(slotAfter).toEqual({ kind: 'filled', sample: sample(-1) });
    useToolStore.getState().invertActivePhase();
    slotAfter = selectActiveSlot(useToolStore.getState());
    expect(slotAfter).toEqual({ kind: 'filled', sample: sample(1) });

    expect(invert.payloads).toEqual([
      { slotIndex: 0, phase: -1 },
      { slotIndex: 0, phase: 1 },
    ]);
    invert.off();
  });

  it('is a no-op (no event) when the active slot is empty', () => {
    const invert = record('tool:invert-toggled');
    useToolStore.getState().invertActivePhase();
    expect(invert.payloads).toEqual([]);
    invert.off();
  });
});

// ---------------------------------------------------------------------------
// Discard flow (SPEC 03 §2.1, RF-058)
// ---------------------------------------------------------------------------

describe('discard event flow (SPEC 03 §2.1 / RF-058)', () => {
  it('empties the active slot and emits tool:sample-discarded', () => {
    fillActiveSlot(1);
    const discard = record('tool:sample-discarded');

    expect(useToolStore.getState().discardActiveSlot()).toBe(true);
    expect(selectActiveSlot(useToolStore.getState())).toEqual({ kind: 'empty' });
    expect(discard.payloads).toEqual([{ slotIndex: 0 }]);
    discard.off();
  });

  it('is a no-op (no event) when the active slot is empty', () => {
    const discard = record('tool:sample-discarded');
    useToolStore.getState().discardActiveSlot();
    expect(discard.payloads).toEqual([]);
    discard.off();
  });
});

// ---------------------------------------------------------------------------
// Pulse flow (SPEC 03 §3.4, §7 case 4)
// ---------------------------------------------------------------------------

describe('pulse cost flow (SPEC 03 §3.4, §7 case 4)', () => {
  it('tryPulse pays the cost through applyPulse and harmony absorbs it', () => {
    const result = useToolStore.getState().tryPulse(100);
    expect(result).toEqual({ ok: true, stability: 100 - FREQUENCY_CONFIG.pulse.cost });
    useHarmonyStore.getState().setStability(result.stability, 'pulse');
    expect(useHarmonyStore.getState().stability).toBe(75);
  });

  it('rejects with insufficient-stability and leaves stability untouched', () => {
    const rejected = record('pulse:rejected');
    const result = useToolStore.getState().tryPulse(FREQUENCY_CONFIG.pulse.cost - 1);
    expect(result).toEqual({
      ok: false,
      reason: 'insufficient-stability',
      stability: FREQUENCY_CONFIG.pulse.cost - 1,
    });
    useHarmonyStore.getState().setStability(result.stability, 'pulse');
    expect(useHarmonyStore.getState().stability).toBe(FREQUENCY_CONFIG.pulse.cost - 1);
    // Rejection path emits no pulse:released and no stability change event.
    expect(rejected.payloads).toEqual([]);
    rejected.off();
  });

  it('§7 case 4: a pulse NEVER alters the slots, even with all three filled', () => {
    fillActiveSlot();
    useToolStore.setState({ slots: [{ kind: 'filled', sample: sample() }, { kind: 'filled', sample: sample(-1) }, { kind: 'filled', sample: sample() }] });
    const before = useToolStore.getState().slots;

    const result = useToolStore.getState().tryPulse(100);
    expect(result.ok).toBe(true);
    // applyPulse only returns stability: slots are structurally out of reach.
    expect(useToolStore.getState().slots).toEqual(before);
    expect(useToolStore.getState().slots[1]).toEqual({ kind: 'filled', sample: sample(-1) });
  });
});

// ---------------------------------------------------------------------------
// Lock / unlock emission with injected time (SPEC 03 §3.2 / §5)
// ---------------------------------------------------------------------------

describe('lock emission (SPEC 02 §2.3 tool:locked / tool:unlocked)', () => {
  it('lockTool emits tool:locked with duration and watcher-shriek reason', () => {
    const locked = record('tool:locked');
    useToolStore.getState().lockTool(1000);
    expect(locked.payloads).toEqual([
      { durationMs: FREQUENCY_CONFIG.lock.duration * 1000, reason: 'watcher-shriek' },
    ]);
    locked.off();
  });

  it('tickLock emits tool:unlocked exactly once, after the 5 s expiry', () => {
    const unlocked = record('tool:unlocked');
    const now = 50_000;
    useToolStore.getState().lockTool(now);
    // Before expiry: still locked, no event.
    useToolStore.getState().tickLock(now + FREQUENCY_CONFIG.lock.duration * 1000 - 1);
    expect(useToolStore.getState().isLocked(now + FREQUENCY_CONFIG.lock.duration * 1000 - 1)).toBe(true);
    expect(unlocked.payloads).toEqual([]);
    // At/after expiry: unlocked, single event.
    useToolStore.getState().tickLock(now + FREQUENCY_CONFIG.lock.duration * 1000);
    expect(unlocked.payloads).toEqual([{}]);
    // Idempotent: further ticks emit nothing.
    useToolStore.getState().tickLock(now + FREQUENCY_CONFIG.lock.duration * 1000 + 5000);
    expect(unlocked.payloads).toEqual([{}]);
    unlocked.off();
  });
});

// ---------------------------------------------------------------------------
// Mode / slot selection events (SPEC 02 §2.3)
// ---------------------------------------------------------------------------

describe('mode and slot events (SPEC 02 §2.3)', () => {
  it('setMode emits tool:mode-changed only on a real change', () => {
    const changed = record('tool:mode-changed');
    useToolStore.getState().setMode('absorb'); // same → no event
    useToolStore.getState().setMode('pulse');
    expect(changed.payloads).toEqual([{ mode: 'pulse' }]);
    changed.off();
  });

  it('setActiveSlot emits tool:slot-changed on change; locked slots rejected', () => {
    const changed = record('tool:slot-changed');
    expect(useToolStore.getState().setActiveSlot(1)).toBe(false); // locked
    expect(changed.payloads).toEqual([]);
    useToolStore.setState({
      slots: [{ kind: 'empty' }, { kind: 'empty' }, { kind: 'locked' }],
    });
    expect(useToolStore.getState().setActiveSlot(1)).toBe(true);
    expect(changed.payloads).toEqual([{ slot: 1 }]);
    changed.off();
  });
});
