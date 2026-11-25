import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '../events';
import { createSlots, classifyBand } from '../systems/frequency';
import { useBalanceStore } from './balanceStore';
import { attachCheckpointCapture, useCheckpointStore } from './checkpointStore';
import { useHarmonyStore } from './harmonyStore';
import { useSaveStore } from './saveStore';
import { useToolStore } from './toolStore';

// Capture wiring is idempotent and module-scoped: attach once for the file.
attachCheckpointCapture();

/**
 * Reset every store the checkpoint snapshot touches. localStorage is not
 * available in all CI sandboxes; the puzzles registry lives in saveStore
 * state, which we set directly instead of loading a save.
 */
function resetStores() {
  useToolStore.setState({
    slots: createSlots(3),
    activeSlotIndex: 0,
    capture: { active: false, progress: 0, sourceId: null },
    pulseCharge: { active: false, progress: 0, sourceId: null },
    checkpoint: null,
  });
  useHarmonyStore.getState().restore();
  useSaveStore.setState({ puzzlesSolved: [] });
  useCheckpointStore.setState({ snapshot: null });
}

const BASELINE_POSITION = { x: 3, y: 0, z: -2 };

function fillActiveSlot(hz: number) {
  const band = classifyBand(hz);
  if (!band) throw new Error(`hz ${hz} out of band`);
  useToolStore.getState().commitCaptureToActiveSlot({
    emitterId: 'test',
    sample: { hz, phase: 1, band, sourceId: 'test' },
  });
}

function captureBaseline() {
  useCheckpointStore.getState().capture({
    levelId: 'test-level',
    stationId: 'st-test-01',
    position: BASELINE_POSITION,
    yaw: 0.5,
  });
}

describe('checkpointStore (E05 part 7)', () => {
  beforeEach(resetStores);

  it('starts with no snapshot', () => {
    expect(useCheckpointStore.getState().snapshot).toBeNull();
  });

  it('captures transform, full-stability harmony, slots and puzzle flags', () => {
    fillActiveSlot(45);
    useSaveStore.setState({ puzzlesSolved: ['pz-1'] });
    useToolStore.getState().setActiveSlot(0);
    captureBaseline();

    const snap = useCheckpointStore.getState().snapshot!;
    expect(snap.levelId).toBe('test-level');
    expect(snap.stationId).toBe('st-test-01');
    expect(snap.position).toEqual(BASELINE_POSITION);
    expect(snap.yaw).toBe(0.5);
    expect(snap.harmony).toBe(100);
    expect(snap.slots[0].kind).toBe('filled');
    expect(snap.activeSlotIndex).toBe(0);
    expect(snap.puzzlesSolved).toEqual(['pz-1']);
  });

  it('snapshot is isolated: later slot mutations do not leak into it', () => {
    captureBaseline();
    fillActiveSlot(92);
    const snap = useCheckpointStore.getState().snapshot!;
    expect(snap.slots[0].kind).not.toBe('filled');
  });

  it('applyForRespawn restores slots, active slot and clears channeling', () => {
    fillActiveSlot(18.5);
    useToolStore.getState().setActiveSlot(0);
    captureBaseline();
    // Damage the session: fill another slot, select it, start a capture.
    fillActiveSlot(45);
    useToolStore.getState().setActiveSlot(0);
    useToolStore.getState().startCapture('em.test');
    useHarmonyStore.getState().setStability(12, 'test');

    useCheckpointStore.getState().applyForRespawn(true);

    const tool = useToolStore.getState();
    expect(tool.slots[0].kind).toBe('filled');
    if (tool.slots[0].kind === 'filled') expect(tool.slots[0].sample.hz).toBe(18.5);
    expect(tool.activeSlotIndex).toBe(0);
    expect(tool.capture.active).toBe(false);
    // Stability restored to 100 when asked (desync death).
    expect(useHarmonyStore.getState().stability).toBe(100);
    expect(useHarmonyStore.getState().desynced).toBe(false);
  });

  it('falls (restoreHarmony=false) restore slots but never Stability (RF-004)', () => {
    captureBaseline();
    useHarmonyStore.getState().setStability(40, 'test');

    useCheckpointStore.getState().applyForRespawn(false);

    expect(useHarmonyStore.getState().stability).toBe(40);
  });

  it('balance decisions survive a respawn (RF-044: dying never reverts them)', () => {
    captureBaseline();
    // Confirm a balance decision AFTER the checkpoint: it must survive.
    useBalanceStore.getState().confirmDecision('cristal', 'test-level');
    const afterDecision = useBalanceStore.getState().decisions;

    useCheckpointStore.getState().applyForRespawn(true);

    expect(useBalanceStore.getState().decisions).toEqual(afterDecision);
    expect(useBalanceStore.getState().decisions.length).toBe(1);
  });

  it('falls back to the tool store baseline checkpoint when no snapshot exists', () => {
    useToolStore.setState({ checkpoint: { slots: createSlots(1), activeSlotIndex: 0 } });
    fillActiveSlot(45);
    useHarmonyStore.getState().setStability(5, 'test');

    useCheckpointStore.getState().applyForRespawn(true);

    expect(useToolStore.getState().slots[0].kind).not.toBe('filled');
    expect(useHarmonyStore.getState().stability).toBe(100);
  });
});

// ---------------------------------------------------------------------------
// attachCheckpointCapture (issue #35): the balance confirmation checkpoint
// (no `origin`) must still capture the in-memory respawn snapshot, resolved
// from the level config's spawn baseline (SPEC 05 §4.1).
// ---------------------------------------------------------------------------

describe('attachCheckpointCapture', () => {
  beforeEach(() => {
    resetStores();
    useBalanceStore.getState().reset();
  });

  it('captures the respawn snapshot at the level spawn for a balance checkpoint (no origin)', () => {
    fillActiveSlot(45);
    useBalanceStore.getState().confirmDecision('cristal', 'level-01');

    const snap = useCheckpointStore.getState().snapshot!;
    // E10: decision 1 shapes level-02 (in the manifest), so the respawn
    // snapshot is captured at the NEXT level's spawn baseline.
    expect(snap.levelId).toBe('level-02');
    expect(snap.stationId).toBe('st-n2-01');
    // level-02 spawn baseline: (203, 9) XZ, yaw 0 (levels.config.ts).
    expect(snap.position).toEqual({ x: 203, y: 0, z: 9 });
    expect(snap.yaw).toBe(0);
    expect(snap.harmony).toBe(100);
    expect(snap.slots[0].kind).toBe('filled');
  });

  it('keeps the station origin when the request carries one (calibration path)', () => {
    gameEvents.emit('checkpoint:requested', {
      stationId: 'st-n1-02',
      levelId: 'level-01',
      origin: { x: 1, y: 2, z: 3 },
    });

    const snap = useCheckpointStore.getState().snapshot!;
    expect(snap.stationId).toBe('st-n1-02');
    expect(snap.position).toEqual({ x: 1, y: 2, z: 3 });
    expect(snap.yaw).toBe(0);
  });

  it('skips requests with no sane target level (past the manifest end)', () => {
    // Past the manifest end: the balance checkpoint cannot resolve any
    // target (`stationId: null`) → the capture must not produce a snapshot
    // from an unsane request. Decisions 1..7 resolve against manifest
    // levels 2..8 (E16: decision 7 now legitimately targets level-08); the
    // EIGHTH decision is past the end.
    const requested = vi.fn();
    gameEvents.on('checkpoint:requested', requested);
    try {
      useBalanceStore.getState().confirmDecision('cristal', 'level-01');
      useBalanceStore.getState().confirmDecision('hierro', 'level-02');
      useBalanceStore.getState().confirmDecision('hierro', 'level-03');
      expect((requested.mock.calls.at(-1)?.[0] as { stationId: string }).stationId).toBe('st-n4-01');
      useBalanceStore.getState().confirmDecision('hierro', 'level-04');
      expect((requested.mock.calls.at(-1)?.[0] as { stationId: string }).stationId).toBe('st-n5-01');
      useBalanceStore.getState().confirmDecision('hierro', 'level-05');
      expect((requested.mock.calls.at(-1)?.[0] as { stationId: string }).stationId).toBe('st-n6-01');
      useBalanceStore.getState().confirmDecision('hierro', 'level-06');
      expect((requested.mock.calls.at(-1)?.[0] as { stationId: string }).stationId).toBe('st-n7-01');
      useBalanceStore.getState().confirmDecision('hierro', 'level-07');
      expect((requested.mock.calls.at(-1)?.[0] as { stationId: string }).stationId).toBe('st-n8-01');
      // Past the end AND an unknown current level: no sane target at all
      // (the fallback resolves against the valve's own level id).
      useBalanceStore.getState().confirmDecision('hierro', 'unknown-level');
      const last = requested.mock.calls.at(-1)?.[0] as { stationId: string | null };
      expect(last.stationId).toBeNull();
    } finally {
      gameEvents.off('checkpoint:requested', requested);
    }
  });
});
