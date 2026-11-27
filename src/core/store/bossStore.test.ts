import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BOSS_CONFIG, type BalanceSide, type BossPhaseId } from '../config';
import { gameEvents } from '../events';
import { useBalanceStore } from './balanceStore';
import {
  attachBossCheckpointSync,
  selectBossF3OverrideActive,
  useBossStore,
} from './bossStore';

function resetBoss() {
  useBossStore.getState().reset();
  // Engagement gate (issue #112): `reset` re-derives engagement from the
  // run state (empty Balanza in tests → NOT engaged). The pre-existing
  // phase tests exercise the ENGAGED fight — open the gate explicitly,
  // exactly like the N8 arena gate does in the real flow.
  useBossStore.getState().beginFight();
}

/** Stuns every configured boss watcher (the F2 co-condition track set). */
function stunAllBossWatchers() {
  for (const deg of BOSS_CONFIG.phase2.watchers.anglesDeg) {
    useBossStore.getState().noteWatcherStunned(`boss.watcher-${deg}`, true);
  }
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

  it('tick(0) (paused game clock, issue #187) advances nothing and fires nothing', () => {
    const fired: string[] = [];
    const onAttack = ({ timerId }: { timerId: string }) => fired.push(timerId);
    gameEvents.on('boss:attack-fired', onAttack);
    const s = useBossStore.getState();
    for (let i = 0; i < 20; i++) s.tick(0);
    gameEvents.off('boss:attack-fired', onAttack);
    expect(useBossStore.getState().phaseElapsedS).toBe(0);
    expect(useBossStore.getState().attackElapsedS['heat-wave']).toBe(0);
    expect(fired).toEqual([]);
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
    // F2 → F3: the second quota + the §3 watcher-neutralization hold.
    for (let i = 0; i < 2; i++) useBossStore.getState().registerRegulatorDestroyed(`reg2-${i}`);
    stunAllBossWatchers();
    useBossStore.getState().tick(BOSS_CONFIG.phase2.watchers.neutralizeHoldS);
    expect(selectBossF3OverrideActive(useBossStore.getState())).toBe(true);
    // Armonía Cero: defeat latches the override off.
    useBossStore.getState().markDefeated();
    expect(selectBossF3OverrideActive(useBossStore.getState())).toBe(false);
    // Retry re-entry re-arms it (phase-3 attempt, defeat cleared).
    useBossStore.getState().resetForAttempt();
    expect(selectBossF3OverrideActive(useBossStore.getState())).toBe(true);
  });

  it('the F2 opening needs BOTH the regulator quota and the watcher hold (SPEC 08 §3)', () => {
    const transitions: BossPhaseId[] = [];
    const onPhase = ({ next }: { next: BossPhaseId }) => transitions.push(next);
    gameEvents.on('boss:phase-changed', onPhase);
    const s = useBossStore.getState();
    // Reach F2 (primary quota) and burn the secondary quota first.
    for (let i = 0; i < 4; i++) s.registerRegulatorDestroyed(`reg-${i}`);
    for (let i = 0; i < 2; i++) s.registerRegulatorDestroyed(`reg2-${i}`);
    stunAllBossWatchers();
    s.tick(5);
    expect(useBossStore.getState().phase).toBe('phase-2');
    expect(useBossStore.getState().watchersNeutralizedS).toBeCloseTo(5);
    // Keep holding: the transition fires exactly at the configured hold.
    s.tick(5);
    expect(useBossStore.getState().phase).toBe('phase-3');
    expect(transitions).toEqual(['phase-2', 'phase-3']); // F1→F2 then F2→F3
    gameEvents.off('boss:phase-changed', onPhase);
    // Fresh entry resets the hold and the flags.
    expect(useBossStore.getState().watchersNeutralizedS).toBe(0);
    expect(useBossStore.getState().watcherStunned).toEqual({});
  });

  it('one watcher recovering resets the hold to zero (simultaneous wording)', () => {
    const s = useBossStore.getState();
    for (let i = 0; i < 4; i++) s.registerRegulatorDestroyed(`reg-${i}`);
    for (let i = 0; i < 2; i++) s.registerRegulatorDestroyed(`reg2-${i}`);
    stunAllBossWatchers();
    s.tick(9.9);
    s.noteWatcherStunned('boss.watcher-30', false); // one recovers
    s.noteWatcherStunned('boss.watcher-30', true); // re-stunned: streak broken
    s.tick(9);
    expect(useBossStore.getState().phase).toBe('phase-2');
    expect(useBossStore.getState().watchersNeutralizedS).toBeCloseTo(9);
    s.tick(1);
    expect(useBossStore.getState().phase).toBe('phase-3');
  });

  it('the hold can complete the gate even when the quota lands later', () => {
    const s = useBossStore.getState();
    for (let i = 0; i < 4; i++) s.registerRegulatorDestroyed(`reg-${i}`); // reach F2
    stunAllBossWatchers();
    s.tick(12); // hold past the threshold in F2 with the quota still open
    expect(useBossStore.getState().phase).toBe('phase-2');
    expect(useBossStore.getState().watchersNeutralizedS).toBeCloseTo(12);
    s.registerRegulatorDestroyed('reg2-a');
    expect(useBossStore.getState().phase).toBe('phase-2');
    s.registerRegulatorDestroyed('reg2-b'); // quota completes the co-condition
    expect(useBossStore.getState().phase).toBe('phase-3');
  });

  it('watcher:stun-changed bus edges feed the F2 hold and open the gate (attachBossCheckpointSync seam)', () => {
    attachBossCheckpointSync();
    const s = useBossStore.getState();
    for (let i = 0; i < 4; i++) s.registerRegulatorDestroyed(`reg-${i}`); // → F2
    for (let i = 0; i < 2; i++) s.registerRegulatorDestroyed(`reg2-${i}`);
    // Real bus path: watcher components emit, the attach wires them in.
    for (const deg of BOSS_CONFIG.phase2.watchers.anglesDeg) {
      gameEvents.emit('watcher:stun-changed', { watcherId: `boss.watcher-${deg}`, stunned: true });
    }
    useBossStore.getState().tick(BOSS_CONFIG.phase2.watchers.neutralizeHoldS);
    expect(useBossStore.getState().phase).toBe('phase-3');
  });

  it('defeat events (player:fell / harmony:desynced) retry at the reached phase via the bus', () => {
    attachBossCheckpointSync();
    const s = useBossStore.getState();
    for (let i = 0; i < 4; i++) s.registerRegulatorDestroyed(`reg-${i}`); // reach F2
    s.tick(3);
    gameEvents.emit('player:fell', { sourceId: 'boss.kill-annulus' });
    expect(useBossStore.getState().phase).toBe('phase-2');
    expect(useBossStore.getState().phaseElapsedS).toBe(0);
    s.tick(2);
    gameEvents.emit('harmony:desynced', { value: 0 });
    expect(useBossStore.getState().phase).toBe('phase-2');
    expect(useBossStore.getState().phaseElapsedS).toBe(0);
  });

  it('markDefeated emits boss:defeated exactly once (latched)', () => {
    const defeated: number[] = [];
    const onDefeated = () => defeated.push(1);
    gameEvents.on('boss:defeated', onDefeated);
    const s = useBossStore.getState();
    s.markDefeated();
    s.markDefeated();
    gameEvents.off('boss:defeated', onDefeated);
    expect(defeated).toHaveLength(1);
  });

  it('devJumpToBossPhase re-enters a phase with fresh state and emits phase-changed', async () => {
    const { devJumpToBossPhase } = await import('./bossStore');
    const transitions: BossPhaseId[] = [];
    const onPhase = ({ next }: { previous: BossPhaseId | null; next: BossPhaseId }) =>
      transitions.push(next);
    gameEvents.on('boss:phase-changed', onPhase);
    devJumpToBossPhase('phase-3');
    gameEvents.off('boss:phase-changed', onPhase);
    const s = useBossStore.getState();
    expect(s.phase).toBe('phase-3');
    expect(s.checkpointPhase).toBe('phase-3');
    expect(s.regulatorsDestroyed).toBe(0);
    expect(s.attackElapsedS['heartbeat']).toBe(0);
    expect(transitions).toEqual(['phase-3']);
  });

  it('noteWatcherStunned ignores ids outside the boss watcher family', () => {
    const s = useBossStore.getState();
    s.noteWatcherStunned('n5.watcher-0', true);
    expect(useBossStore.getState().watcherStunned).toEqual({});
    // Unknown boss-family ids are ignored too (config is the source of truth).
    s.noteWatcherStunned('boss.watcher-999', true);
    expect(useBossStore.getState().watcherStunned).toEqual({});
  });
});

// ---------------------------------------------------------------------------
// Engagement gate (issue #112): `tick` is a no-op while NOT engaged — no
// attack timer, phase clock or watcher hold advances — and `beginFight()`
// opens the gate. A fresh entry is engaged only when the save already
// carries the 8 balance decisions (restored mid-fight) or the dev
// `?bossPhase=` shortcut is active.
// ---------------------------------------------------------------------------

describe('boss engagement gate (issue #112)', () => {
  beforeEach(() => {
    useBalanceStore.getState().reset();
    useBossStore.getState().reset();
  });

  it('a fresh entry (empty Balanza) is NOT engaged', () => {
    expect(useBossStore.getState().engaged).toBe(false);
  });

  it('not engaged → tick is a no-op (no clock, no attack timers, no phase transitions)', () => {
    const fired: string[] = [];
    const onAttack = ({ timerId }: { timerId: string }) => fired.push(timerId);
    gameEvents.on('boss:attack-fired', onAttack);
    const s = useBossStore.getState();
    for (let i = 0; i < 12; i++) s.tick(1); // heat-wave (6 s) would fire twice
    gameEvents.off('boss:attack-fired', onAttack);
    expect(useBossStore.getState().phaseElapsedS).toBe(0);
    expect(useBossStore.getState().attackElapsedS['heat-wave']).toBe(0);
    expect(fired).toEqual([]);
    // Even explicit regulator inputs cannot advance a phase while gated.
    for (let i = 0; i < 4; i++) s.registerRegulatorDestroyed(`reg-${i}`);
    expect(useBossStore.getState().phase).toBe('phase-1');
  });

  it('beginFight engages → tick advances again (idempotent)', () => {
    useBossStore.getState().beginFight();
    useBossStore.getState().beginFight();
    expect(useBossStore.getState().engaged).toBe(true);
    useBossStore.getState().tick(2);
    expect(useBossStore.getState().phaseElapsedS).toBe(2);
  });

  it('a save restored mid-fight (8 balance decisions) is engaged on reset', () => {
    const restored: BalanceSide[] = ['cristal', 'hierro', 'cristal', 'hierro', 'cristal', 'hierro', 'cristal', 'hierro'];
    useBalanceStore.getState().restore(restored);
    useBossStore.getState().reset();
    expect(useBossStore.getState().engaged).toBe(true);
    // Re-engagement survives a retry reset too.
    useBossStore.getState().resetForAttempt();
    expect(useBossStore.getState().engaged).toBe(true);
  });

  it('reset drops engagement when the Balanza holds fewer than 8 decisions', () => {
    useBalanceStore.getState().restore(['cristal', 'hierro']);
    useBossStore.getState().beginFight();
    useBossStore.getState().reset();
    expect(useBossStore.getState().engaged).toBe(false);
  });
});

describe('bossStore — dome-reflector blind route (issue #129, SPEC 08 §3)', () => {
  const REFLECTORS = BOSS_CONFIG.phase2.reflectors;

  /** Reach F2 and burn the secondary quota (blind gate fully open). */
  function reachF2WithQuota() {
    const s = useBossStore.getState();
    for (let i = 0; i < 4; i++) s.registerRegulatorDestroyed(`reg-${i}`);
    for (let i = 0; i < REFLECTORS.requiredLit; i++) {
      s.registerRegulatorDestroyed(`reg2-${i}`);
    }
  }

  beforeEach(() => {
    resetBoss();
  });

  it('injection arms the flare and emits boss:reflector-lit', () => {
    const s = useBossStore.getState();
    for (let i = 0; i < 4; i++) s.registerRegulatorDestroyed(`reg-${i}`);
    const lit: string[] = [];
    const onLit = ({ reflectorId }: { reflectorId: string }) => lit.push(reflectorId);
    gameEvents.on('boss:reflector-lit', onLit);
    s.noteReflectorInjected(`boss.reflector-${REFLECTORS.anglesDeg[0]}`);
    gameEvents.off('boss:reflector-lit', onLit);
    expect(lit).toEqual([`boss.reflector-${REFLECTORS.anglesDeg[0]}`]);
    expect(useBossStore.getState().reflectorFlaresS[0]).toBe(REFLECTORS.flareDurationS);
    expect(useBossStore.getState().reflectorFlaresS[1]).toBe(0);
  });

  it('one reflector lit does NOT blind — no hold accumulation', () => {
    reachF2WithQuota();
    const s = useBossStore.getState();
    s.noteReflectorInjected(`boss.reflector-${REFLECTORS.anglesDeg[0]}`);
    s.tick(12);
    expect(useBossStore.getState().watchersBlinded).toBe(false);
    expect(useBossStore.getState().watchersNeutralizedS).toBe(0);
    expect(useBossStore.getState().phase).toBe('phase-2');
  });

  it('both reflectors lit blind ALL watchers — the hold opens F3 without any stun', () => {
    reachF2WithQuota();
    const s = useBossStore.getState();
    s.noteReflectorInjected(`boss.reflector-${REFLECTORS.anglesDeg[0]}`);
    s.noteReflectorInjected(`boss.reflector-${REFLECTORS.anglesDeg[1]}`);
    expect(useBossStore.getState().watchersBlinded).toBe(true);
    // One continuous 16 s flare window covers the 10 s hold with margin —
    // NO stun flags needed (the blind IS the neutralization route).
    s.tick(BOSS_CONFIG.phase2.watchers.neutralizeHoldS - 0.1);
    expect(useBossStore.getState().phase).toBe('phase-2');
    s.tick(0.2);
    expect(useBossStore.getState().phase).toBe('phase-3');
    expect(useBossStore.getState().watcherStunned).toEqual({});
  });

  it('the blind expiring resets the hold and emits the edge both ways', () => {
    reachF2WithQuota();
    const s = useBossStore.getState();
    const edges: boolean[] = [];
    const onBlind = ({ active }: { active: boolean }) => edges.push(active);
    gameEvents.on('boss:watchers-blinded', onBlind);
    s.noteReflectorInjected(`boss.reflector-${REFLECTORS.anglesDeg[0]}`);
    s.noteReflectorInjected(`boss.reflector-${REFLECTORS.anglesDeg[1]}`);
    s.tick(REFLECTORS.flareDurationS + 1);
    gameEvents.off('boss:watchers-blinded', onBlind);
    expect(edges).toEqual([true, false]);
    expect(useBossStore.getState().watchersBlinded).toBe(false);
    expect(useBossStore.getState().watchersNeutralizedS).toBe(0);
    expect(useBossStore.getState().phase).toBe('phase-2');
  });

  it('re-injection refreshes a lit reflector instead of stacking flares', () => {
    reachF2WithQuota();
    const s = useBossStore.getState();
    const id = `boss.reflector-${REFLECTORS.anglesDeg[0]}`;
    s.noteReflectorInjected(id);
    s.tick(10);
    s.noteReflectorInjected(id);
    const flares = useBossStore.getState().reflectorFlaresS;
    expect(flares[0]).toBe(REFLECTORS.flareDurationS);
  });

  it('injections outside phase-2, while gated, or with an unknown id are ignored', () => {
    const s = useBossStore.getState();
    // Gated (phase-1, pre-quota).
    s.noteReflectorInjected(`boss.reflector-${REFLECTORS.anglesDeg[0]}`);
    expect(useBossStore.getState().reflectorFlaresS.every((f) => f === 0)).toBe(true);
    reachF2WithQuota();
    // Unknown id family.
    s.noteReflectorInjected('boss.reflector-999');
    s.noteReflectorInjected('player.lamp');
    expect(useBossStore.getState().reflectorFlaresS.every((f) => f === 0)).toBe(true);
  });

  it('resetForAttempt clears flares and the blind (retry re-arms the beat)', () => {
    reachF2WithQuota();
    const s = useBossStore.getState();
    s.noteReflectorInjected(`boss.reflector-${REFLECTORS.anglesDeg[0]}`);
    s.noteReflectorInjected(`boss.reflector-${REFLECTORS.anglesDeg[1]}`);
    s.resetForAttempt();
    expect(useBossStore.getState().reflectorFlaresS.every((f) => f === 0)).toBe(true);
    expect(useBossStore.getState().watchersBlinded).toBe(false);
  });
});
