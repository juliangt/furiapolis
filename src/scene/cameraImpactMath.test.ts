import { describe, expect, it } from 'vitest';
import { PLAYER_CAMERA_CONFIG } from '../core/config';
import {
  cameraImpactFovKickDeg,
  cameraImpactShakeOffsetM,
  createCameraImpactState,
  damageImpactScale,
  stepCameraImpact,
  triggerCameraImpact,
  type CameraImpactConfig,
} from './cameraImpactMath';

const CFG: CameraImpactConfig = PLAYER_CAMERA_CONFIG.impact;

describe('createCameraImpactState', () => {
  it('starts fully calm', () => {
    const s = createCameraImpactState();
    expect(s.trauma).toBe(0);
    expect(s.fovKickDeg).toBe(0);
    expect(s.timeS).toBe(0);
    expect(cameraImpactFovKickDeg(s)).toBe(0);
    expect(cameraImpactShakeOffsetM(s, CFG)).toEqual({ x: 0, y: 0, z: 0 });
  });
});

describe('triggerCameraImpact', () => {
  it('accumulates trauma and FOV kick', () => {
    const s = createCameraImpactState();
    triggerCameraImpact(s, { trauma: 0.3, fovKickDeg: 4 });
    triggerCameraImpact(s, { trauma: 0.3, fovKickDeg: 4 });
    expect(s.trauma).toBeCloseTo(0.6, 10);
    expect(s.fovKickDeg).toBeCloseTo(8, 10);
  });

  it('clamps trauma at 1', () => {
    const s = createCameraImpactState();
    triggerCameraImpact(s, { trauma: 0.8, fovKickDeg: 1 });
    triggerCameraImpact(s, { trauma: 0.8, fovKickDeg: 1 });
    expect(s.trauma).toBe(1);
  });

  it('scales both channels', () => {
    const s = createCameraImpactState();
    triggerCameraImpact(s, { trauma: 0.4, fovKickDeg: -5 }, 0.5);
    expect(s.trauma).toBeCloseTo(0.2, 10);
    expect(s.fovKickDeg).toBeCloseTo(-2.5, 10);
  });

  it('uses the absolute trauma (never negative)', () => {
    const s = createCameraImpactState();
    triggerCameraImpact(s, { trauma: -0.5, fovKickDeg: 0 });
    expect(s.trauma).toBeCloseTo(0.5, 10);
  });
});

describe('stepCameraImpact', () => {
  it('decays trauma linearly', () => {
    const s = createCameraImpactState();
    s.trauma = 0.8;
    stepCameraImpact(s, 0.5, CFG);
    expect(s.trauma).toBeCloseTo(0.8 - CFG.traumaDecayPerS * 0.5, 10);
  });

  it('clamps trauma at zero and stays there', () => {
    const s = createCameraImpactState();
    s.trauma = 0.01;
    stepCameraImpact(s, 10, CFG);
    stepCameraImpact(s, 10, CFG);
    expect(s.trauma).toBe(0);
  });

  it('decays the FOV kick exponentially without flipping sign', () => {
    const s = createCameraImpactState();
    s.fovKickDeg = -5;
    stepCameraImpact(s, 0.2, CFG);
    const expected = -5 * Math.exp(-CFG.fovKickDecayPerS * 0.2);
    expect(s.fovKickDeg).toBeCloseTo(expected, 10);
    expect(s.fovKickDeg).toBeLessThan(0);
  });

  it('is a no-op for dt = 0 (paused frame)', () => {
    const s = createCameraImpactState();
    s.trauma = 0.7;
    s.fovKickDeg = 3;
    stepCameraImpact(s, 0, CFG);
    expect(s.trauma).toBe(0.7);
    expect(s.fovKickDeg).toBe(3);
  });

  it('converges to calm after enough time', () => {
    const s = createCameraImpactState();
    triggerCameraImpact(s, { trauma: 1, fovKickDeg: 8 });
    for (let i = 0; i < 600; i++) stepCameraImpact(s, 1 / 60, CFG);
    expect(s.trauma).toBe(0);
    expect(Math.abs(s.fovKickDeg)).toBeLessThan(0.001);
  });
});

describe('cameraImpactShakeOffsetM', () => {
  it('is exactly zero at zero trauma', () => {
    const s = createCameraImpactState();
    s.timeS = 1.234;
    expect(cameraImpactShakeOffsetM(s, CFG)).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('is bounded by shakeMaxOffsetM · trauma²', () => {
    const s = createCameraImpactState();
    s.trauma = 0.5;
    const bound = CFG.shakeMaxOffsetM * 0.25;
    for (let i = 0; i < 40; i++) {
      s.timeS = i * 0.013;
      const off = cameraImpactShakeOffsetM(s, CFG);
      expect(Math.abs(off.x)).toBeLessThanOrEqual(bound + 1e-9);
      expect(Math.abs(off.y)).toBeLessThanOrEqual(bound + 1e-9);
      expect(Math.abs(off.z)).toBeLessThanOrEqual(bound + 1e-9);
    }
  });

  it('quadratic trauma curve: half trauma → quarter shake amplitude bound', () => {
    const s = createCameraImpactState();
    s.timeS = 0;
    s.trauma = 1;
    expect(Math.abs(cameraImpactShakeOffsetM(s, CFG).x)).toBeLessThan(1e-9);
    s.timeS = 1 / (4 * CFG.shakeFrequencyHz); // quarter period → peak
    const full = Math.abs(cameraImpactShakeOffsetM(s, CFG).x);
    s.trauma = 0.5;
    const half = Math.abs(cameraImpactShakeOffsetM(s, CFG).x);
    expect(half).toBeCloseTo(full * 0.25, 6);
  });

  it('axes oscillate out of phase (not all equal mid-cycle)', () => {
    const s = createCameraImpactState();
    s.trauma = 1;
    s.timeS = 0.031;
    const off = cameraImpactShakeOffsetM(s, CFG);
    const vals = [off.x, off.y, off.z];
    expect(new Set(vals).size).toBeGreaterThan(1);
  });
});

describe('damageImpactScale', () => {
  it('maps a 25-stability hit to full strength', () => {
    expect(damageImpactScale(25)).toBe(1);
  });

  it('maps bigger hits capped at 1', () => {
    expect(damageImpactScale(40)).toBe(1);
  });

  it('floors small grazes at 0.25', () => {
    expect(damageImpactScale(2)).toBe(0.25);
  });

  it('scales mid hits proportionally', () => {
    expect(damageImpactScale(10)).toBeCloseTo(0.4, 10);
  });

  it('treats zero/negative amounts as the floor (still feedback)', () => {
    expect(damageImpactScale(0)).toBe(0.25);
    expect(damageImpactScale(-5)).toBe(0.25);
  });
});
