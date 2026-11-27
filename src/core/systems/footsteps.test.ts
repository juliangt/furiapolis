import { describe, expect, it } from 'vitest';
import { LOCOMOTION_AUDIO_CONFIG } from '../config';
import { advanceStride, detectLocomotionEdges, strideLengthM } from './footsteps';

describe('advanceStride (stride-distance cadence, issue #188)', () => {
  it('emits one step per walk stride length', () => {
    const stride = LOCOMOTION_AUDIO_CONFIG.footstep.strideWalkM;
    let state = { accumM: 0, steps: 0 };
    // Feed walk cruise (3.2 m/s) in 60 fps frames: ~3.6 steps/s expected.
    let steps = 0;
    for (let i = 0; i < 60; i++) {
      const r = advanceStride(state.accumM, 3.2 / 60, false);
      state = { accumM: r.accumM, steps: r.steps };
      steps += r.steps;
    }
    // One second of walking at cruise must complete a whole number of
    // strides matching the distance (allow ±1 for phase).
    expect(Math.abs(steps - Math.floor(3.2 / stride))).toBeLessThanOrEqual(1);
    // The accumulator never exceeds one stride.
    expect(state.accumM).toBeGreaterThanOrEqual(0);
    expect(state.accumM).toBeLessThan(stride);
  });

  it('running uses the longer stride length (fewer steps per meter)', () => {
    const totalM = 10;
    let walk = 0;
    let run = 0;
    let accum = 0;
    for (let d = 0; d < totalM; d += 0.1) {
      const w = advanceStride(accum, 0.1, false);
      walk += w.steps;
      accum = w.accumM;
    }
    accum = 0;
    for (let d = 0; d < totalM; d += 0.1) {
      const r = advanceStride(accum, 0.1, true);
      run += r.steps;
      accum = r.accumM;
    }
    expect(run).toBeLessThan(walk);
    expect(walk).toBe(Math.floor(totalM / strideLengthM(false)));
    expect(run).toBe(Math.floor(totalM / strideLengthM(true)));
  });

  it('keeps the leftover distance so cadence stays exact under variable frame times', () => {
    const stride = LOCOMOTION_AUDIO_CONFIG.footstep.strideWalkM;
    // One big frame just under a stride → no step yet.
    const near = advanceStride(0, stride - 0.01, false);
    expect(near.steps).toBe(0);
    // A tiny next frame crosses the boundary → exactly one step, tiny leftover.
    const crossed = advanceStride(near.accumM, 0.02, false);
    expect(crossed.steps).toBe(1);
    expect(crossed.accumM).toBeCloseTo(0.01, 10);
  });

  it('never counts negative distance (caller feeds clamped deltas)', () => {
    const r = advanceStride(0, -5, false);
    expect(r.steps).toBe(0);
    expect(r.accumM).toBe(0);
  });

  it('several strides in one frame (frame spike) all count', () => {
    const stride = LOCOMOTION_AUDIO_CONFIG.footstep.strideRunM;
    const r = advanceStride(0, stride * 2.5, true);
    expect(r.steps).toBe(2);
    expect(r.accumM).toBeCloseTo(stride * 0.5, 10);
  });
});

describe('detectLocomotionEdges (jump / land edges, issue #188)', () => {
  const grounded = { grounded: true, verticalVelocityMps: 0 };
  const airborneRising = { grounded: false, verticalVelocityMps: 5 };
  const airborneFalling = { grounded: false, verticalVelocityMps: -12 };

  it('jumped only on grounded → airborne while rising', () => {
    expect(detectLocomotionEdges(grounded, airborneRising).jumped).toBe(true);
  });

  it('walking off a ledge (airborne, not rising) is NOT a jump', () => {
    const ledge = detectLocomotionEdges(grounded, {
      grounded: false,
      verticalVelocityMps: 0,
    });
    expect(ledge.jumped).toBe(false);
    expect(detectLocomotionEdges(grounded, airborneFalling).jumped).toBe(false);
  });

  it('landed only on airborne → grounded while descending or still', () => {
    expect(detectLocomotionEdges(airborneFalling, grounded).landed).toBe(true);
    const still = detectLocomotionEdges(
      { grounded: false, verticalVelocityMps: -1 },
      { grounded: true, verticalVelocityMps: 0 },
    );
    expect(still.landed).toBe(true);
    // Grounded → grounded is not a landing.
    expect(detectLocomotionEdges(grounded, grounded).landed).toBe(false);
  });

  it('impact01 scales with fall speed against the terminal reference', () => {
    const terminal = LOCOMOTION_AUDIO_CONFIG.land.terminalFallRefMps;
    const light = detectLocomotionEdges(
      { grounded: false, verticalVelocityMps: -5 },
      grounded,
    );
    expect(light.impact01).toBeCloseTo(5 / terminal, 10);
    const hard = detectLocomotionEdges(
      { grounded: false, verticalVelocityMps: -terminal },
      grounded,
    );
    expect(hard.impact01).toBe(1);
    // Beyond-terminal (kill-volume push) clamps, never overdrives.
    const beyond = detectLocomotionEdges(
      { grounded: false, verticalVelocityMps: -terminal * 2 },
      grounded,
    );
    expect(beyond.impact01).toBe(1);
    // Non-landing frames carry zero impact.
    expect(detectLocomotionEdges(grounded, airborneRising).impact01).toBe(0);
  });
});
