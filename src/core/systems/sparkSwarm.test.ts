import { describe, expect, it } from 'vitest';
import { SPARK_SWARM_CONFIG } from '../config';
import {
  createSparkSwarmFsmState,
  resetSparkSwarmFsm,
  selectSwarmTarget,
  stepSparkSwarmFsm,
  swarmSteeringSpeedMps,
  type SparkSwarmCandidate,
  type SparkSwarmFsmState,
  type SparkSwarmTarget,
} from './sparkSwarm';

const ORIGIN = { x: 0, y: 1.2, z: 0 };

/** Candidate builder: defaults to an active alta emitter at +10 x. */
function cand(overrides: Partial<SparkSwarmCandidate> = {}): SparkSwarmCandidate {
  return { kind: 'emitter', id: 'em.test', x: 10, y: 1.2, z: 0, ...overrides };
}

/** Run the FSM for `seconds` of steady inputs (fixed 60 Hz steps). */
function runFor(
  start: SparkSwarmFsmState,
  seconds: number,
  inputs: Parameters<typeof stepSparkSwarmFsm>[1],
): SparkSwarmFsmState {
  let s = start;
  const steps = Math.round(seconds / (1 / 60));
  for (let i = 0; i < steps; i++) s = stepSparkSwarmFsm(s, inputs, 1 / 60);
  return s;
}

describe('selectSwarmTarget — SPEC 07 §4 target priority', () => {
  it('chased sources are active coils and the filled alta slot ONLY — never the rod', () => {
    // SPEC 07 §4 enumerates the hunted fuentes exhaustively (ranuras altas
    // llenas, bobinas activas); the rod is a contact trap, not a source.
    // (Rod attraction made level-07's PUZ-07-C corridor self-clear — issue
    // #16 review finding.)
    const target = selectSwarmTarget(ORIGIN, [cand()], true);
    expect(target?.kind).toBe('emitter');
  });

  it('picks an active emitter over the player slot', () => {
    const target = selectSwarmTarget(
      ORIGIN,
      [cand({ id: 'em.near', x: 5, y: 1.2, z: 0 }), cand({ kind: 'player', id: 'player', x: 2, y: 1.2, z: 0 })],
      true,
    );
    expect(target?.kind).toBe('emitter');
  });

  it('RF-064: ignores the player when no slot holds a filled alta sample', () => {
    const target = selectSwarmTarget(
      ORIGIN,
      [cand({ kind: 'player', id: 'player', x: 2, y: 1.2, z: 0 })],
      false,
    );
    expect(target).toBeNull();
  });

  it('hunts the player when a high slot is filled (only candidate)', () => {
    const target = selectSwarmTarget(
      ORIGIN,
      [cand({ kind: 'player', id: 'player', x: 6, y: 1.2, z: 3 })],
      true,
    );
    expect(target?.kind).toBe('player');
    expect(target?.id).toBe('player');
  });

  it('returns null beyond the 18 m detection radius', () => {
    expect(selectSwarmTarget(ORIGIN, [cand({ x: 18.1, y: 1.2, z: 0 })], true)).toBeNull();
    expect(selectSwarmTarget(ORIGIN, [cand({ x: 18, y: 1.2, z: 0 })], true)?.id).toBe('em.test');
  });

  it('breaks ties inside a class by proximity (nearest emitter wins)', () => {
    const target = selectSwarmTarget(
      ORIGIN,
      [cand({ id: 'em.far', x: 12, y: 1.2, z: 0 }), cand({ id: 'em.near', x: 4, y: 1.2, z: 0 })],
      true,
    );
    expect(target?.id).toBe('em.near');
  });
});

describe('stepSparkSwarmFsm — SPEC 07 §4 transition table', () => {
  it('wanders indefinitely without a target', () => {
    const s = runFor(createSparkSwarmFsmState(), 5, { target: null, contactEdge: false, rodDissipateEdge: false, pulseStunEdge: false });
    expect(s.state).toBe('wander');
    expect(s.stateTimeS).toBeCloseTo(5, 1);
  });

  it('wander → seek when a high source enters range', () => {
    const s = stepSparkSwarmFsm(
      createSparkSwarmFsmState(),
      { target: { kind: 'emitter', id: 'e', x: 10, y: 1.2, z: 0 }, contactEdge: false, rodDissipateEdge: false, pulseStunEdge: false },
      1 / 60,
    );
    expect(s.state).toBe('seek');
  });

  it('seek → wander when the source leaves range (no memory, SPEC 07 §4)', () => {
    const s = runFor(
      { state: 'seek', stateTimeS: 1, recoilRemainingS: 0 },
      2,
      { target: null, contactEdge: false, rodDissipateEdge: false, pulseStunEdge: false },
    );
    expect(s.state).toBe('wander');
  });

  it('seek → discharge on contact edge, arming the 1 s recoil', () => {
    const s = stepSparkSwarmFsm(
      { state: 'seek', stateTimeS: 2, recoilRemainingS: 0 },
      { target: { kind: 'player', id: 'player', x: 1, y: 1.2, z: 0 }, contactEdge: true, rodDissipateEdge: false, pulseStunEdge: false },
      1 / 60,
    );
    expect(s.state).toBe('discharge');
    expect(s.recoilRemainingS).toBeCloseTo(SPARK_SWARM_CONFIG.dischargeRecoilS, 5);
  });

  it('discharge holds for the recoil, then re-seeks while the target persists', () => {
    const entered = stepSparkSwarmFsm(
      { state: 'seek', stateTimeS: 0, recoilRemainingS: 0 },
      { target: { kind: 'player', id: 'p', x: 1, y: 1.2, z: 0 }, contactEdge: true, rodDissipateEdge: false, pulseStunEdge: false },
      1 / 60,
    );
    const s = runFor(entered, SPARK_SWARM_CONFIG.dischargeRecoilS, {
      target: { kind: 'player', id: 'p', x: 1, y: 1.2, z: 0 },
      contactEdge: false,
      rodDissipateEdge: false,
      pulseStunEdge: false,
    });
    expect(s.state).toBe('seek');
  });

  it('discharge falls back to wander when the source vanished (discard, RF-058)', () => {
    const entered = stepSparkSwarmFsm(
      { state: 'seek', stateTimeS: 0, recoilRemainingS: 0 },
      { target: { kind: 'player', id: 'p', x: 1, y: 1.2, z: 0 }, contactEdge: true, rodDissipateEdge: false, pulseStunEdge: false },
      1 / 60,
    );
    const s = runFor(entered, SPARK_SWARM_CONFIG.dischargeRecoilS, {
      target: null,
      contactEdge: false,
      rodDissipateEdge: false,
      pulseStunEdge: false,
    });
    expect(s.state).toBe('wander');
  });

  it('any state → die on the rod dissipation edge (RF-064)', () => {
    for (const from of [
      createSparkSwarmFsmState(),
      { state: 'seek', stateTimeS: 0, recoilRemainingS: 0 } as SparkSwarmFsmState,
      { state: 'discharge', stateTimeS: 0, recoilRemainingS: 0.5 } as SparkSwarmFsmState,
    ]) {
      const s = stepSparkSwarmFsm(from, { target: null, contactEdge: false, rodDissipateEdge: true, pulseStunEdge: false }, 1 / 60);
      expect(s.state).toBe('die');
    }
  });

  it('die is terminal', () => {
    const s = runFor(
      { state: 'die', stateTimeS: 0, recoilRemainingS: 0 },
      3,
      { target: { kind: 'emitter', id: 'r', x: 1, y: 4, z: 0 }, contactEdge: true, rodDissipateEdge: true, pulseStunEdge: false },
    );
    expect(s.state).toBe('die');
  });

  it('damage tick pacing: a sustained contact discharges at most once per recoil window', () => {
    // In the contact ring the whole time: the FSM spends dischargeRecoilS in
    // `discharge` per contact — the store's electric clock (30 dmg / 1 s)
    // applies the damage, the FSM guarantees the pacing.
    let s: SparkSwarmFsmState = { state: 'seek', stateTimeS: 0, recoilRemainingS: 0 };
    const inputs = {
      target: { kind: 'player' as const, id: 'p', x: 1, y: 1.2, z: 0 },
      contactEdge: true,
      rodDissipateEdge: false,
      pulseStunEdge: false,
    };
    let discharges = 0;
    for (let i = 0; i < 180; i++) {
      const next = stepSparkSwarmFsm(s, { ...inputs, contactEdge: s.state === 'seek' }, 1 / 60);
      if (next.state === 'discharge' && s.state !== 'discharge') discharges++;
      s = next;
    }
    expect(discharges).toBe(3); // t=0 / 1 s / 2 s inside a 3 s sit — never faster
  });
});

describe('swarmSteeringSpeedMps', () => {
  it('matches SPEC 07 §5: 4.5 seek / slow wander / 0 while recoiling or dead', () => {
    expect(swarmSteeringSpeedMps('seek')).toBe(4.5);
    expect(swarmSteeringSpeedMps('wander')).toBe(SPARK_SWARM_CONFIG.wanderSpeedMps);
    expect(swarmSteeringSpeedMps('discharge')).toBe(0);
    expect(swarmSteeringSpeedMps('die')).toBe(0);
  });
});

describe('resetSparkSwarmFsm (SPEC 07 §0 respawn reset, issue #118)', () => {
  it('a SEEKING swarm returns to wander on player death', () => {
    // Drive the FSM into `seek` first (live emitter candidate nearby).
    const seek = stepSparkSwarmFsm(createSparkSwarmFsmState(), { target: { kind: 'emitter', id: 'em.x', x: 1, y: 1, z: 1 }, contactEdge: false, rodDissipateEdge: false, pulseStunEdge: false }, 0.016);
    expect(seek.state).toBe('seek');
    const reset = resetSparkSwarmFsm(seek);
    expect(reset.state).toBe('wander');
    expect(reset.stateTimeS).toBe(0);
    expect(reset.recoilRemainingS).toBe(0);
    // Regression: with no reset the swarm would keep seeking after respawn —
    // step the reset state with no target and confirm it stays wandering.
    const stepped = stepSparkSwarmFsm(reset, { target: null, contactEdge: false, rodDissipateEdge: false, pulseStunEdge: false }, 0.016);
    expect(stepped.state).toBe('wander');
  });

  it('a DISCHARGING swarm drops its recoil and returns to wander', () => {
    const discharging: SparkSwarmFsmState = { state: 'discharge', stateTimeS: 0.3, recoilRemainingS: 0.8 };
    const reset = resetSparkSwarmFsm(discharging);
    expect(reset.state).toBe('wander');
    expect(reset.recoilRemainingS).toBe(0);
  });

  it('a dissipated swarm STAYS dead (the rod kill is terminal)', () => {
    const dead: SparkSwarmFsmState = { state: 'die', stateTimeS: 1.2, recoilRemainingS: 0 };
    expect(resetSparkSwarmFsm(dead)).toBe(dead);
  });
});

// ---------------------------------------------------------------------------
// Resonance pulse stun (issue #115 — SPEC 07 §5 "Aturdible por Pulso: sí
// (5 s)"): no seeking, no discharge while stunned.
// ---------------------------------------------------------------------------

const stunInputs = (pulseStunEdge = false, target: SparkSwarmTarget | null = null) => ({
  target,
  contactEdge: false,
  rodDissipateEdge: false,
  pulseStunEdge,
});
const SEEK_TARGET: SparkSwarmTarget = { kind: 'emitter', id: 'em.x', x: 1, y: 1, z: 1 };
const noPulse = { target: null, contactEdge: false, rodDissipateEdge: false, pulseStunEdge: false };

describe('sparkSwarmFsm pulse stun (issue #115)', () => {
  it('a pulse within radius stuns from wander AND seek AND discharge', () => {
    const fromWander = stepSparkSwarmFsm(createSparkSwarmFsmState(), stunInputs(true), 0.016);
    expect(fromWander.state).toBe('stunned');
    expect(fromWander.recoilRemainingS).toBeCloseTo(SPARK_SWARM_CONFIG.pulseStunDurationS);

    const seek = stepSparkSwarmFsm(createSparkSwarmFsmState(), stunInputs(false, SEEK_TARGET), 0.016);
    expect(seek.state).toBe('seek');
    const fromSeek = stepSparkSwarmFsm(seek, stunInputs(true, SEEK_TARGET), 0.016);
    expect(fromSeek.state).toBe('stunned');

    const discharge = stepSparkSwarmFsm(seek, { ...noPulse, target: SEEK_TARGET, contactEdge: true }, 0.016);
    expect(discharge.state).toBe('discharge');
    const fromDischarge = stepSparkSwarmFsm(discharge, stunInputs(true), 0.016);
    expect(fromDischarge.state).toBe('stunned');
  });

  it('the stun holds for the full window with NO steering speed', () => {
    let s = stepSparkSwarmFsm(createSparkSwarmFsmState(), stunInputs(true), 0.016);
    // A live target stays selected but the swarm does not chase it.
    s = stepSparkSwarmFsm(s, stunInputs(false, SEEK_TARGET), 0.016);
    expect(s.state).toBe('stunned');
    expect(swarmSteeringSpeedMps('stunned')).toBe(0);
    // No contact discharge mid-stun either (contactEdge is gated by state).
    let elapsed = 0;
    while (s.recoilRemainingS - 0.016 > 0) {
      s = stepSparkSwarmFsm(s, { ...noPulse, target: SEEK_TARGET, contactEdge: true }, 0.016);
      elapsed += 0.016;
      expect(s.state).toBe('stunned');
    }
    expect(elapsed).toBeLessThan(SPARK_SWARM_CONFIG.pulseStunDurationS);
  });

  it('the stun expires back to wander (and re-hunts if a source remains)', () => {
    const s = stepSparkSwarmFsm(createSparkSwarmFsmState(), stunInputs(true), 0.016);
    const expired = stepSparkSwarmFsm(s, noPulse, s.recoilRemainingS);
    expect(expired.state).toBe('wander');
    expect(expired.recoilRemainingS).toBe(0);
    // And a fresh source re-triggers the hunt from there.
    const reSeek = stepSparkSwarmFsm(expired, stunInputs(false, SEEK_TARGET), 0.016);
    expect(reSeek.state).toBe('seek');
  });

  it('a pulse edge DURING stun re-arms the full window', () => {
    let s = stepSparkSwarmFsm(createSparkSwarmFsmState(), stunInputs(true), 0.016);
    s = stepSparkSwarmFsm(s, noPulse, SPARK_SWARM_CONFIG.pulseStunDurationS - 0.1);
    expect(s.state).toBe('stunned');
    expect(s.recoilRemainingS).toBeCloseTo(0.1);
    s = stepSparkSwarmFsm(s, stunInputs(true), 0.016);
    expect(s.recoilRemainingS).toBeCloseTo(SPARK_SWARM_CONFIG.pulseStunDurationS);
  });

  it('a pulse does NOT resurrect a dissipated swarm (rod kill is terminal)', () => {
    const dead: SparkSwarmFsmState = { state: 'die', stateTimeS: 0.5, recoilRemainingS: 0 };
    const s = stepSparkSwarmFsm(dead, stunInputs(true), 0.016);
    expect(s.state).toBe('die');
    expect(s).toBe(dead);
  });

  it('respawn reset drops a stun back to wander (SPEC 07 §0)', () => {
    const stunned = stepSparkSwarmFsm(createSparkSwarmFsmState(), stunInputs(true), 0.016);
    const reset = resetSparkSwarmFsm(stunned);
    expect(reset.state).toBe('wander');
    expect(reset.recoilRemainingS).toBe(0);
  });
});
