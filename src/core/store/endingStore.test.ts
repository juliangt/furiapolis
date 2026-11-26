import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BalanceSide } from '../config';
import { gameEvents } from '../events';
import { useBalanceStore } from './balanceStore';
import { devForceEnding, useEndingStore } from './endingStore';

const c: BalanceSide = 'cristal';
const h: BalanceSide = 'hierro';
const ALL: BalanceSide[] = [c, c, c, c, h, h, h, h];

describe('endingStore', () => {
  beforeEach(() => {
    useBalanceStore.getState().reset();
    useEndingStore.getState().reset();
  });

  it('beginEnding resolves the balance sequence into a scene id and latches', () => {
    useBalanceStore.setState({ decisions: ALL });
    useEndingStore.getState().beginEnding();
    expect(useEndingStore.getState().sceneId).toBe('ending-mediador');
    // Idempotent: re-fired boss:defeated / re-entry cannot restart the flow.
    useBalanceStore.setState({ decisions: [c, c, c, c, c, h, h, h] });
    useEndingStore.getState().beginEnding();
    expect(useEndingStore.getState().sceneId).toBe('ending-mediador');
  });

  it('does not start with fewer than 8 decisions', () => {
    useBalanceStore.setState({ decisions: ALL.slice(0, 7) });
    useEndingStore.getState().beginEnding();
    expect(useEndingStore.getState().sceneId).toBeNull();
  });

  it('suppressing the ending with 7 decisions is NEVER silent: explicit DEV error, no event (issue #112)', () => {
    const started: unknown[] = [];
    const offStarted = gameEvents.on('ending:started', (payload) => started.push(payload));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    useBalanceStore.setState({ decisions: ALL.slice(0, 7) });
    useEndingStore.getState().beginEnding();
    offStarted();
    expect(useEndingStore.getState().sceneId).toBeNull();
    expect(started).toEqual([]);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy.mock.calls[0][0]).toContain('7/8');
    errorSpy.mockRestore();
  });

  it('selects the majority ending per RF-043 and reset clears the latch', () => {
    useBalanceStore.setState({ decisions: [h, h, h, h, h, c, c, c] });
    useEndingStore.getState().beginEnding();
    expect(useEndingStore.getState().sceneId).toBe('ending-subsuelo-hierro');
    useEndingStore.getState().reset();
    expect(useEndingStore.getState().sceneId).toBeNull();
  });

  it('markSceneFinished fires the Part-5 seam once (E17 part 4)', () => {
    const finished: string[] = [];
    gameEvents.on('ending:scene-finished', ({ sceneId }) => finished.push(sceneId));
    // No-op before a scene is selected.
    useEndingStore.getState().markSceneFinished();
    expect(finished).toEqual([]);
    useBalanceStore.setState({ decisions: ALL });
    useEndingStore.getState().beginEnding();
    useEndingStore.getState().markSceneFinished();
    expect(finished).toEqual(['ending-mediador']);
    expect(useEndingStore.getState().sceneFinished).toBe(true);
    // Idempotent: a re-fired timer cannot double-fire the seam.
    useEndingStore.getState().markSceneFinished();
    expect(finished).toEqual(['ending-mediador']);
  });

  it('title window toggles and beginEnding resets the playback flags', () => {
    useBalanceStore.setState({ decisions: ALL });
    useEndingStore.getState().beginEnding();
    useEndingStore.getState().setTitleVisible(true);
    expect(useEndingStore.getState().titleVisible).toBe(true);
    useEndingStore.getState().beginEnding(); // latched — flags untouched
    expect(useEndingStore.getState().titleVisible).toBe(true);
    useEndingStore.getState().reset();
    expect(useEndingStore.getState().titleVisible).toBe(false);
    expect(useEndingStore.getState().sceneFinished).toBe(false);
  });

  // E17 part 5 (issue #18): the dev shortcut seeds a sequence that RESOLVES
  // to the requested scene so the summary screen has its 8 rows. In vitest
  // `import.meta.env.DEV` is true, so the helper is active here.
  it('devForceEnding seeds 8 decisions resolving to the requested scene', () => {
    devForceEnding('ending-subsuelo-hierro');
    expect(useBalanceStore.getState().decisions).toHaveLength(8);
    // The seeded sequence re-resolves to the same scene through RF-043.
    expect(useBalanceStore.getState().getEnding()).toBe('subsuelo-hierro');
    expect(useEndingStore.getState().sceneId).toBe('ending-subsuelo-hierro');
  });

  it('devForceEnding keeps an existing 8-decision run untouched', () => {
    useBalanceStore.setState({ decisions: ALL });
    devForceEnding('ending-mediador');
    expect(useBalanceStore.getState().decisions).toEqual(ALL);
  });

  // E17 part 6 QA (issue #18): a leftover 8-decision run that resolves to a
  // DIFFERENT scene (e.g. restored from a previous dev session's save) must
  // be reseeded — otherwise the forced sceneId and the summary rows disagree.
  it('devForceEnding reseeds a matching 8-decision sequence when the run resolves elsewhere', () => {
    useBalanceStore.setState({ decisions: ALL }); // 4/4 → mediador
    devForceEnding('ending-torre-cristal');
    expect(useBalanceStore.getState().getEnding()).toBe('torre-cristal');
    expect(useEndingStore.getState().sceneId).toBe('ending-torre-cristal');
  });
});
