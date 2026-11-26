import { describe, expect, it } from 'vitest';
import { FREQUENCY_CONFIG } from '../config';
import {
  advancePulseCharge,
  advancePulseCooldown,
  isPulseCooldownReady,
  startPulseCharge,
} from './pulse';

const HOLD = FREQUENCY_CONFIG.pulse.holdTime; // 0.6 s (SPEC 03 §3.4).

describe('pulse hold controller (SPEC 03 §3.4)', () => {
  it('reports charging progress 0→1 over the configured hold time', () => {
    let charge = startPulseCharge();

    const half = advancePulseCharge(charge, 0.3, { held: true, locked: false }, HOLD);
    expect(half.step).toEqual({ kind: 'charging', progress: 0.5 });
    charge = half.charge!;

    const almost = advancePulseCharge(charge, 0.29, { held: true, locked: false }, HOLD);
    expect(almost.step.kind).toBe('charging');
    if (almost.step.kind === 'charging') expect(almost.step.progress).toBeCloseTo(0.9833, 3);
  });

  it('completes when the accumulated hold reaches the hold time', () => {
    let charge = startPulseCharge();
    const first = advancePulseCharge(charge, 0.4, { held: true, locked: false }, HOLD);
    charge = first.charge!;
    const second = advancePulseCharge(charge, 0.2, { held: true, locked: false }, HOLD);
    expect(second.step).toEqual({ kind: 'completed' });
    expect(second.charge).toBeNull();
  });

  it('releasing mid-charge cancels without cost', () => {
    const charge = startPulseCharge();
    const result = advancePulseCharge(charge, 0.3, { held: false, locked: false }, HOLD);
    expect(result.step).toEqual({ kind: 'cancelled', reason: 'released' });
    expect(result.charge).toBeNull();
  });

  // Issue #114 (G-05, RF-008): the shriek lock seizes the whole Diapasón,
  // not just injection — an in-flight charge is cancelled with no cost.
  it('cancels an in-flight charge when the Diapasón lock engages (issue #114)', () => {
    const charge = startPulseCharge();
    const result = advancePulseCharge(charge, 0.3, { held: true, locked: true }, HOLD);
    expect(result.step).toEqual({ kind: 'cancelled', reason: 'locked-diapason' });
    expect(result.charge).toBeNull();
  });

  it('the lock outranks the button release (freshest interrupt wins)', () => {
    const charge = startPulseCharge();
    const result = advancePulseCharge(charge, 0.3, { held: false, locked: true }, HOLD);
    expect(result.step).toEqual({ kind: 'cancelled', reason: 'locked-diapason' });
    expect(result.charge).toBeNull();
  });

  it('recharge cooldown ticks down and gates the next pulse', () => {
    const RECHARGE = FREQUENCY_CONFIG.pulse.internalCooldown; // 2 s.
    let remaining = advancePulseCooldown(RECHARGE, 1.5);
    expect(remaining).toBeCloseTo(0.5);
    expect(isPulseCooldownReady(remaining)).toBe(false);
    remaining = advancePulseCooldown(remaining, 0.5);
    expect(isPulseCooldownReady(remaining)).toBe(true);
  });
});
