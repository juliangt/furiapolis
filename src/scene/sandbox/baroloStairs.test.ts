import { describe, expect, it } from 'vitest';
import {
  BAROLO_STAIR,
  MODULE_TURN_RAD,
  landingPlacement,
  moduleTopPad,
  stackModules,
  stepTransform,
  validateAscent,
  type StairModulePlacement,
} from './baroloStairs';

const FIRST: StairModulePlacement = { core: [7, 0], baseY: 0, yaw0: Math.PI };

describe('baroloStairs (PROP-N7-01 stacking geometry)', () => {
  it('keeps the walkable tread contract (< 0.35 m rise)', () => {
    expect(BAROLO_STAIR.risePerStep).toBeLessThan(0.35);
  });

  it('stacks modules at exactly (8 m, 270°) per level', () => {
    const { modules } = stackModules(FIRST, 3);
    expect(modules).toHaveLength(3);
    expect(modules[1].baseY - modules[0].baseY).toBeCloseTo(BAROLO_STAIR.moduleRise);
    expect(modules[2].yaw0 - modules[1].yaw0).toBeCloseTo(MODULE_TURN_RAD);
    expect(MODULE_TURN_RAD).toBeCloseTo((Math.PI * 3) / 2);
    // Same core: modules spiral around one axis (the visual asset stacks).
    for (const m of modules) expect(m.core).toEqual(FIRST.core);
  });

  it('places tread slabs on the helix: rising monotonically, matching the glTF axis mapping', () => {
    const m = FIRST;
    let prevTop = m.baseY;
    for (let i = 0; i < BAROLO_STAIR.stepsPerModule; i++) {
      const t = stepTransform(m, i);
      const top = t.position[1] + BAROLO_STAIR.stepSlab[1] / 2;
      expect(top).toBeCloseTo(m.baseY + BAROLO_STAIR.risePerStep * (i + 1));
      expect(top).toBeGreaterThan(prevTop);
      prevTop = top;
      // Blender (cos θ, sin θ) → glTF (cos θ, −sin θ); world angle α = yaw0 + θ
      // is carried by rotY = +α (see stepTransform docstring — verified in-browser).
      const a = m.yaw0 + (MODULE_TURN_RAD * (i + 1)) / BAROLO_STAIR.stepsPerModule;
      expect(t.position[0]).toBeCloseTo(m.core[0] + Math.cos(a) * BAROLO_STAIR.midRadius);
      expect(t.position[2]).toBeCloseTo(m.core[1] - Math.sin(a) * BAROLO_STAIR.midRadius);
      expect(t.rotY).toBeCloseTo(a);
    }
  });

  it('lands and top pads sit at the module exit angle, just above the top tread', () => {
    const m = FIRST;
    const landing = landingPlacement(m);
    expect(landing.topY).toBeCloseTo(m.baseY + BAROLO_STAIR.risePerStep * BAROLO_STAIR.stepsPerModule + 0.1);
    const pad = moduleTopPad(m);
    expect(pad.topY).toBeCloseTo(m.baseY + BAROLO_STAIR.risePerStep * BAROLO_STAIR.stepsPerModule);
    // Same exit direction (cos/sin of yaw0 + turn), glTF-mapped.
    const a = m.yaw0 + MODULE_TURN_RAD;
    expect(landing.position[0]).toBeCloseTo(m.core[0] + Math.cos(a) * 4.5);
    expect(landing.position[2]).toBeCloseTo(m.core[1] - Math.sin(a) * 4.5);
    expect(pad.position[0]).toBeCloseTo(m.core[0] + Math.cos(a) * BAROLO_STAIR.midRadius);
  });

  it('validateAscent: green on a sane kill volume + monotonic checkpoints', () => {
    const kill = { position: [27, -1.5, 0] as [number, number, number], size: [80, 2, 24] as [number, number, number] };
    const ok = validateAscent({
      killVolume: kill,
      checkpoints: [
        { id: 'a', position: [0, 0.5, 0] },
        { id: 'b', position: [12, 16, 0] },
        { id: 'c', position: [30, 31.5, 0] },
      ],
    });
    expect(ok).toEqual({ ok: true, errors: [] });
  });

  it('validateAscent: flags checkpoints below/outside the kill volume and descent', () => {
    const kill = { position: [27, -1.5, 0] as [number, number, number], size: [80, 2, 24] as [number, number, number] };
    const bad = validateAscent({
      killVolume: kill,
      checkpoints: [
        { id: 'low', position: [0, -3, 0] }, // below the kill top
        { id: 'outside', position: [500, 10, 0] }, // beyond the XY reach
        { id: 'later', position: [20, 5, 0] }, // lower than 'outside'
      ],
    });
    expect(bad.ok).toBe(false);
    expect(bad.errors.some((e) => e.includes("'low'"))).toBe(true);
    expect(bad.errors.some((e) => e.includes("'outside'"))).toBe(true);
    expect(bad.errors.some((e) => e.includes('not monotonic'))).toBe(true);
  });
});
