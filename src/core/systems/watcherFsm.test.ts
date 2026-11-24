/**
 * Pure Watcher FSM transition table tests — SPEC 07 §1 (E09 part 2,
 * issue #10). Every transition, the chase memory grace (plan part-0 finding
 * 1), the chain alert (part 4) and the clip mapping are covered here; the
 * entity only applies results.
 */
import { describe, expect, it } from 'vitest';
import { WATCHER_FSM_CONFIG } from '../config';
import {
  createWatcherFsmState,
  isWatcherAcquired,
  resolveWatcherClip,
  resetWatcherFsm,
  stepWatcherFsm,
  type WatcherFsmInputs,
  type WatcherFsmState,
} from './watcherFsm';

const LAST_SEEN = { x: 3, y: 1, z: 4 };

/** Steps the FSM from a base state with fixed inputs for N frames. */
function run(
  base: WatcherFsmState,
  inputs: WatcherFsmInputs,
  frames: number,
  dt = 0.1,
): WatcherFsmState {
  let state = base;
  for (let i = 0; i < frames; i += 1) state = stepWatcherFsm(state, inputs, dt);
  return state;
}

const IDLE: WatcherFsmInputs = { detected: false, targetVisible: false, stunned: false, chainAlerted: false };
const DETECTED: WatcherFsmInputs = { detected: true, targetVisible: true, stunned: false, chainAlerted: false };
const CHAIN: WatcherFsmInputs = { detected: false, targetVisible: false, stunned: false, chainAlerted: true };

describe('stepWatcherFsm — patrol', () => {
  it('stays in patrol without confirmed detection', () => {
    const state = run(createWatcherFsmState(), IDLE, 20);
    expect(state.state).toBe('patrol');
  });

  it('patrol → alert on confirmed detection (full three-condition model)', () => {
    const state = run(createWatcherFsmState(), DETECTED, 1);
    expect(state.state).toBe('alert');
    expect(state.stateTimeS).toBe(0);
    // Own detection → this watcher owns the shriek (E09 part 4).
    expect(state.shrieked).toBe(true);
  });

  it('ignores bare targetVisible in patrol (illumination still required)', () => {
    const state = run(createWatcherFsmState(), { ...IDLE, targetVisible: true }, 10);
    expect(state.state).toBe('patrol');
  });
});

describe('stepWatcherFsm — chain alert (E09 part 4, SPEC 07 §1)', () => {
  it('patrol → alert on the chain-alert edge, WITHOUT a shriek of its own', () => {
    const state = stepWatcherFsm(createWatcherFsmState(), CHAIN, 0.1);
    expect(state.state).toBe('alert');
    expect(state.stateTimeS).toBe(0);
    expect(state.shrieked).toBe(false);
  });

  it('chain alert is an EDGE: honored only while in patrol', () => {
    const base = run(createWatcherFsmState(), DETECTED, 1); // alert (shriek owner)
    const state = stepWatcherFsm(base, CHAIN, 0.1);
    expect(state.state).toBe('alert');
    // The existing alert is never restarted, and `shrieked` is preserved.
    expect(state.stateTimeS).toBe(base.stateTimeS + 0.1);
    expect(state.shrieked).toBe(true);
  });

  it('detection wins over a same-frame chain alert (shriek owner)', () => {
    const state = stepWatcherFsm(
      createWatcherFsmState(),
      { ...CHAIN, detected: true, targetVisible: true },
      0.1,
    );
    expect(state.state).toBe('alert');
    expect(state.shrieked).toBe(true);
  });
});

describe('stepWatcherFsm — alert', () => {
  it('alert → chase after the alert phase (0.6 s), even if vision drops', () => {
    const base = run(createWatcherFsmState(), DETECTED, 1);
    // 0.5 s: still alert. One more 0.1 s step crosses 0.6 s → chase.
    const still = run(base, IDLE, 5);
    expect(still.state).toBe('alert');
    const state = stepWatcherFsm(still, IDLE, 0.1);
    expect(state.state).toBe('chase');
  });
});

describe('stepWatcherFsm — chase memory (plan part-0 finding 1)', () => {
  const chaseBase = (): WatcherFsmState => ({
    state: 'chase',
    stateTimeS: 0,
    lostVisionS: 0,
    lastSeen: LAST_SEEN,
    shrieked: false,
  });

  it('keeps chasing through BRIEF vision dropouts (sweep flicker)', () => {
    // 2.5 s invisible (< 3 s grace), then visible again — never leaves chase.
    let state = chaseBase();
    for (let i = 0; i < 25; i += 1) state = stepWatcherFsm(state, IDLE, 0.1);
    expect(state.state).toBe('chase');
    expect(state.lostVisionS).toBeCloseTo(2.5, 5);
    state = stepWatcherFsm(state, { ...IDLE, targetVisible: true }, 0.1);
    expect(state.state).toBe('chase');
    expect(state.lostVisionS).toBe(0);
  });

  it('chase → search after the vision-lost grace (3 s continuous)', () => {
    // 2.9 s: still chasing; one more 0.1 s step crosses the 3 s grace.
    const still = run(chaseBase(), IDLE, 29);
    expect(still.state).toBe('chase');
    const state = stepWatcherFsm(still, IDLE, 0.1);
    expect(state.state).toBe('search');
    expect(state.lastSeen).toEqual(LAST_SEEN);
  });

  it('chase → search when the chase budget expires (8 s) even while visible', () => {
    const state = run(chaseBase(), { ...IDLE, targetVisible: true }, 81);
    expect(state.state).toBe('search');
  });

  it('search → chase on re-acquisition (cone + LOS, no new 0.3 s confirm)', () => {
    const searchBase: WatcherFsmState = { state: 'search', stateTimeS: 1, lostVisionS: 3, lastSeen: LAST_SEEN, shrieked: false };
    const state = run(searchBase, { ...IDLE, targetVisible: true }, 1);
    expect(state.state).toBe('chase');
    expect(state.stateTimeS).toBe(0);
  });

  it('search → patrol after the search phase, clearing the anchor', () => {
    const searchBase: WatcherFsmState = { state: 'search', stateTimeS: 0, lostVisionS: 3, lastSeen: LAST_SEEN, shrieked: false };
    const state = run(searchBase, IDLE, 61);
    expect(state.state).toBe('patrol');
    expect(state.lastSeen).toBeNull();
  });
});

describe('stepWatcherFsm — stun (SPEC 07 §0: pulse overrides everything)', () => {
  it('any state → stunned immediately on the pulse edge', () => {
    for (const from of ['patrol', 'alert', 'chase', 'search'] as const) {
      const base: WatcherFsmState = { state: from, stateTimeS: 1, lostVisionS: 0, lastSeen: LAST_SEEN, shrieked: from === 'alert' };
      const state = stepWatcherFsm(base, { ...IDLE, stunned: true }, 0.1);
      expect(state.state).toBe('stunned');
      expect(state.lastSeen).toEqual(LAST_SEEN);
      expect(state.shrieked).toBe(false);
    }
  });

  it('stunned → patrol after 5 s, timers cleared', () => {
    const base: WatcherFsmState = { state: 'stunned', stateTimeS: 0, lostVisionS: 0, lastSeen: LAST_SEEN, shrieked: false };
    const state = run(base, IDLE, 51);
    expect(state.state).toBe('patrol');
    expect(state.lastSeen).toBeNull();
    expect(state.stateTimeS).toBe(0);
  });

  it('holds stunned without a new pulse edge', () => {
    const base: WatcherFsmState = { state: 'stunned', stateTimeS: 1, lostVisionS: 0, lastSeen: null, shrieked: false };
    const state = run(base, DETECTED, 10);
    expect(state.state).toBe('stunned');
  });
});

describe('resetWatcherFsm / isWatcherAcquired', () => {
  it('reset returns to a fresh patrol state (SPEC 07 §0 respawn hook)', () => {
    const dead: WatcherFsmState = { state: 'chase', stateTimeS: 4, lostVisionS: 1, lastSeen: LAST_SEEN, shrieked: true };
    const state = resetWatcherFsm(dead);
    expect(state.state).toBe('patrol');
    expect(state.stateTimeS).toBe(0);
    expect(state.lostVisionS).toBe(0);
    expect(state.lastSeen).toBeNull();
    expect(state.shrieked).toBe(false);
  });

  it('acquired phases are alert and chase only (damage window)', () => {
    expect(isWatcherAcquired('alert')).toBe(true);
    expect(isWatcherAcquired('chase')).toBe(true);
    expect(isWatcherAcquired('patrol')).toBe(false);
    expect(isWatcherAcquired('search')).toBe(false);
    expect(isWatcherAcquired('stunned')).toBe(false);
  });
});

describe('resolveWatcherClip — mapping without dedicated chase/search clips', () => {
  it('patrol → patrol looped at 1×', () => {
    const d = resolveWatcherClip({ state: 'patrol', stateTimeS: 0, lostVisionS: 0, lastSeen: null, shrieked: false });
    expect(d).toMatchObject({ clip: 'patrol', mode: 'loop', speed: 1 });
  });

  it('alert (own detection) → shriek once (E09 part 4)', () => {
    const d = resolveWatcherClip({ state: 'alert', stateTimeS: 0, lostVisionS: 0, lastSeen: null, shrieked: true });
    expect(d).toMatchObject({ clip: 'shriek', mode: 'once' });
  });

  it('alert (chain) → alert looped', () => {
    const d = resolveWatcherClip({ state: 'alert', stateTimeS: 0, lostVisionS: 0, lastSeen: null, shrieked: false });
    expect(d).toMatchObject({ clip: 'alert', mode: 'loop' });
  });

  it('chase right after a detection alert carries the shriek tail (clip 1.2 s)', () => {
    const tail: WatcherFsmState = { state: 'chase', stateTimeS: 0, lostVisionS: 0, lastSeen: LAST_SEEN, shrieked: true };
    expect(resolveWatcherClip(tail)).toMatchObject({ clip: 'shriek', mode: 'once' });
    // Past the 0.6 s tail the fast march takes over.
    const after = resolveWatcherClip({ ...tail, stateTimeS: 0.61 });
    expect(after.clip).toBe('patrol');
    expect(after.mode).toBe('loop');
  });

  it('chase → patrol looped at the chase/patrol speed ratio', () => {
    const d = resolveWatcherClip({ state: 'chase', stateTimeS: 0, lostVisionS: 0, lastSeen: null, shrieked: false });
    expect(d.clip).toBe('patrol');
    expect(d.mode).toBe('loop');
    expect(d.speed).toBeCloseTo(WATCHER_FSM_CONFIG.chaseSpeedMps / WATCHER_FSM_CONFIG.patrolSpeedMps, 5);
  });

  it('search → alert looped slower (look-around sweep)', () => {
    const d = resolveWatcherClip({ state: 'search', stateTimeS: 0, lostVisionS: 3, lastSeen: null, shrieked: false });
    expect(d).toMatchObject({ clip: 'alert', mode: 'loop', speed: 0.75 });
  });

  it('stunned → stunned once, then recover for the stun tail', () => {
    const early = resolveWatcherClip({ state: 'stunned', stateTimeS: 0, lostVisionS: 0, lastSeen: null, shrieked: false });
    expect(early).toMatchObject({ clip: 'stunned', mode: 'once' });
    const tail = resolveWatcherClip({
      state: 'stunned',
      stateTimeS: WATCHER_FSM_CONFIG.stunDurationS - 0.5,
      lostVisionS: 0,
      lastSeen: null,
      shrieked: false,
    });
    expect(tail).toMatchObject({ clip: 'recover', mode: 'once' });
  });
});
