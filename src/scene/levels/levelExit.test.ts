import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '@/core/events';
import { useCampaignStore } from '@/core/store';
import { attachLevelExit } from './levelExit';

// ---------------------------------------------------------------------------
// LEVEL EXIT seam (issue #66 — SPEC 09 §N3–N5 "Salida: Válvula #n"): the
// decision n confirmation on the Balance valve MUST translate into
// `level:completed` so the campaign can advance past N3/N4/N5 naturally
// (before this seam only N1/N2/N6/N7 emitted the event). Headless: the
// attach seam is pure bus wiring, so the REAL translation is driven through
// the real `gameEvents` and the campaign advance follows the exact
// CampaignScene conductor path.
// ---------------------------------------------------------------------------

/** The exits under test, attached like the `LevelExitNN` components do. */
let detachers: Array<() => void> = [];

/** CampaignScene's conductor, replicated verbatim for the advance assert. */
gameEvents.on('level:completed', ({ levelId: completedId }) => {
  const advance = {
    'level-03': 'level-04',
    'level-04': 'level-05',
    'level-05': 'level-06',
  }[completedId];
  if (advance) useCampaignStore.getState().advanceTo(advance);
});

beforeEach(() => {
  useCampaignStore.setState({ levelId: 'level-03' });
  detachers = [
    attachLevelExit('level-03', 3),
    attachLevelExit('level-04', 4),
    attachLevelExit('level-05', 5),
  ];
});

afterEach(() => {
  detachers.forEach((off) => off());
});

function confirmDecision(index: number): void {
  gameEvents.emit('balance:decision-confirmed', {
    index,
    side: 'cristal',
    cristal: 1,
    hierro: 0,
  });
}

describe('attachLevelExit (issue #66)', () => {
  it.each([
    ['level-03', 3, 'level-04'],
    ['level-04', 4, 'level-05'],
    ['level-05', 5, 'level-06'],
  ])('%s: decision %i emits level:completed and the campaign advances', (levelId, decision, next) => {
    const completed = vi.fn();
    const off = gameEvents.on('level:completed', completed);

    useCampaignStore.setState({ levelId });
    confirmDecision(decision);

    expect(completed).toHaveBeenCalledTimes(1);
    expect(completed).toHaveBeenCalledWith({ levelId, nextLevelId: next });
    // The real conductor path moved the campaign to the next level.
    expect(useCampaignStore.getState().levelId).toBe(next);
    off();
  });

  it('ignores other decisions (only its own confirmation completes the level)', () => {
    const completed = vi.fn();
    const off = gameEvents.on('level:completed', completed);
    confirmDecision(1);
    confirmDecision(2);
    confirmDecision(6);
    confirmDecision(7);
    expect(completed).not.toHaveBeenCalled();
    off();
  });

  it('is one-shot per session (re-fired decision cannot re-emit)', () => {
    const completed = vi.fn();
    const off = gameEvents.on('level:completed', completed);
    confirmDecision(4);
    confirmDecision(4);
    expect(completed).toHaveBeenCalledTimes(1);
    off();
  });

  it('stops after detach (unmount scoping, mount-scoped listeners)', () => {
    detachers.forEach((off) => off());
    const completed = vi.fn();
    const off = gameEvents.on('level:completed', completed);
    confirmDecision(3);
    confirmDecision(4);
    confirmDecision(5);
    expect(completed).not.toHaveBeenCalled();
    off();
  });
});
