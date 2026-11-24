import { describe, expect, it } from 'vitest';
import {
  WADE_MAX_DEPTH_M,
  WADE_SPEED_SCALE,
  createWaterLevel,
  floatDeckCenterY,
  probeWadeDepth,
  wadeSpeedScale,
  tickWaterLevel,
  type WaterChamberConfig,
  type WaterLevelState,
} from './waterLevel';

const CHAMBER: WaterChamberConfig = { minLevel: 0, maxLevel: 10, rate: 1 };

function tickMany(
  state: WaterLevelState,
  config: WaterChamberConfig,
  dt: number,
  pump: -1 | 0 | 1,
  frames: number,
): WaterLevelState {
  for (let i = 0; i < frames; i += 1) tickWaterLevel(state, config, dt, pump);
  return state;
}

describe('waterLevel', () => {
  it('starts at the (clamped) start level, holding', () => {
    expect(createWaterLevel(CHAMBER, 4)).toMatchObject({ level: 4, velocity: 0, direction: 0 });
    expect(createWaterLevel(CHAMBER, -3).level).toBe(0);
    expect(createWaterLevel(CHAMBER, 99).level).toBe(10);
  });

  it('fills at the config rate', () => {
    const state = createWaterLevel(CHAMBER, 2);
    tickMany(state, CHAMBER, 0.1, 1, 10);
    expect(state.level).toBeCloseTo(3, 6);
    expect(state.velocity).toBe(CHAMBER.rate);
    expect(state.direction).toBe(1);
  });

  it('drains at the config rate', () => {
    const state = createWaterLevel(CHAMBER, 5);
    tickMany(state, CHAMBER, 0.1, -1, 10);
    expect(state.level).toBeCloseTo(4, 6);
    expect(state.direction).toBe(-1);
  });

  it('holds (velocity 0, level frozen)', () => {
    const state = createWaterLevel(CHAMBER, 5);
    tickMany(state, CHAMBER, 0.1, 0, 10);
    expect(state.level).toBe(5);
    expect(state.velocity).toBe(0);
    expect(state.direction).toBe(0);
  });

  it('clamps at maxLevel while filling and reports zero velocity there', () => {
    const state = createWaterLevel(CHAMBER, 9.5);
    tickMany(state, CHAMBER, 0.1, 1, 20);
    expect(state.level).toBe(CHAMBER.maxLevel);
    expect(state.velocity).toBe(0);
  });

  it('clamps at minLevel while draining and reports zero velocity there', () => {
    const state = createWaterLevel(CHAMBER, 0.5);
    tickMany(state, CHAMBER, 0.1, -1, 20);
    expect(state.level).toBe(CHAMBER.minLevel);
    expect(state.velocity).toBe(0);
  });

  it('resumes after reaching a clamp when the pump sense flips', () => {
    const state = createWaterLevel(CHAMBER, 0);
    tickMany(state, CHAMBER, 0.1, -1, 5);
    expect(state.level).toBe(0);
    tickMany(state, CHAMBER, 0.1, 1, 5);
    expect(state.level).toBeCloseTo(0.5, 6);
    expect(state.velocity).toBe(CHAMBER.rate);
  });

  it('ignores non-positive deltas (paused frame, RF-137)', () => {
    const state = createWaterLevel(CHAMBER, 5);
    tickWaterLevel(state, CHAMBER, 0, 1);
    tickWaterLevel(state, CHAMBER, -1, 1);
    expect(state.level).toBe(5);
  });

  it('degenerate rate (<= 0) holds the level', () => {
    const state = createWaterLevel(CHAMBER, 5);
    tickMany(state, { ...CHAMBER, rate: 0 }, 0.1, 1, 5);
    expect(state.level).toBe(5);
    expect(state.velocity).toBe(0);
  });

  it('is deterministic: same inputs, same result', () => {
    const a = tickMany(createWaterLevel(CHAMBER, 1), CHAMBER, 1 / 60, 1, 60 * 3);
    const b = tickMany(createWaterLevel(CHAMBER, 1), CHAMBER, 1 / 60, 1, 60 * 3);
    expect(a.level).toBe(b.level);
  });

  it('maps floating decks draft meters below the surface', () => {
    expect(floatDeckCenterY(7.5, 0.2)).toBeCloseTo(7.3, 6);
    expect(floatDeckCenterY(0, 0.3)).toBe(-0.3);
  });

  it('keeps the SPEC 09 N4 wade-rule constants', () => {
    expect(WADE_MAX_DEPTH_M).toBe(0.5);
    expect(WADE_SPEED_SCALE).toBeCloseTo(0.6, 6);
  });
});

describe('wade probe (SPEC 09 §N4 water rule, movement side)', () => {
  const SHEET = { centerX: 0, centerZ: 0, halfX: 4, halfZ: 3, floorY: 0 };

  it('returns 0 outside the sheet footprint', () => {
    expect(probeWadeDepth(SHEET, 0.3, 4.5, 0, 0)).toBe(0);
    expect(probeWadeDepth(SHEET, 0.3, 0, 0, 3.5)).toBe(0);
    // Edge is inclusive (inside).
    expect(probeWadeDepth(SHEET, 0.3, 4, 0, 0)).toBeCloseTo(0.3, 6);
  });

  it('measures submersion from the feet while inside', () => {
    expect(probeWadeDepth(SHEET, 0.3, 1, 0, 1)).toBeCloseTo(0.3, 6);
    // Feet above the surface = dry even inside the footprint.
    expect(probeWadeDepth(SHEET, 0.3, 1, 0.4, 1)).toBe(0);
  });

  it('never returns a negative depth', () => {
    expect(probeWadeDepth(SHEET, -0.2, 0, 0, 0)).toBe(0);
  });

  it('scales speed only while submerged (60 % wade, dry = 1)', () => {
    expect(wadeSpeedScale(0)).toBe(1);
    expect(wadeSpeedScale(0.01)).toBe(WADE_SPEED_SCALE);
    expect(wadeSpeedScale(WADE_MAX_DEPTH_M)).toBe(WADE_SPEED_SCALE);
  });
});
