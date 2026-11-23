import { describe, expect, it } from 'vitest';
import {
  createCarrierCycle,
  inheritCarrierVelocity,
  isRidingCarrier,
  resolveCarrierRide,
  tickCarrierCycle,
  type CarrierCycleConfig,
  type CarrierCycleState,
  type CarrierDeck,
} from './carrier';

const LINEAR: CarrierCycleConfig = {
  origin: 0,
  target: 10,
  cruiseSpeed: 2,
  accel: 1,
  dwellS: 1,
  initialDirection: 1,
};

/** Integrates the cycle for `seconds`, collecting samples after each tick. */
function run(
  config: CarrierCycleConfig,
  seconds: number,
  dt = 1 / 60,
): CarrierCycleState[] {
  const state = createCarrierCycle(config);
  const samples: CarrierCycleState[] = [];
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    samples.push({ ...tickCarrierCycle(state, config, dt) });
  }
  return samples;
}

describe('carrier cycle — linear A↔B', () => {
  it('starts at origin with zero velocity and the configured direction', () => {
    const state = createCarrierCycle(LINEAR);
    expect(state.position).toBe(0);
    expect(state.velocity).toBe(0);
    expect(state.direction).toBe(1);
    expect(state.dwellRemaining).toBe(0);
  });

  it('reaches the far extreme and never overshoots it', () => {
    const samples = run(LINEAR, 12);
    const maxX = Math.max(...samples.map((s) => s.position));
    expect(maxX).toBeCloseTo(LINEAR.target, 6);
  });

  it('ping-pongs: direction flips at each extreme', () => {
    const samples = run(LINEAR, 30);
    const firstFlip = samples.findIndex((s) => s.direction === -1);
    expect(firstFlip).toBeGreaterThan(0);
    // After a full period the carrier has visited the origin extreme again.
    const minY = Math.min(...samples.map((s) => s.position));
    expect(minY).toBeCloseTo(LINEAR.origin, 6);
  });

  it('dwells at each extreme with zero velocity', () => {
    const config = { ...LINEAR, dwellS: 0.5 };
    const samples = run(config, 12);
    const arrivalIdx = samples.findIndex((s) => s.position === LINEAR.target);
    expect(arrivalIdx).toBeGreaterThan(0);
    // The arrival sample starts the dwell; next ticks hold position, v = 0.
    expect(samples[arrivalIdx].velocity).toBe(0);
    expect(samples[arrivalIdx].dwellRemaining).toBeGreaterThan(0);
    const dwellSamples = samples.slice(arrivalIdx, arrivalIdx + Math.floor(0.5 * 60));
    for (const s of dwellSamples) {
      expect(s.position).toBe(LINEAR.target);
      expect(s.velocity).toBe(0);
    }
  });

  it('eases: cruise speed is reached gradually, not instantly', () => {
    const samples = run({ ...LINEAR, dwellS: 0 }, 3);
    // After 0.5 s at accel 1 m/s² the speed must still be below cruise 2 m/s.
    const early = samples[Math.floor(0.5 * 60) - 1];
    expect(early.velocity).toBeGreaterThan(0.3);
    expect(early.velocity).toBeLessThan(LINEAR.cruiseSpeed);
    // It eventually cruises at the configured speed.
    const cruise = samples.filter((s) => s.velocity > LINEAR.cruiseSpeed - 1e-6);
    expect(cruise.length).toBeGreaterThan(0);
  });

  it('decelerates into the extreme: arrival speed is near zero', () => {
    const samples = run({ ...LINEAR, dwellS: 0 }, 12);
    const arrivalIdx = samples.findIndex((s) => s.position === LINEAR.target);
    const before = samples.slice(Math.max(0, arrivalIdx - 6), arrivalIdx);
    for (const s of before) {
      expect(s.velocity).toBeLessThan(LINEAR.cruiseSpeed);
    }
    expect(samples[arrivalIdx].velocity).toBe(0);
  });

  it('is deterministic: same inputs, same samples', () => {
    const a = run(LINEAR, 5);
    const b = run(LINEAR, 5);
    expect(a).toEqual(b);
  });

  it('supports reversed tracks (B lower than A)', () => {
    const config: CarrierCycleConfig = { ...LINEAR, origin: 4, target: 0 };
    const samples = run(config, 12);
    const minX = Math.min(...samples.map((s) => s.position));
    expect(minX).toBeCloseTo(0, 6);
  });

  it('supports negative initial direction (away from target first)', () => {
    const config: CarrierCycleConfig = { ...LINEAR, initialDirection: -1 };
    const samples = run(config, 12);
    const minY = Math.min(...samples.map((s) => s.position));
    // Direction −1 heads to the origin extreme (0), then flips to target.
    expect(minY).toBeCloseTo(0, 6);
    expect(Math.max(...samples.map((s) => s.position))).toBeCloseTo(10, 6);
  });

  it('freezes a zero-length track in place', () => {
    const config: CarrierCycleConfig = { ...LINEAR, origin: 3, target: 3 };
    const samples = run(config, 2);
    for (const s of samples) {
      expect(s.position).toBe(3);
      expect(s.velocity).toBe(0);
    }
  });

  it('ignores non-positive deltas (paused frame, RF-137)', () => {
    const state = createCarrierCycle(LINEAR);
    tickCarrierCycle(state, LINEAR, 0);
    expect(state.position).toBe(0);
    tickCarrierCycle(state, LINEAR, -0.1);
    expect(state.position).toBe(0);
  });

  it('advances consistently under a large single step (clamped delta)', () => {
    // A 0.1 s step (the RF-137 clamp) must land near where 6×(1/60) lands.
    const fine = run(LINEAR, 0.1, 1 / 60);
    const coarseState = createCarrierCycle(LINEAR);
    tickCarrierCycle(coarseState, LINEAR, 0.1);
    expect(Math.abs(fine[fine.length - 1].position - coarseState.position)).toBeLessThan(0.02);
  });
});

describe('carrier cycle — vertical', () => {
  const VERTICAL: CarrierCycleConfig = {
    origin: 1,
    target: 5,
    cruiseSpeed: 1.5,
    accel: 2,
    dwellS: 0.8,
    initialDirection: 1,
  };

  it('is axis-agnostic: the same math drives Y travel', () => {
    const samples = run(VERTICAL, 10);
    const maxY = Math.max(...samples.map((s) => s.position));
    const minY = Math.min(...samples.map((s) => s.position));
    expect(maxY).toBeCloseTo(5, 6);
    expect(minY).toBeCloseTo(1, 6);
  });

  it('dwell at the top extreme holds altitude with zero velocity', () => {
    const samples = run(VERTICAL, 8);
    const topIdx = samples.findIndex((s) => s.position === 5 && s.dwellRemaining > 0);
    expect(topIdx).toBeGreaterThan(0);
    const hold = samples[topIdx];
    expect(hold.velocity).toBe(0);
  });
});

describe('isRidingCarrier (carry band, SPEC 13 §5)', () => {
  const deck: CarrierDeck = {
    centerX: 0,
    centerZ: 0,
    topY: 1,
    halfX: 2,
    halfZ: 1.5,
    marginX: 0.45,
    marginZ: 0.35,
  };

  it('accepts a rider standing on the deck', () => {
    expect(isRidingCarrier({ x: 0, y: 1.9, z: 0 }, deck, 1.2)).toBe(true);
  });

  it('accepts the boarding tolerance below and beside the deck edge', () => {
    expect(isRidingCarrier({ x: 0, y: 0.8, z: 0 }, deck, 1.2)).toBe(true);
    expect(isRidingCarrier({ x: 2.4, y: 1.5, z: 0 }, deck, 1.2)).toBe(true); // within marginX
  });

  it('rejects a rider above the band (real jump off)', () => {
    expect(isRidingCarrier({ x: 0, y: 1 + 1.3, z: 0 }, deck, 1.2)).toBe(false);
  });

  it('rejects a rider below the band or outside XZ', () => {
    expect(isRidingCarrier({ x: 0, y: 0.7, z: 0 }, deck, 1.2)).toBe(false);
    expect(isRidingCarrier({ x: 2.6, y: 1.5, z: 0 }, deck, 1.2)).toBe(false); // beyond marginX
    expect(isRidingCarrier({ x: 0, y: 1.5, z: 2 }, deck, 1.2)).toBe(false); // beyond marginZ
  });
});

describe('resolveCarrierRide (overlap, SPEC 13 §5.1 req 3)', () => {
  it('returns null with no offers', () => {
    expect(resolveCarrierRide([])).toBeNull();
  });

  it('picks the highest deck under the capsule', () => {
    const low = { carrierId: 'a', deckY: 1, delta: { x: 1, y: 0, z: 0 }, velocity: { x: 1, y: 0, z: 0 } };
    const high = { carrierId: 'b', deckY: 3, delta: { x: 2, y: 0, z: 0 }, velocity: { x: 2, y: 0, z: 0 } };
    expect(resolveCarrierRide([low, high])?.carrierId).toBe('b');
    expect(resolveCarrierRide([high, low])?.carrierId).toBe('b');
  });

  it('resolves exact deck ties stably to the first offer', () => {
    const a = { carrierId: 'a', deckY: 2, delta: { x: 1, y: 0, z: 0 }, velocity: { x: 1, y: 0, z: 0 } };
    const b = { carrierId: 'b', deckY: 2, delta: { x: 2, y: 0, z: 0 }, velocity: { x: 2, y: 0, z: 0 } };
    expect(resolveCarrierRide([a, b])?.carrierId).toBe('a');
  });
});

describe('inheritCarrierVelocity (jump inheritance, SPEC 13 §5.1 req 2)', () => {
  it('adds full carrier velocity when below the cap', () => {
    const out = inheritCarrierVelocity(
      { x: 0, y: 6.93, z: 0 },
      { x: 1.5, y: 0, z: 0.5 },
      2.5,
    );
    expect(out.x).toBeCloseTo(1.5, 6);
    expect(out.z).toBeCloseTo(0.5, 6);
    expect(out.y).toBeCloseTo(6.93, 6);
  });

  it('caps the inherited component at the configured maximum', () => {
    const carrier = { x: 4, y: 0, z: 3 }; // magnitude 5
    const out = inheritCarrierVelocity({ x: 0, y: 6.93, z: 0 }, carrier, 2.5);
    // Inherited vector must have magnitude exactly 2.5, same direction.
    const inherited = { x: out.x, y: out.y - 6.93, z: out.z };
    expect(Math.hypot(inherited.x, inherited.y, inherited.z)).toBeCloseTo(2.5, 6);
    expect(inherited.x / inherited.z).toBeCloseTo(4 / 3, 5);
  });

  it('a zero-velocity carrier leaves the jump unchanged', () => {
    const base = { x: 1, y: 6.93, z: 0 };
    expect(inheritCarrierVelocity(base, { x: 0, y: 0, z: 0 }, 2.5)).toEqual(base);
  });

  it('inherits downward carrier velocity when capped', () => {
    const out = inheritCarrierVelocity(
      { x: 0, y: 6.93, z: 0 },
      { x: 0, y: -1.5, z: 0 },
      2.5,
    );
    expect(out.y).toBeCloseTo(6.93 - 1.5, 6);
  });
});
