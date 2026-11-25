import { describe, expect, it } from 'vitest';
import {
  createCarrierCycle,
  createCarrierOrbit,
  carrierOrbitPoint,
  carrierOrbitTangentVelocity,
  inheritCarrierVelocity,
  isRidingCarrier,
  resolveCarrierRide,
  spinCarrierRider,
  tickCarrierCycle,
  tickCarrierOrbit,
  type CarrierCycleConfig,
  type CarrierCycleState,
  type CarrierDeck,
  type CarrierOrbitConfig,
  isRidingAnnulus,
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

describe('carrier orbit — circular trajectory (RF-134 part II)', () => {
  const ORBIT: CarrierOrbitConfig = {
    centerX: 3,
    centerZ: -2,
    radius: 4,
    angularSpeed: 1.2,
    startAngle: 0,
  };

  it('starts at the configured start angle', () => {
    const state = createCarrierOrbit({ ...ORBIT, startAngle: Math.PI / 3 });
    expect(state.angle).toBeCloseTo(Math.PI / 3, 12);
    expect(state.angularVelocity).toBe(ORBIT.angularSpeed);
  });

  it('keeps the support point on the circle at constant |ω|r speed', () => {
    const state = createCarrierOrbit(ORBIT);
    for (let i = 0; i < 600; i++) {
      tickCarrierOrbit(state, ORBIT, 1 / 60);
      const p = carrierOrbitPoint(ORBIT.centerX, ORBIT.centerZ, ORBIT.radius, state.angle);
      const dist = Math.hypot(p.x - ORBIT.centerX, p.z - ORBIT.centerZ);
      expect(dist).toBeCloseTo(ORBIT.radius, 9);
    }
  });

  it('matches the analytic position after a known elapsed time', () => {
    const state = createCarrierOrbit(ORBIT);
    const dt = 1 / 60;
    for (let i = 0; i < 120; i++) tickCarrierOrbit(state, ORBIT, dt);
    const elapsed = 120 * dt; // 2 s
    const expected = ORBIT.angularSpeed * elapsed;
    expect(state.angle).toBeCloseTo(expected % (Math.PI * 2), 9);
    const p = carrierOrbitPoint(ORBIT.centerX, ORBIT.centerZ, ORBIT.radius, state.angle);
    expect(p.x).toBeCloseTo(ORBIT.centerX + ORBIT.radius * Math.cos(expected), 9);
    expect(p.z).toBeCloseTo(ORBIT.centerZ + ORBIT.radius * Math.sin(expected), 9);
  });

  it('tangent velocity equals ω × r: perpendicular to the radius, |v| = |ω|·r', () => {
    const angle = 0.7;
    const v = carrierOrbitTangentVelocity(ORBIT.radius, ORBIT.angularSpeed, angle);
    // Magnitude.
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(Math.abs(ORBIT.angularSpeed) * ORBIT.radius, 9);
    // Perpendicular to the radius (dot product = 0).
    const rx = Math.cos(angle);
    const rz = Math.sin(angle);
    expect(v.x * rx + v.z * rz).toBeCloseTo(0, 9);
    // Points along increasing θ.
    expect(v.x).toBeCloseTo(-ORBIT.angularSpeed * ORBIT.radius * Math.sin(angle), 9);
    expect(v.z).toBeCloseTo(ORBIT.angularSpeed * ORBIT.radius * Math.cos(angle), 9);
  });

  it('reverses direction with a negative angular speed', () => {
    const config = { ...ORBIT, angularSpeed: -0.8 };
    const state = createCarrierOrbit(config);
    tickCarrierOrbit(state, config, 1 / 60);
    expect(state.angle).toBeCloseTo(2 * Math.PI - 0.8 / 60, 9);
    expect(state.angularVelocity).toBe(-0.8);
  });

  it('wraps the angle to [0, 2π) and stays deterministic', () => {
    const a = createCarrierOrbit(ORBIT);
    const b = createCarrierOrbit(ORBIT);
    for (let i = 0; i < 3600; i++) {
      tickCarrierOrbit(a, ORBIT, 1 / 60);
      tickCarrierOrbit(b, ORBIT, 1 / 60);
      expect(a.angle).toBe(b.angle);
      expect(a.angle).toBeGreaterThanOrEqual(0);
      expect(a.angle).toBeLessThan(Math.PI * 2);
    }
  });

  it('ignores non-positive deltas (paused frame, RF-137)', () => {
    const state = createCarrierOrbit(ORBIT);
    tickCarrierOrbit(state, ORBIT, 0);
    tickCarrierOrbit(state, ORBIT, -0.5);
    expect(state.angle).toBe(0);
  });

  it('a zero-radius orbit spins in place without displacement', () => {
    const config = { ...ORBIT, radius: 0 };
    const state = createCarrierOrbit(config);
    tickCarrierOrbit(state, config, 0.5);
    const p = carrierOrbitPoint(config.centerX, config.centerZ, 0, state.angle);
    expect(p.x).toBeCloseTo(config.centerX, 9);
    expect(p.z).toBeCloseTo(config.centerZ, 9);
  });
});

describe('spinCarrierRider — rigid angular carry on a spinning disc', () => {
  const CX = 10;
  const CZ = -4;
  const OMEGA = 1.5;
  const DT = 1 / 60;

  it('rotates the rider offset exactly onto the circle (radius preserved)', () => {
    const rider = { x: CX + 1.2, z: CZ + 0.8 };
    const spin = spinCarrierRider(CX, CZ, OMEGA, DT, rider.x, rider.z);
    const before = Math.hypot(rider.x - CX, rider.z - CZ);
    const after = Math.hypot(rider.x + spin.deltaX - CX, rider.z + spin.deltaZ - CZ);
    expect(after).toBeCloseTo(before, 9);
  });

  it('does not move the rider on the axis', () => {
    const spin = spinCarrierRider(CX, CZ, OMEGA, DT, CX, CZ);
    expect(spin.deltaX).toBeCloseTo(0, 12);
    expect(spin.deltaZ).toBeCloseTo(0, 12);
    expect(spin.velocityX).toBeCloseTo(0, 12);
    expect(spin.velocityZ).toBeCloseTo(0, 12);
    expect(spin.yawDelta).toBeCloseTo(OMEGA * DT, 12);
  });

  it('delta ≈ velocity · dt for small frames', () => {
    const rider = { x: CX + 2, z: CZ };
    const spin = spinCarrierRider(CX, CZ, OMEGA, DT, rider.x, rider.z);
    const v = carrierOrbitTangentVelocity(2, OMEGA, 0);
    expect(spin.velocityX).toBeCloseTo(v.x, 9);
    expect(spin.velocityZ).toBeCloseTo(v.z, 9);
    expect(spin.deltaZ / DT).toBeCloseTo(v.z, 2);
  });

  it('stays exact for large frames (rotation, not v·dt approximation)', () => {
    const dt = 0.1; // far beyond the RF-137 clamp; radius must still hold
    const rider = { x: CX - 1, z: CZ + 1.5 };
    const spin = spinCarrierRider(CX, CZ, OMEGA, dt, rider.x, rider.z);
    const r = Math.hypot(rider.x - CX, rider.z - CZ);
    const after = Math.hypot(rider.x + spin.deltaX - CX, rider.z + spin.deltaZ - CZ);
    expect(after).toBeCloseTo(r, 9);
  });

  it('carries yaw by ω·dt and reverses with negative ω', () => {
    expect(spinCarrierRider(CX, CZ, OMEGA, DT, CX + 1, CZ).yawDelta).toBeCloseTo(OMEGA * DT, 12);
    expect(spinCarrierRider(CX, CZ, -OMEGA, DT, CX + 1, CZ).yawDelta).toBeCloseTo(-OMEGA * DT, 12);
    expect(spinCarrierRider(CX, CZ, OMEGA, 0, CX + 1, CZ).yawDelta).toBe(0);
  });

  it('matches the point-orbit cycle when the rider sits at a fixed radius', () => {
    // A rider held at radius 4 on the same circle the orbit cycle drives:
    // one tick of each must produce the same world displacement.
    const orbit: CarrierOrbitConfig = { centerX: CX, centerZ: CZ, radius: 4, angularSpeed: OMEGA, startAngle: 0 };
    const state = createCarrierOrbit(orbit);
    const before = carrierOrbitPoint(CX, CZ, 4, state.angle);
    tickCarrierOrbit(state, orbit, DT);
    const after = carrierOrbitPoint(CX, CZ, 4, state.angle);
    const spin = spinCarrierRider(CX, CZ, OMEGA, DT, before.x, before.z);
    expect(after.x - before.x).toBeCloseTo(spin.deltaX, 9);
    expect(after.z - before.z).toBeCloseTo(spin.deltaZ, 9);
  });
});

// ---------------------------------------------------------------------------
// Frequency governance — speedScale (E11 N3, SPEC 03 §6 / RF-016)
// ---------------------------------------------------------------------------

describe('carrier cycle — speedScale slowdown', () => {
  const DT = 1 / 60;

  /** Advances a linear cycle with a per-tick scale, collecting positions. */
  function runScaled(scale: number, seconds: number): CarrierCycleState[] {
    const config: CarrierCycleConfig = { ...LINEAR, dwellS: 0 };
    const state = createCarrierCycle(config);
    const samples: CarrierCycleState[] = [];
    const steps = Math.round(seconds / DT);
    for (let i = 0; i < steps; i++) {
      samples.push({ ...tickCarrierCycle(state, config, DT, scale) });
    }
    return samples;
  }

  it('slows the cycle: at scale 0.5 the full-speed travel takes twice as long', () => {
    const full = runScaled(1, 10);
    const half = runScaled(0.5, 20);
    // Same eased profile shape: full speed first reaches the target by t≈6 s
    // within its window; half speed reaches the same extreme in the doubled
    // window and not before half of it.
    const fullArrival = full.findIndex((s) => s.position === LINEAR.target);
    const halfArrival = half.findIndex((s) => s.position === LINEAR.target);
    expect(fullArrival).toBeGreaterThan(0);
    expect(halfArrival).toBeGreaterThan(0);
    expect(halfArrival / fullArrival).toBeGreaterThan(1.7);
    expect(halfArrival / fullArrival).toBeLessThan(2.3);
  });

  it('scale 0 freezes the cycle exactly in place', () => {
    const config: CarrierCycleConfig = { ...LINEAR, dwellS: 0 };
    const state = createCarrierCycle(config);
    // Move a bit first, then freeze.
    for (let i = 0; i < 30; i++) tickCarrierCycle(state, config, DT, 1);
    const frozen = state.position;
    for (let i = 0; i < 60; i++) tickCarrierCycle(state, config, DT, 0);
    expect(state.position).toBe(frozen);
    expect(state.direction).toBe(1);
  });

  it('resumes seamlessly after a freeze (velocity re-eases from 0)', () => {
    const config: CarrierCycleConfig = { ...LINEAR, dwellS: 0 };
    const state = createCarrierCycle(config);
    const before = tickCarrierCycle(state, config, DT, 1).position;
    for (let i = 0; i < 20; i++) tickCarrierCycle(state, config, DT, 0);
    const after = tickCarrierCycle(state, config, DT, 1).position;
    // First resumed step re-accelerates from zero: smaller than cruise·dt.
    expect(after).toBeGreaterThan(before);
    expect(after - before).toBeLessThan(LINEAR.cruiseSpeed * DT);
  });

  it('negative scales clamp to a full stop (no reverse motion)', () => {
    const config: CarrierCycleConfig = { ...LINEAR, dwellS: 0 };
    const state = createCarrierCycle(config);
    tickCarrierCycle(state, config, DT, 1);
    const p = state.position;
    tickCarrierCycle(state, config, DT, -2);
    expect(state.position).toBe(p);
  });

  it('is deterministic under a variable scale (slowdown mid-flight)', () => {
    const config: CarrierCycleConfig = { ...LINEAR, dwellS: 0 };
    const runVar = () => {
      const state = createCarrierCycle(config);
      const out: number[] = [];
      const scales = [1, 1, 0.3, 0.3, 0, 1, 0.5];
      for (let i = 0; i < scales.length * 20; i++) {
        tickCarrierCycle(state, config, DT, scales[i % scales.length]);
        out.push(+state.position.toFixed(9));
      }
      return out;
    };
    expect(runVar()).toEqual(runVar());
  });
});

describe('carrier orbit — speedScale slowdown', () => {
  const ORBIT: CarrierOrbitConfig = {
    centerX: 0,
    centerZ: 0,
    radius: 3,
    angularSpeed: 1.2,
    startAngle: 0,
  };

  it('scales the angular step (half speed ⇒ half the sweep)', () => {
    const a = createCarrierOrbit(ORBIT);
    const b = createCarrierOrbit(ORBIT);
    tickCarrierOrbit(a, ORBIT, 1 / 60, 1);
    tickCarrierOrbit(b, ORBIT, 1 / 60, 0.5);
    expect(b.angle).toBeCloseTo(a.angle / 2, 12);
    expect(b.angularVelocity).toBeCloseTo(ORBIT.angularSpeed * 0.5, 12);
  });

  it('scale 0 freezes the spin and reports zero angular velocity', () => {
    const state = createCarrierOrbit(ORBIT);
    tickCarrierOrbit(state, ORBIT, 1 / 60, 1);
    const angle = state.angle;
    tickCarrierOrbit(state, ORBIT, 1 / 60, 0);
    expect(state.angle).toBe(angle);
    expect(state.angularVelocity).toBe(0);
  });

  it('negative scales clamp to a frozen spin', () => {
    const state = createCarrierOrbit(ORBIT);
    tickCarrierOrbit(state, ORBIT, 1 / 60, -1);
    expect(state.angle).toBe(0);
    expect(state.angularVelocity).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// isRidingAnnulus (boss ring-walkways, SPEC 08 §6 — E16 part 3)
// ---------------------------------------------------------------------------

describe('isRidingAnnulus', () => {
  const deck = { centerX: 0, centerZ: 0, topY: 0.3, innerRadiusM: 6, outerRadiusM: 9 };

  it('accepts a rider standing on the band at any angle', () => {
    expect(isRidingAnnulus({ x: 7.5, y: 0.3, z: 0 }, deck, 1.2)).toBe(true);
    expect(isRidingAnnulus({ x: 0, y: 0.3, z: -8.9 }, deck, 1.2)).toBe(true);
  });

  it('accepts the boarding margin just past the edges', () => {
    expect(isRidingAnnulus({ x: 9.3, y: 0.3, z: 0 }, deck, 1.2)).toBe(true);
    expect(isRidingAnnulus({ x: 5.7, y: 0.3, z: 0 }, deck, 1.2)).toBe(true);
  });

  it('rejects a rider beyond the outer margin (the fall gap)', () => {
    expect(isRidingAnnulus({ x: 9.8, y: 0.3, z: 0 }, deck, 1.2)).toBe(false);
    expect(isRidingAnnulus({ x: 5.0, y: 0.3, z: 0 }, deck, 1.2)).toBe(false);
  });

  it('rejects a rider inside the annulus hole', () => {
    expect(isRidingAnnulus({ x: 2, y: 0.3, z: 0 }, deck, 1.2)).toBe(false);
  });

  it('applies the same vertical band contract as isRidingCarrier', () => {
    expect(isRidingAnnulus({ x: 7.5, y: 0.05, z: 0 }, deck, 1.2)).toBe(true); // topY - 0.25
    expect(isRidingAnnulus({ x: 7.5, y: 1.5, z: 0 }, deck, 1.2)).toBe(true); // topY + 1.2
    expect(isRidingAnnulus({ x: 7.5, y: 0.0, z: 0 }, deck, 1.2)).toBe(false); // below band
    expect(isRidingAnnulus({ x: 7.5, y: 2.0, z: 0 }, deck, 1.2)).toBe(false); // jumped out
  });
});
