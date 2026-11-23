import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FREQUENCY_CONFIG } from '../config';
import { useGameStore, useHarmonyStore, useToolStore } from '../store';
import {
  advanceGame,
  gameNowMs,
  getGameDelta,
  resetGameClock,
  resetGameClockEnvironment,
  setGameClockEnvironment,
  type GameClockEnvironment,
} from './gameClock';

/** Environment stub: fully controlled paused/hidden flags (no DOM). */
function stubEnvironment(overrides: Partial<GameClockEnvironment> = {}): {
  setPaused: (paused: boolean) => void;
  setHidden: (hidden: boolean) => void;
} {
  let paused = false;
  let hidden = false;
  setGameClockEnvironment({
    isPaused: () => paused,
    isDocumentHidden: () => hidden,
    ...overrides,
  });
  return {
    setPaused: (value) => {
      paused = value;
    },
    setHidden: (value) => {
      hidden = value;
    },
  };
}

describe('gameClock (RF-137)', () => {
  beforeEach(() => {
    resetGameClock();
    resetGameClockEnvironment();
    useGameStore.setState({ phase: 'playing' });
  });

  afterEach(() => {
    resetGameClockEnvironment();
  });

  it('clamps the raw delta to GAME_CLOCK_CONFIG.maxDeltaS', () => {
    stubEnvironment();
    expect(advanceGame(0.5)).toBe(0.1);
    expect(advanceGame(0.016)).toBeCloseTo(0.016);
    // Negative raw deltas (clock hiccups) never integrate backwards.
    expect(advanceGame(-0.02)).toBe(0);
  });

  it('accumulates gameNowMs only from clamped game deltas', () => {
    stubEnvironment();
    advanceGame(0.5); // clamped to 0.1 s → +100 ms
    advanceGame(0.025); // +25 ms
    expect(gameNowMs()).toBe(125);
    expect(getGameDelta()).toBeCloseTo(0.025);
  });

  it('returns delta 0 and freezes gameNowMs while paused (store phase)', () => {
    // DEFAULT environment (reads gameStore): the pause branch is the store's.
    advanceGame(0.1);
    const frozen = gameNowMs();
    useGameStore.getState().setPhase('paused');
    expect(advanceGame(0.1)).toBe(0);
    expect(gameNowMs()).toBe(frozen);
    expect(getGameDelta()).toBe(0);
    useGameStore.getState().setPhase('playing');
    expect(advanceGame(0.1)).toBe(0.1);
  });

  it('returns delta 0 while the (injected) document is hidden', () => {
    const env = stubEnvironment();
    advanceGame(0.1);
    const frozen = gameNowMs();
    env.setHidden(true);
    expect(advanceGame(0.1)).toBe(0);
    expect(gameNowMs()).toBe(frozen);
  });

  it('resetGameClock zeroes the accumulated time and delta', () => {
    stubEnvironment();
    advanceGame(0.1);
    advanceGame(0.1);
    resetGameClock();
    expect(gameNowMs()).toBe(0);
    expect(getGameDelta()).toBe(0);
  });

  it('drives the Diapasón lock: it expires on game time and survives a pause', () => {
    // DEFAULT environment: pause goes through gameStore, exactly like the
    // GameClockDriver + HUD/Esc toggles in the real frame loop.
    const durationMs = FREQUENCY_CONFIG.lock.duration * 1000;
    useToolStore.getState().lockTool(gameNowMs());

    // Almost the whole lock duration elapses (each frame is clamped to 0.1 s,
    // like the real loop after a stall).
    for (let i = 0; i < (durationMs - 100) / 100; i++) advanceGame(0.1);
    expect(useToolStore.getState().lock.locked).toBe(true);

    // …then the game pauses: frames keep coming but time does not advance,
    // so the lock must hold (it no longer expires during a pause).
    useGameStore.getState().setPhase('paused');
    for (let i = 0; i < 10; i++) {
      advanceGame(0.1);
      useToolStore.getState().tickLock(gameNowMs());
    }
    expect(useToolStore.getState().lock.locked).toBe(true);

    // Resume and finish the duration → tickLock clears it.
    useGameStore.getState().setPhase('playing');
    advanceGame(0.1); // clamped → past the remaining 100 ms
    advanceGame(0.1);
    useToolStore.getState().tickLock(gameNowMs());
    expect(useToolStore.getState().lock).toEqual({ locked: false, lockedAt: null });
  });
});

describe('pause freeze (pure-logic integration)', () => {
  beforeEach(() => {
    resetGameClock();
    resetGameClockEnvironment();
    useGameStore.setState({ phase: 'playing' });
  });

  afterEach(() => {
    resetGameClockEnvironment();
  });

  it('a harmony accumulator fed the paused delta stays constant', () => {
    // DEFAULT environment: the pause is gameStore-driven, as in the real loop.
    // DamageVolumeCoordinator's contract: stability erodes while a source is
    // active, using the game delta each frame.
    useHarmonyStore.setState({ stability: 80 });
    const tick = () =>
      useHarmonyStore.getState().tickHarmony({
        deltaS: getGameDelta(),
        sources: ['steam-jet'],
      });

    useGameStore.getState().setPhase('paused');
    for (let i = 0; i < 30; i++) {
      advanceGame(0.016); // frames keep rendering while paused…
      tick(); // …but the game delta is 0, so no damage accrues.
    }
    expect(useHarmonyStore.getState().stability).toBe(80);

    useGameStore.getState().setPhase('playing');
    advanceGame(0.1);
    tick();
    expect(useHarmonyStore.getState().stability).toBeLessThan(80);
  });
});
