import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BossPhaseId } from '../config';
import { gameEvents } from '../events';
import { selectBossF3OverrideActive, useBossStore } from './bossStore';

function resetBoss() {
  useBossStore.getState().reset();
}

describe('bossStore (E16 part 2 — SPEC 08 §5)', () => {
  beforeEach(() => {
    resetBoss();
  });

  it('starts in phase 1 with fresh timers and no regulators', () => {
    const s = useBossStore.getState();
    expect(s.phase).toBe('phase-1');
    expect(s.checkpointPhase).toBe('phase-1');
    expect(s.regulatorsDestroyed).toBe(0);
    expect(s.defeated).toBe(false);
    expect(s.attackElapsedS['heat-wave']).toBe(0);
  });

  it('tick advances the phase clock and fires attack timers via events', () => {
    const fired: string[] = [];
    const onAttack = ({ timerId }: { timerId: string }) => fired.push(timerId);
    gameEvents.on('boss:attack-fired', onAttack);
    const s = useBossStore.getState();
    for (let i = 0; i < 12; i++) s.tick(1);
    gameEvents.off('boss:attack-fired', onAttack);
    expect(useBossStore.getState().phaseElapsedS).toBe(12);
    // Heat-wave period 6 → fires at t=6 and t=12; vapor-jets (5) at 5 and 10.
    expect(fired).toEqual(['vapor-jets', 'heat-wave', 'vapor-jets', 'heat-wave']);
  });

  it('advances F1 → F2 at the 4th regulator and resets per-phase counters', () => {
    const transitions: Array<{ previous: BossPhaseId | null; next: BossPhaseId }> = [];
    const onPhase = (p: { previous: BossPhaseId | null; next: BossPhaseId }) => transitions.push(p);
    gameEvents.on('boss:phase-changed', onPhase);
    const s = useBossStore.getState();
    s.tick(3.5);
    for (let i = 0; i < 4; i++) s.registerRegulatorDestroyed(`reg-${i}`);
    gameEvents.off('boss:phase-changed', onPhase);

    const after = useBossStore.getState();
    expect(after.phase).toBe('phase-2');
    expect(after.checkpointPhase).toBe('phase-2');
    expect(after.regulatorsDestroyed).toBe(0); // reset on entry
    expect(after.phaseElapsedS).toBe(0); // reset on entry
    expect(transitions).toEqual([{ previous: 'phase-1', next: 'phase-2' }]);
    // New phase's own timers (laser-sweep period 8 → starts at 0).
    expect(after.attackElapsedS['laser-sweep']).toBe(0);
    expect(after.attackElapsedS['heat-wave']).toBeUndefined();
  });

  it('emits regulator events with the running total and quota', () => {
    const events: Array<{ phase: string; total: number; required: number }> = [];
    const onRegulator = (p: { phase: string; total: number; required: number }) => events.push(p);
    gameEvents.on('boss:regulator-destroyed', onRegulator);
    const s = useBossStore.getState();
    s.registerRegulatorDestroyed('reg-a');
    s.registerRegulatorDestroyed('reg-b');
    gameEvents.off('boss:regulator-destroyed', onRegulator);
    expect(events).toEqual([
      { phase: 'phase-1', total: 1, required: 4 },
      { phase: 'phase-1', total: 2, required: 4 },
    ]);
  });

  it('noteCheckpointStation anchors only boss stations, monotonically', () => {
    const s = useBossStore.getState();
    s.noteCheckpointStation('st-n1-entry'); // not a boss station → ignored
    expect(s.checkpointPhase).toBe('phase-1');
    s.noteCheckpointStation('st-n8-01'); // → phase-1 anchor
    expect(s.checkpointPhase).toBe('phase-1');
    s.noteCheckpointStation('st-n8-02'); // → phase-3 anchor
    expect(useBossStore.getState().checkpointPhase).toBe('phase-3');
  });

  it('resetForAttempt keeps the reached phase and clears the phase state (RF-074)', () => {
    const s = useBossStore.getState();
    s.tick(10);
    s.registerRegulatorDestroyed('reg-a');
    s.resetForAttempt();

    const after = useBossStore.getState();
    expect(after.phase).toBe('phase-1'); // reached phase, NOT rewound/advanced
    expect(after.phaseElapsedS).toBe(0);
    expect(after.regulatorsDestroyed).toBe(0);
    expect(after.attackElapsedS['heat-wave']).toBe(0); // fresh timers
    expect(after.defeated).toBe(false);
  });

  it('a death in F2 after reaching it retries F2, never F1', () => {
    const s = useBossStore.getState();
    for (let i = 0; i < 4; i++) s.registerRegulatorDestroyed(`reg-${i}`); // → F2
    s.tick(7);
    s.resetForAttempt();
    const after = useBossStore.getState();
    expect(after.phase).toBe('phase-2');
    expect(after.checkpointPhase).toBe('phase-2');
    expect(after.phaseElapsedS).toBe(0);
    expect(after.attackElapsedS['laser-sweep']).toBe(0);
  });

  it('the session checkpoint anchor wins over the live phase on retry', () => {
    const s = useBossStore.getState();
    s.noteCheckpointStation('st-n8-02'); // reached F3 earlier this session
    // Simulate a fresh arena entry (store reset to phase 1 on level load).
    useBossStore.setState({ phase: 'phase-1', phaseElapsedS: 4 });
    s.resetForAttempt();
    expect(useBossStore.getState().phase).toBe('phase-3');
  });

  it('markDefeated latches and reset clears it back to phase 1', () => {
    const s = useBossStore.getState();
    s.markDefeated();
    expect(useBossStore.getState().defeated).toBe(true);
    useBossStore.getState().reset();
    const after = useBossStore.getState();
    expect(after.phase).toBe('phase-1');
    expect(after.defeated).toBe(false);
    expect(after.checkpointPhase).toBe('phase-1');
  });

  it('attack-timer events carry the owning phase id', () => {
    const seen: Array<{ timerId: string; phase: string }> = [];
    const onAttack = (p: { timerId: string; phase: string }) => seen.push(p);
    gameEvents.on('boss:attack-fired', onAttack);
    const s = useBossStore.getState();
    s.tick(6);
    gameEvents.off('boss:attack-fired', onAttack);
    expect(seen).toEqual([
      { timerId: 'heat-wave', phase: 'phase-1' },
      { timerId: 'vapor-jets', phase: 'phase-1' },
    ]);
  });

  it('does not re-fire an event bus listener attached twice (idempotent attach)', async () => {
    const { attachBossCheckpointSync } = await import('./bossStore');
    const spy = vi.spyOn(useBossStore.getState(), 'noteCheckpointStation');
    attachBossCheckpointSync();
    attachBossCheckpointSync();
    gameEvents.emit('checkpoint:requested', {
      levelId: 'level-08',
      stationId: 'st-n8-02',
      origin: { x: 0, y: 0, z: 0 },
    });
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('F3 override selector is active only in phase 3 and off once defeated (E16 part 6)', () => {
    const s = useBossStore.getState();
    expect(selectBossF3OverrideActive(useBossStore.getState())).toBe(false);
    // Jump through F1 → F2 via the regulator quota.
    for (let i = 0; i < 4; i++) s.registerRegulatorDestroyed(`reg-${i}`);
    expect(selectBossF3OverrideActive(useBossStore.getState())).toBe(false);
    // F2 → F3: the second quota (2 secondary regulators).
    for (let i = 0; i < 2; i++) useBossStore.getState().registerRegulatorDestroyed(`reg2-${i}`);
    expect(selectBossF3OverrideActive(useBossStore.getState())).toBe(true);
    // Armonía Cero: defeat latches the override off.
    useBossStore.getState().markDefeated();
    expect(selectBossF3OverrideActive(useBossStore.getState())).toBe(false);
    // Retry re-entry re-arms it (phase-3 attempt, defeat cleared).
    useBossStore.getState().resetForAttempt();
    expect(selectBossF3OverrideActive(useBossStore.getState())).toBe(true);
  });
});
