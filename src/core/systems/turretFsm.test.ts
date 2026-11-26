import { describe, expect, it } from 'vitest';
import {
  createFrozenTurretState,
  createTurretFsmState,
  isTurretBeamLive,
  isTurretLockEdge,
  resetTurretFsm,
  stepTurretFsm,
} from './turretFsm';
import { TURRET_FSM_CONFIG } from '../config';

const HALF_ARC = Math.PI / 4;
const STEP = 0.016;
const inputs = (beamOnPlayer = false, absorbedEdge = false) => ({ beamOnPlayer, absorbedEdge, pulseStunEdge: false });

describe('turretFsm (SPEC 07 §3, E13 part 1)', () => {
  it('sweeps at the SPEC speed (15°/s), ping-ponging at the arc ends', () => {
    const s0 = createTurretFsmState();
    expect(s0.state).toBe('sweep');
    const s1 = stepTurretFsm(s0, inputs(), 1, HALF_ARC);
    expect(s1.yaw).toBeCloseTo(TURRET_FSM_CONFIG.sweepSpeedRadS);
    expect(s1.sweepDir).toBe(1);
    // Sweep past the +arc end: the rotor clamps to the arc and flips.
    let s = s1;
    for (let i = 0; i < 21; i++) s = stepTurretFsm(s, inputs(), 0.1, HALF_ARC);
    expect(s.yaw).toBeLessThanOrEqual(HALF_ARC);
    expect(s.sweepDir).toBe(-1);
    // The yaw never leaves the arc, in either direction.
    let crossed = false;
    for (let i = 0; i < 400; i++) {
      s = stepTurretFsm(s, inputs(), 0.1, HALF_ARC);
      expect(Math.abs(s.yaw)).toBeLessThanOrEqual(HALF_ARC);
      if (s.yaw === -HALF_ARC) crossed = true;
    }
    expect(crossed).toBe(true);
  });

  it('sweep → lock when the beam touches the player (rotor holds its yaw)', () => {
    const s0 = createTurretFsmState();
    const s1 = stepTurretFsm(s0, inputs(), 1, HALF_ARC);
    const s2 = stepTurretFsm(s1, inputs(true), STEP, HALF_ARC);
    expect(s2.state).toBe('lock');
    expect(s2.yaw).toBe(s1.yaw); // rotor holds — the spec defines no tracking
    // Holding continues while the beam stays on the player.
    const s3 = stepTurretFsm(s2, inputs(true), 2, HALF_ARC);
    expect(s3.state).toBe('lock');
    expect(s3.yaw).toBe(s2.yaw);
  });

  it('lock → sweep once the beam leaves the player (resumes same direction)', () => {
    const held = { ...createTurretFsmState(0.2), state: 'lock' as const };
    const s = stepTurretFsm(held, inputs(false), STEP, HALF_ARC);
    expect(s.state).toBe('sweep');
    // Direction memory: a lock entered while sweeping + resumes sweeping +.
    expect(s.sweepDir).toBe(1);
    const after = stepTurretFsm(s, inputs(false), 0.1, HALF_ARC);
    expect(after.yaw).toBeGreaterThan(s.yaw);
  });

  it('absorb freezes from sweep AND lock, holding the exact current yaw', () => {
    const sweeping = stepTurretFsm(createTurretFsmState(), inputs(), 1.234, HALF_ARC);
    const frozenFromSweep = stepTurretFsm(sweeping, inputs(false, true), STEP, HALF_ARC);
    expect(frozenFromSweep.state).toBe('frozen');
    expect(frozenFromSweep.yaw).toBe(sweeping.yaw);

    const locked = { ...createTurretFsmState(-0.5), state: 'lock' as const };
    const frozenFromLock = stepTurretFsm(locked, inputs(true, true), STEP, HALF_ARC);
    expect(frozenFromLock.state).toBe('frozen');
    expect(frozenFromLock.yaw).toBe(-0.5);
  });

  it('frozen is permanent: never moves, never re-locks, ignores absorbs', () => {
    const frozen = createFrozenTurretState(0.4);
    let s = frozen;
    for (let i = 0; i < 100; i++) {
      s = stepTurretFsm(s, inputs(i % 2 === 0, true), 0.1, HALF_ARC);
      expect(s.state).toBe('frozen');
      expect(s.yaw).toBe(0.4);
    }
  });

  it('beam live in sweep/lock, dead when frozen; lock edge only sweep → lock', () => {
    expect(isTurretBeamLive(createTurretFsmState())).toBe(true);
    expect(isTurretBeamLive(createFrozenTurretState())).toBe(false);
    const sweep = createTurretFsmState();
    const lock = stepTurretFsm(sweep, inputs(true), STEP, HALF_ARC);
    expect(isTurretLockEdge(sweep, lock)).toBe(true);
    expect(isTurretLockEdge(lock, stepTurretFsm(lock, inputs(true), STEP, HALF_ARC))).toBe(false);
  });
});

describe('resetTurretFsm (SPEC 07 §0 respawn reset, issue #118)', () => {
  it('a LOCKED turret returns to sweep on player death', () => {
    const lock = { ...createTurretFsmState(0.3), state: 'lock' as const };
    const reset = resetTurretFsm(lock);
    expect(reset.state).toBe('sweep');
    // Rotor memory survives: it resumes sweeping from the held yaw.
    expect(reset.yaw).toBe(0.3);
    // The reset state actually sweeps on the next step (regression: a reset
    // that left `lock` in place would keep holding the beam on respawn).
    const stepped = stepTurretFsm(reset, inputs(false), STEP, HALF_ARC);
    expect(stepped.state).toBe('sweep');
    expect(stepped.yaw).toBeCloseTo(0.3 + TURRET_FSM_CONFIG.sweepSpeedRadS * STEP);
  });

  it('a sweeping turret keeps sweeping (idempotent reset)', () => {
    const sweep = { ...createTurretFsmState(-0.2), sweepDir: -1 as const };
    const reset = resetTurretFsm(sweep);
    expect(reset.state).toBe('sweep');
    expect(reset.yaw).toBe(-0.2);
    expect(reset.sweepDir).toBe(-1);
  });

  it('a motor-frozen turret KEEPS its freeze (RF-063 latch survives death)', () => {
    const frozen = createFrozenTurretState(0.7);
    const reset = resetTurretFsm(frozen);
    expect(reset).toBe(frozen);
    expect(reset.state).toBe('frozen');
  });
});

// ---------------------------------------------------------------------------
// Resonance pulse stun (issue #115 — SPEC 07 §5 "Aturdible por Pulso: sí
// (congela 8 s)"): transient, distinct from the permanent motor freeze.
// ---------------------------------------------------------------------------

const stunInputs = (pulseStunEdge = false, beamOnPlayer = false, absorbedEdge = false) => ({
  pulseStunEdge,
  beamOnPlayer,
  absorbedEdge,
});

describe('turretFsm pulse stun (issue #115)', () => {
  it('a pulse within radius stuns from sweep AND lock, holding the yaw', () => {
    const s0 = createTurretFsmState(0.15);
    const stunned = stepTurretFsm(s0, stunInputs(true), STEP, HALF_ARC);
    expect(stunned.state).toBe('stunned');
    expect(stunned.yaw).toBe(0.15); // rotor holds its angle
    expect(stunned.stunRemainingS).toBeCloseTo(TURRET_FSM_CONFIG.pulseStunDurationS);

    const lock = { ...createTurretFsmState(0.25), state: 'lock' as const };
    const stunnedFromLock = stepTurretFsm(lock, stunInputs(true), STEP, HALF_ARC);
    expect(stunnedFromLock.state).toBe('stunned');
    expect(stunnedFromLock.yaw).toBe(0.25);
  });

  it('the stun is TRANSIENT: after the window it resumes sweeping (unlike frozen)', () => {
    let s = stepTurretFsm(createTurretFsmState(0.1), stunInputs(true), STEP, HALF_ARC);
    expect(s.state).toBe('stunned');
    // Hold without moving for the whole window.
    let elapsed = STEP;
    while (s.stunRemainingS - STEP > 0) {
      s = stepTurretFsm(s, stunInputs(), STEP, HALF_ARC);
      elapsed += STEP;
      expect(s.state).toBe('stunned');
      expect(s.yaw).toBe(0.1);
    }
    // The expiring step leaves `stunned` and sweeps again.
    const resumed = stepTurretFsm(s, stunInputs(), s.stunRemainingS, HALF_ARC);
    expect(resumed.state).toBe('sweep');
    expect(resumed.stunRemainingS).toBe(0);
    const moving = stepTurretFsm(resumed, stunInputs(), STEP, HALF_ARC);
    expect(moving.yaw).toBeCloseTo(0.1 + TURRET_FSM_CONFIG.sweepSpeedRadS * STEP);
    expect(elapsed).toBeLessThanOrEqual(TURRET_FSM_CONFIG.pulseStunDurationS + 1e-9);
  });

  it('a pulse edge DURING stun re-arms the full window', () => {
    let s = stepTurretFsm(createTurretFsmState(), stunInputs(true), STEP, HALF_ARC);
    // Let most of the window elapse…
    s = stepTurretFsm(s, stunInputs(), TURRET_FSM_CONFIG.pulseStunDurationS - 0.1, HALF_ARC);
    expect(s.state).toBe('stunned');
    expect(s.stunRemainingS).toBeCloseTo(0.1);
    // …then a second pulse re-arms the full duration.
    s = stepTurretFsm(s, stunInputs(true), STEP, HALF_ARC);
    expect(s.state).toBe('stunned');
    expect(s.stunRemainingS).toBeCloseTo(TURRET_FSM_CONFIG.pulseStunDurationS);
  });

  it('a stunned turret keeps its beam OFF (no drain while stunned)', () => {
    const stunned = stepTurretFsm(createTurretFsmState(), stunInputs(true), STEP, HALF_ARC);
    expect(isTurretBeamLive(stunned)).toBe(false);
    // And it cannot enter lock while stunned (beam is off).
    const still = stepTurretFsm(stunned, stunInputs(false, true), STEP, HALF_ARC);
    expect(still.state).toBe('stunned');
  });

  it('a pulse does NOT freeze a motor-frozen turret (RF-063 is permanent)', () => {
    const frozen = createFrozenTurretState(0.4);
    const s = stepTurretFsm(frozen, stunInputs(true), STEP, HALF_ARC);
    expect(s.state).toBe('frozen');
    expect(s).toBe(frozen);
  });

  it('a motor absorb during stun wins (permanent freeze replaces the stun)', () => {
    let s = stepTurretFsm(createTurretFsmState(0.2), stunInputs(true), STEP, HALF_ARC);
    s = stepTurretFsm(s, stunInputs(false, false, true), STEP, HALF_ARC);
    expect(s.state).toBe('frozen');
    expect(s.stunRemainingS).toBe(0);
  });

  it('respawn reset drops a stun back to sweep (SPEC 07 §0)', () => {
    const stunned = stepTurretFsm(createTurretFsmState(0.3), stunInputs(true), STEP, HALF_ARC);
    const reset = resetTurretFsm(stunned);
    expect(reset.state).toBe('sweep');
    expect(reset.stunRemainingS).toBe(0);
  });
});
