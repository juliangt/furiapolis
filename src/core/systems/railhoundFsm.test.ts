import { describe, expect, it } from 'vitest';
import {
  createDivertedRailHoundFsmState,
  createRailHoundFsmState,
  mountsDiverted,
  RAILHOUND_DIVERT_PUZZLE_ID,
  resolveRailhoundClip,
  stepRailHoundFsm,
} from './railhoundFsm';
import { RAILHOUND_FSM_CONFIG } from '../config';

describe('mountsDiverted (RF-087 restore gate, issue #135)', () => {
  it('restores diverted only with a dead track AND the diversion latch solved', () => {
    expect(mountsDiverted(true, [RAILHOUND_DIVERT_PUZZLE_ID])).toBe(true);
  });

  it('switch-less hounds always mount fresh (N3 real threat, N4 interior)', () => {
    // The latch is solved but there is no dead track to restore onto.
    expect(mountsDiverted(false, [RAILHOUND_DIVERT_PUZZLE_ID])).toBe(false);
    expect(mountsDiverted(false, [])).toBe(false);
  });

  it('an unsolved latch mounts fresh even with a dead track', () => {
    expect(mountsDiverted(true, [])).toBe(false);
    expect(mountsDiverted(true, ['PUZ-03-A', 'PUZ-03-B'])).toBe(false);
  });

  it('the latch id is N3 PUZ-03-D (the diversion IS the puzzle solve)', () => {
    expect(RAILHOUND_DIVERT_PUZZLE_ID).toBe('PUZ-03-D');
  });
});

describe('railhoundFsm (SPEC 07 §2, E11 part 8)', () => {
  it('fresh patrol cruises at 8 m/s', () => {
    expect(createRailHoundFsmState().state).toBe('patrol');
    expect(createRailHoundFsmState().cruiseSpeedMps).toBe(8);
  });

  it('a brake edge enters braking, then stalled after the brake phase', () => {
    const s0 = createRailHoundFsmState();
    const s1 = stepRailHoundFsm(s0, { brakeEdge: true, divertEdge: false }, 0.016);
    expect(s1.state).toBe('braking');
    // The brake phase lasts brakeDurationS before the hard stop.
    const s2 = stepRailHoundFsm(s1, { brakeEdge: false, divertEdge: false }, 0.4);
    expect(s2.state).toBe('braking');
    const s3 = stepRailHoundFsm(s2, { brakeEdge: false, divertEdge: false }, 0.5);
    expect(s3.state).toBe('stalled');
    expect(s3.stateTimeS).toBe(0);
  });

  it('stalls for 12 s, then resumes patrol at 2 m/s (cautious restart)', () => {
    let s = stepRailHoundFsm(
      { state: 'braking', stateTimeS: RAILHOUND_FSM_CONFIG.brakeDurationS, cruiseSpeedMps: 8 },
      { brakeEdge: false, divertEdge: false },
      0.016,
    );
    expect(s.state).toBe('stalled');
    // Just under the stall window: still stalled.
    s = stepRailHoundFsm(s, { brakeEdge: false, divertEdge: false }, 11.9);
    expect(s.state).toBe('stalled');
    // Crossing 12 s of stall → patrol resumes at the resume speed.
    s = stepRailHoundFsm(s, { brakeEdge: false, divertEdge: false }, 0.2);
    expect(s.state).toBe('patrol');
    expect(s.cruiseSpeedMps).toBe(2);
  });

  it('a brake edge outside patrol does nothing (already braking/stalled)', () => {
    const braking = { state: 'braking' as const, stateTimeS: 0.2, cruiseSpeedMps: 8 };
    expect(
      stepRailHoundFsm(braking, { brakeEdge: true, divertEdge: false }, 0.016).state,
    ).toBe('braking');
  });

  it('the switch diversion is terminal and outranks every other edge', () => {
    for (const from of [
      createRailHoundFsmState(),
      { state: 'braking' as const, stateTimeS: 0, cruiseSpeedMps: 8 },
      { state: 'stalled' as const, stateTimeS: 3, cruiseSpeedMps: 8 },
    ]) {
      const diverted = stepRailHoundFsm(from, { brakeEdge: true, divertEdge: true }, 0.016);
      expect(diverted.state).toBe('diverted');
      // Terminal: time passes, nothing leaves diverted.
      const later = stepRailHoundFsm(diverted, { brakeEdge: false, divertEdge: false }, 60);
      expect(later.state).toBe('diverted');
    }
  });

  it('a save-restored mount starts diverted with full cruise (RF-087)', () => {
    const restored = createDivertedRailHoundFsmState();
    expect(restored.state).toBe('diverted');
    expect(restored.cruiseSpeedMps).toBe(RAILHOUND_FSM_CONFIG.patrolSpeedMps);
  });

  it('maps states to clips: run (speed-scaled) / brake once / stalled loop', () => {
    expect(resolveRailhoundClip(createRailHoundFsmState())).toMatchObject({ clip: 'run', mode: 'loop', speed: 1 });
    expect(
      resolveRailhoundClip({ state: 'patrol', stateTimeS: 0, cruiseSpeedMps: 2 }),
    ).toMatchObject({ clip: 'run', speed: 0.25 }); // visible slow gait after a stall
    expect(
      resolveRailhoundClip({ state: 'braking', stateTimeS: 0, cruiseSpeedMps: 8 }),
    ).toMatchObject({ clip: 'brake', mode: 'once' });
    expect(
      resolveRailhoundClip({ state: 'stalled', stateTimeS: 0, cruiseSpeedMps: 8 }),
    ).toMatchObject({ clip: 'stalled', mode: 'loop' });
    expect(
      resolveRailhoundClip({ state: 'diverted', stateTimeS: 0, cruiseSpeedMps: 8 }),
    ).toMatchObject({ clip: 'run', mode: 'loop' });
  });
});
