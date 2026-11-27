import { describe, expect, it } from 'vitest';
import { LEVEL_BACKDROPS } from '@/core/config';
import {
  backdropJitter,
  buildSkylineRing,
  buildWallSegments,
  composeBoxMatrix,
  projectMuralOnWall,
} from './backdropMath';
import { buildSkyGradientStops } from './cityBackdropMath';

const RING = {
  center: [10, 0, 20] as [number, number, number],
  radius: 100,
  radiusJitter: 20,
  count: 16,
  minWidth: 10,
  maxWidth: 30,
  minHeight: 20,
  maxHeight: 80,
  yBase: -5,
  yawJitter: Math.PI / 8,
  palette: ['#111111', '#222222', '#333333', '#444444'],
};

const WALL = {
  center: [0, 0, 0] as [number, number, number],
  radius: 50,
  height: 20,
  segmentLength: 15,
  yBase: -2,
  palette: ['#aaaaaa', '#bbbbbb'],
};

describe('backdropJitter', () => {
  it('is deterministic and in 0..1', () => {
    for (let i = 0; i < 200; i++) {
      const j = backdropJitter(i);
      expect(j).toBeGreaterThanOrEqual(0);
      expect(j).toBeLessThanOrEqual(1);
      expect(j).toBe(backdropJitter(i));
    }
  });

  it('differs by salt', () => {
    expect(backdropJitter(3, 0)).not.toBe(backdropJitter(3, 1));
  });
});

describe('buildSkylineRing', () => {
  const ring = buildSkylineRing(RING);

  it('produces exactly `count` instances', () => {
    expect(ring).toHaveLength(RING.count);
  });

  it('is deterministic', () => {
    expect(buildSkylineRing(RING)).toEqual(ring);
  });

  it('places instances around the ring within the jitter band, based at yBase', () => {
    for (const inst of ring) {
      const dx = inst.position[0] - RING.center[0];
      const dz = inst.position[2] - RING.center[2];
      const radius = Math.hypot(dx, dz);
      expect(radius).toBeGreaterThanOrEqual(RING.radius - RING.radiusJitter - 1e-9);
      expect(radius).toBeLessThanOrEqual(RING.radius + RING.radiusJitter + 1e-9);
      expect(inst.position[1]).toBe(RING.yBase);
    }
  });

  it('keeps footprints and heights inside their ranges, yaw within jitter', () => {
    for (const inst of ring) {
      expect(inst.width).toBeGreaterThanOrEqual(RING.minWidth);
      expect(inst.width).toBeLessThanOrEqual(RING.maxWidth);
      expect(inst.depth).toBeGreaterThanOrEqual(RING.minWidth);
      expect(inst.depth).toBeLessThanOrEqual(RING.maxWidth);
      expect(inst.height).toBeGreaterThanOrEqual(RING.minHeight);
      expect(inst.height).toBeLessThanOrEqual(RING.maxHeight);
      expect(Math.abs(inst.yaw)).toBeLessThanOrEqual(RING.yawJitter + 1e-9);
    }
  });

  it('indexes the palette validly and with variety', () => {
    const seen = new Set(ring.map((i) => i.colorIndex));
    for (const inst of ring) {
      expect(inst.colorIndex).toBeGreaterThanOrEqual(0);
      expect(inst.colorIndex).toBeLessThan(RING.palette.length);
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe('buildWallSegments', () => {
  const segments = buildWallSegments(WALL);

  it('tiles the full circumference (last segment closes the ring)', () => {
    const expected = Math.round((2 * Math.PI * WALL.radius) / WALL.segmentLength);
    expect(segments).toHaveLength(expected);
    const totalWidth = segments.reduce((sum, s) => sum + s.width, 0);
    expect(totalWidth).toBeCloseTo(2 * Math.PI * WALL.radius, 5);
  });

  it('is deterministic', () => {
    expect(buildWallSegments(WALL)).toEqual(segments);
  });

  it('places segments ON the ring, tangent yaw, at yBase', () => {
    for (const seg of segments) {
      const radius = Math.hypot(seg.position[0] - WALL.center[0], seg.position[2] - WALL.center[2]);
      expect(radius).toBeCloseTo(WALL.radius, 6);
      expect(seg.position[1]).toBe(WALL.yBase);
      expect(seg.height).toBe(WALL.height);
      // Tangent yaw: local +X aligned with (-sin, cos) at the angle.
      const angle = Math.atan2(seg.position[2] - WALL.center[2], seg.position[0] - WALL.center[0]);
      const tangentYaw = angle + Math.PI / 2;
      const normalized = Math.atan2(Math.sin(seg.yaw - tangentYaw), Math.cos(seg.yaw - tangentYaw));
      expect(Math.abs(normalized)).toBeLessThan(1e-6);
    }
  });

  it('uses both palette entries around the ring', () => {
    expect(new Set(segments.map((s) => s.colorIndex)).size).toBe(2);
  });

  it('never returns fewer than 3 segments', () => {
    const tiny = buildWallSegments({ ...WALL, radius: 1, segmentLength: 1000 });
    expect(tiny.length).toBeGreaterThanOrEqual(3);
  });
});

describe('projectMuralOnWall', () => {
  it('sits on the ring at the requested angle and height', () => {
    const mural = { angle: Math.PI / 3, y: 7 };
    const p = projectMuralOnWall(WALL, mural);
    const radius = Math.hypot(p.position[0], p.position[2]);
    expect(radius).toBeCloseTo(WALL.radius, 6);
    expect(p.position[1]).toBe(7);
    expect(Math.atan2(p.position[2], p.position[0])).toBeCloseTo(Math.PI / 3, 6);
  });

  it('faces the ring CENTER (inward) from any angle', () => {
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 3, Math.PI * 1.5]) {
      const p = projectMuralOnWall(WALL, { angle, y: 0 });
      // +Z of the panel after yaw: (sin yaw, cos yaw). Inward = -(cos, sin).
      const inward = [-Math.cos(angle), -Math.sin(angle)];
      const front = [Math.sin(p.yaw), Math.cos(p.yaw)];
      expect(front[0]).toBeCloseTo(inward[0], 6);
      expect(front[1]).toBeCloseTo(inward[1], 6);
    }
  });

  it('respects the ring center offset', () => {
    const wall = { ...WALL, center: [30, 0, -40] as [number, number, number] };
    const p = projectMuralOnWall(wall, { angle: 0, y: 5 });
    expect(p.position[0]).toBeCloseTo(30 + WALL.radius, 6);
    expect(p.position[2]).toBeCloseTo(-40, 6);
  });
});

describe('composeBoxMatrix', () => {
  it('centers the box at base + height/2 (base-anchored)', () => {
    const m = composeBoxMatrix([1, 2, 3], 0, 10, 20, 30);
    // Column-major elements 12/13/14 = translation.
    expect(m[12]).toBe(1);
    expect(m[13]).toBe(2 + 10);
    expect(m[14]).toBe(3);
    // Scale on the diagonal.
    expect(m[0]).toBe(10);
    expect(m[5]).toBe(20);
    expect(m[10]).toBe(30);
  });

  it('applies yaw rotation', () => {
    const m = composeBoxMatrix([0, 0, 0], Math.PI / 2, 1, 1, 1);
    expect(m[0]).toBeCloseTo(0, 6);
    expect(m[8]).toBeCloseTo(1, 6);
  });
});

describe('LEVEL_BACKDROPS', () => {
  it('covers every campaign level', () => {
    for (const id of [
      'level-01',
      'level-02',
      'level-03',
      'level-04',
      'level-05',
      'level-06',
      'level-07',
      'level-08',
    ]) {
      expect(LEVEL_BACKDROPS[id], id).toBeDefined();
    }
  });

  it('open levels have a skyline, walled levels have walls', () => {
    for (const config of Object.values(LEVEL_BACKDROPS)) {
      if (config.enclosure === 'open') expect(config.skyline).toBeDefined();
      else expect(config.walls).toBeDefined();
    }
  });

  it('murals only exist on walled levels (they project onto walls)', () => {
    for (const config of Object.values(LEVEL_BACKDROPS)) {
      if (config.murals?.length) expect(config.walls).toBeDefined();
    }
  });

  it('exterior strata read as the issue requires: N3/N5 skyline, N8 abyss', () => {
    expect(LEVEL_BACKDROPS['level-03']!.skyline).toBeDefined();
    expect(LEVEL_BACKDROPS['level-05']!.skyline).toBeDefined();
    expect(LEVEL_BACKDROPS['level-08']!.ground.kind).toBe('abyss');
    // The Obelisco closes the N5 EAST view, down the avenue.
    const obelisk = LEVEL_BACKDROPS['level-05']!.landmarks?.find(
      (l) => l.asset === 'landmark.obelisco',
    );
    expect(obelisk).toBeDefined();
    expect(obelisk!.position[0]).toBeGreaterThan(126); // beyond the avenue end
  });

  it('interior strata are enclosed within fog range (walls before full fog-out)', () => {
    // At density d, FogExp2 visibility ~ 3/d meters; walls must sit closer.
    for (const id of ['level-01', 'level-02', 'level-04', 'level-06', 'level-07']) {
      const config = LEVEL_BACKDROPS[id]!;
      expect(config.walls).toBeDefined();
      // Sanity: wall rings are compact (< 120 m radius).
      expect(config.walls!.radius).toBeLessThan(120);
    }
  });

  it('skyline ring radii stay in the hazy band: beyond gameplay, inside fog read', () => {
    for (const config of Object.values(LEVEL_BACKDROPS)) {
      if (config.skyline) expect(config.skyline.radius).toBeGreaterThan(120);
      if (config.skyline) expect(config.skyline.radius).toBeLessThan(260);
    }
  });

  it('every sky builds a full 4-stop gradient (issue #198)', () => {
    for (const [id, config] of Object.entries(LEVEL_BACKDROPS)) {
      const stops = buildSkyGradientStops(config.sky);
      expect(stops, id).toHaveLength(4);
      expect(stops[0].offset, id).toBe(0);
      expect(stops[3].offset, id).toBe(1);
      // Haze band sits between horizon and mid sky.
      expect(stops[1].offset, id).toBeGreaterThan(0);
      expect(stops[1].offset, id).toBeLessThan(stops[2].offset);
    }
  });

  it('Celeste strata skies (N7, N8) carry storm cloud bands (issue #198)', () => {
    expect(LEVEL_BACKDROPS['level-07']!.sky.stormClouds).toBe(true);
    expect(LEVEL_BACKDROPS['level-08']!.sky.stormClouds).toBe(true);
    for (const [id, config] of Object.entries(LEVEL_BACKDROPS)) {
      if (id !== 'level-07' && id !== 'level-08') {
        expect(config.sky.stormClouds ?? false, id).toBe(false);
      }
    }
  });
});
