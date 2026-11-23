import { beforeEach, describe, expect, it } from 'vitest';
import { createSlots, classifyBand } from '../systems/frequency';
import { useBalanceStore } from './balanceStore';
import { useCheckpointStore } from './checkpointStore';
import { useHarmonyStore } from './harmonyStore';
import { useSaveStore } from './saveStore';
import { useToolStore } from './toolStore';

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
