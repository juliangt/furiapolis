/**
 * Pure kinematic carrier cycle math (RF-134, SPEC 13 §5.1).
 *
 * Zero three.js / React / Rapier imports: deterministic, fully unit-testable
 * rules only, state held by the caller — same pattern as `harmony.ts` /
 * `frequency.ts`. The scene-side entity (`KinematicCarrier`) maps the scalar
 * cycle onto a world axis and composes; nothing here knows about Rapier.
 *
 * Cycle model: acceleration-eased ping-pong between two scalar extremes
 * (covers `linear` A↔B and `vertical` — they differ only in which world axis
 * the caller maps the scalar onto), with a dwell wait at each extreme
 * (SPEC 13 §5.1: "espera en extremos y easing de arranque/frenado").
 *
 * Carry contract (SPEC 13 §5): the carrier reports its per-frame delta and
 * instantaneous velocity; the player controller adds the delta to its
 * displacement (collision-safe) and inherits the velocity on jump, capped.
 * When two carriers overlap, the one with the highest deck under the player
 * wins (SPEC 13 §5.1 req 3).
 */

// ---------------------------------------------------------------------------
// Cycle: eased ping-pong between two extremes
// ---------------------------------------------------------------------------

/** Scalar cycle configuration (units: meters, seconds). */
export interface CarrierCycleConfig {
  /** Position of extreme A along the drive axis (phase-0 rest position). */
  origin: number;
  /** Position of extreme B along the drive axis. */
  target: number;
  /** Cruise speed between extremes, m/s. */
  cruiseSpeed: number;
  /** Ease-in/ease-out acceleration magnitude, m/s² (must be > 0). */
  accel: number;
  /** Dwell at each extreme, seconds (0 = turn around immediately). */
  dwellS: number;
  /** Initial travel direction: 1 = toward `target`, −1 = toward `origin`. */
  initialDirection?: 1 | -1;
}

/**
 * Mutable cycle state, owned by the entity (frame code mutates refs; never
 * React state). `tickCarrierCycle` advances it in place.
 */
export interface CarrierCycleState {
  /** Current position along the drive axis. */
  position: number;
  /** Instantaneous velocity along the axis, m/s (0 while dwelling). */
  velocity: number;
  /** Current travel direction: 1 = toward `target`, −1 = toward `origin`. */
  direction: 1 | -1;
  /** Remaining dwell time at an extreme, seconds (0 = moving). */
  dwellRemaining: number;
}

/** Creates the initial cycle state (rest at `origin`, moving per direction). */
export function createCarrierCycle(config: CarrierCycleConfig): CarrierCycleState {
  return {
    position: config.origin,
    velocity: 0,
    direction: config.initialDirection ?? 1,
    // Starts moving immediately (no initial dwell at origin).
    dwellRemaining: 0,
  };
}

/** Distance left to the extreme the cycle is currently traveling toward. */
function remainingDistance(state: CarrierCycleState, config: CarrierCycleConfig): number {
  const extreme = state.direction === 1 ? config.target : config.origin;
  return Math.abs(extreme - state.position);
}

/**
 * Advances the cycle by `dt` seconds in place (and returns it for chaining).
 *
 * Profile: dwell (velocity 0) → accelerate toward `cruiseSpeed` → cruise →
 * decelerate once the braking distance (v² / 2a) fits the remaining travel →
 * snap to the extreme, flip direction, start the dwell. Deterministic:
 * identical (state, config, dt) sequences always produce identical motion,
 * which is what the level-data validator tests rely on.
 *
 * `speedScale` (RF-016 governance, SPEC 03 §6, E11 N3): multiplies the delta
 * BEFORE integrating, so the eased profile (accel + cruise + brake) stays
 * self-consistent under slowdown — a scale of 0 freezes the cycle exactly
 * where it is. Note the reported `velocity` is the eased-cycle speed (uncapped
 * by the scale); the CALLER multiplies its carried/jump-inherited velocity by
 * the same scale so a frozen deck inherits no motion.
 * Frequency-driven platforms pass the receiver's factor here; the scale is
 * a caller-level input, not state.
 */
export function tickCarrierCycle(
  state: CarrierCycleState,
  config: CarrierCycleConfig,
  dt: number,
  speedScale = 1,
): CarrierCycleState {
  return tickCarrierCycleRaw(state, config, dt * Math.max(0, speedScale));
}

function tickCarrierCycleRaw(
  state: CarrierCycleState,
  config: CarrierCycleConfig,
  dt: number,
): CarrierCycleState {
  if (dt <= 0) {
    // Paused frame (RF-137) or full-stop slowdown (scale 0): the cycle does
    // not advance; velocity is re-derived by the caller (it multiplies the
    // offered velocity by the same scale, so a frozen deck inherits none).
    return state;
  }

  // Zero-length track: parked forever.
  if (config.target === config.origin) {
    state.velocity = 0;
    return state;
  }

  // --- Dwell at an extreme -------------------------------------------------
  if (state.dwellRemaining > 0) {
    state.velocity = 0;
    state.dwellRemaining = Math.max(0, state.dwellRemaining - dt);
    return state;
  }

  const remaining = remainingDistance(state, config);
  if (remaining <= 1e-6) {
    // Already at an extreme (e.g. first tick after creation at origin with
    // direction pointing at it): flip and dwell.
    state.direction = state.direction === 1 ? -1 : 1;
    state.velocity = 0;
    state.dwellRemaining = config.dwellS;
    return state;
  }

  // --- Easing: accelerate / cruise / brake ---------------------------------
  // Speed cap for a stop exactly at the extreme: v = sqrt(2·a·remaining).
  // Taking the min of cruise, ease-in and the stop-cap in one expression
  // converges (a pure "subtract accel" brake can stall asymptotically short
  // of the extreme: deceleration shrinks the braking distance it relies on).
  // Degenerate accel (≤ 0) falls back to a usable default.
  const accel = config.accel > 0 ? config.accel : 0.1;
  const stopSpeed = Math.sqrt(2 * accel * remaining);
  state.velocity = Math.min(
    Math.max(0, config.cruiseSpeed),
    state.velocity + accel * dt,
    stopSpeed,
  );

  const step = state.velocity * dt;
  const extreme = state.direction === 1 ? config.target : config.origin;
  // Sign of travel: the track may run "downhill" (target below origin).
  const sign = Math.sign(extreme - state.position);
  if (step >= remaining) {
    // Arrive: clamp, flip direction, wait at the extreme.
    state.position = extreme;
    state.velocity = 0;
    state.direction = state.direction === 1 ? -1 : 1;
    state.dwellRemaining = config.dwellS;
    return state;
  }

  state.position += sign * step;
  return state;
}

// ---------------------------------------------------------------------------
// Cycle: orbital / spinning deck (RF-134 part II, SPEC 13 §5.1 req 1)
// ---------------------------------------------------------------------------

/**
 * Orbital cycle configuration (units: meters, seconds, radians).
 *
 * Convention: the angle θ is measured on the XZ plane from +X toward +Z.
 * The support point sits at `center + radius · (cos θ, sin θ)`; positive
 * `angularSpeed` advances θ (clockwise seen from above). The tangent
 * velocity is the analytic derivative d/dt — perpendicular to the radius,
 * magnitude `|angularSpeed| · radius` — i.e. ω × r for rotation about the
 * vertical axis. There is no dwell: a spin cycle is continuous rotation.
 */
export interface CarrierOrbitConfig {
  /** World X/Z of the rotation axis. */
  centerX: number;
  centerZ: number;
  /** Support-point distance from the axis, meters (≥ 0; 0 = on the axis). */
  radius: number;
  /** Signed angular speed, rad/s. */
  angularSpeed: number;
  /** Angle at t = 0, radians (measured from +X toward +Z). */
  startAngle: number;
}

/** Mutable orbital cycle state, owned by the entity (mutated in refs). */
export interface CarrierOrbitState {
  /** Current angle, radians (kept wrapped to [0, 2π)). */
  angle: number;
  /** Current angular velocity, rad/s (constant; 0 only when ω is 0). */
  angularVelocity: number;
}

/** Creates the initial orbital state (angle at `startAngle`). */
export function createCarrierOrbit(config: CarrierOrbitConfig): CarrierOrbitState {
  return {
    angle: wrapAngle(config.startAngle),
    angularVelocity: config.angularSpeed,
  };
}

const TWO_PI = Math.PI * 2;

/** Wraps an angle to [0, 2π). */
function wrapAngle(angle: number): number {
  return ((angle % TWO_PI) + TWO_PI) % TWO_PI;
}

/**
 * Advances the orbital cycle by `dt` seconds in place (and returns it).
 * Constant angular speed — no easing, no dwell; a spin has no extremes.
 * Deterministic: identical (state, config, dt) sequences produce identical
 * motion. Non-positive deltas (paused frame, RF-137) are ignored.
 * `speedScale` (see `tickCarrierCycle`) scales the angular step: 0 = frozen
 * spin, with `angularVelocity` reporting the scaled (0) rate that frame so
 * riders inherit no tangent velocity while stopped.
 */
export function tickCarrierOrbit(
  state: CarrierOrbitState,
  config: CarrierOrbitConfig,
  dt: number,
  speedScale = 1,
): CarrierOrbitState {
  const scaled = dt * Math.max(0, speedScale);
  if (scaled <= 0) {
    state.angularVelocity = 0;
    return state;
  }
  state.angle = wrapAngle(state.angle + config.angularSpeed * scaled);
  state.angularVelocity = config.angularSpeed * speedScale;
  return state;
}

/** World position of the support point at `radius`/`angle` on the circle. */
export function carrierOrbitPoint(
  centerX: number,
  centerZ: number,
  radius: number,
  angle: number,
): { x: number; z: number } {
  return { x: centerX + radius * Math.cos(angle), z: centerZ + radius * Math.sin(angle) };
}

/**
 * Tangent velocity of the support point (ω × r): perpendicular to the
 * radius, magnitude `|ω| · radius`, pointing along increasing θ.
 */
export function carrierOrbitTangentVelocity(
  radius: number,
  angularSpeed: number,
  angle: number,
): { x: number; z: number } {
  return { x: -angularSpeed * radius * Math.sin(angle), z: angularSpeed * radius * Math.cos(angle) };
}

/** Per-frame rigid-spin carry for one rider standing on a rotating deck. */
export interface CarrierSpinCarry {
  /** World XZ displacement of the support point this frame, meters. */
  deltaX: number;
  deltaZ: number;
  /** Instantaneous tangent velocity (ω × r), m/s (inherited on jump). */
  velocityX: number;
  velocityZ: number;
  /** Yaw carried this frame, radians (= ω · dt). */
  yawDelta: number;
}

/**
 * Rigid spin carry at the rider's own radius (spinning disc, SPEC 13 §5.1
 * req 1): the rider's XZ offset from the axis is rotated exactly by
 * ω · dt — NOT approximated as `velocity · dt`, so large frames still land
 * on the circle. For a point carrier on a circle this equals the orbit
 * cycle; for a disc every rider is carried at its own radius.
 */
export function spinCarrierRider(
  centerX: number,
  centerZ: number,
  angularSpeed: number,
  dt: number,
  riderX: number,
  riderZ: number,
): CarrierSpinCarry {
  const rx = riderX - centerX;
  const rz = riderZ - centerZ;
  const dTheta = dt > 0 ? angularSpeed * dt : 0;
  const cos = Math.cos(dTheta);
  const sin = Math.sin(dTheta);
  // Rotation by +dTheta on the XZ plane (θ measured from +X toward +Z).
  const nx = rx * cos - rz * sin;
  const nz = rx * sin + rz * cos;
  const tangent = carrierOrbitTangentVelocity(Math.hypot(rx, rz), angularSpeed, Math.atan2(rz, rx));
  return {
    deltaX: nx - rx,
    deltaZ: nz - rz,
    velocityX: tangent.x,
    velocityZ: tangent.z,
    yawDelta: dTheta,
  };
}

// ---------------------------------------------------------------------------
// Ride detection (SPEC 13 §5 carry band)
// ---------------------------------------------------------------------------

/** Player snapshot needed for the ride test (subset of `playerRuntime`). */
export interface RiderProbe {
  x: number;
  y: number;
  z: number;
}

/** Carrier deck geometry for the ride test (world space, axis-aligned). */
export interface CarrierDeck {
  /** Deck center X/Z. */
  centerX: number;
  centerZ: number;
  /** World Y of the walkable deck top surface. */
  topY: number;
  /** Deck half extents on X/Z. */
  halfX: number;
  halfZ: number;
  /** Extra XZ margin (boarding tolerance), meters. */
  marginX: number;
  marginZ: number;
}

/**
 * True when the player capsule center is inside the carry band: vertically
 * within `[topY − 0.25, topY + bandAbove]` and overlapping the deck in XZ
 * with margins. The grounded flag is deliberately NOT part of the contract
 * (SPEC 13 §5: reversal frames can drop it; the band is the ride contract).
 * `bandAbove` bounds the band so a real jump OFF the carrier exceeds it.
 */
export function isRidingCarrier(
  rider: RiderProbe,
  deck: CarrierDeck,
  bandAbove: number,
): boolean {
  const inBand = rider.y >= deck.topY - 0.25 && rider.y <= deck.topY + bandAbove;
  const inX = Math.abs(rider.x - deck.centerX) <= deck.halfX + deck.marginX;
  const inZ = Math.abs(rider.z - deck.centerZ) <= deck.halfZ + deck.marginZ;
  return inBand && inX && inZ;
}

/**
 * Annular deck geometry for the ring-walkway ride test (boss arena, SPEC 08
 * §6): a rotating annulus about a center, defined by its radial band.
 */
export interface AnnulusDeck {
  /** Annulus center X/Z. */
  centerX: number;
  centerZ: number;
  /** World Y of the walkable deck top surface. */
  topY: number;
  /** Inner radius, m (no deck below this). */
  innerRadiusM: number;
  /** Outer radius, m. */
  outerRadiusM: number;
}

/**
 * True when the player capsule center is inside the carry band over an
 * ANNULAR deck: vertically within `[topY − 0.25, topY + bandAbove]` and
 * horizontally within `[inner − margin, outer + margin]` of the center.
 * Same band contract as `isRidingCarrier` (SPEC 13 §5) in annular form —
 * a jump OFF the ring exceeds `bandAbove`, the grounded flag is not part
 * of the contract.
 */
export function isRidingAnnulus(
  rider: RiderProbe,
  deck: AnnulusDeck,
  bandAbove: number,
  marginM = 0.35,
): boolean {
  const inBand = rider.y >= deck.topY - 0.25 && rider.y <= deck.topY + bandAbove;
  const r = Math.hypot(rider.x - deck.centerX, rider.z - deck.centerZ);
  return inBand && r >= deck.innerRadiusM - marginM && r <= deck.outerRadiusM + marginM;
}

// ---------------------------------------------------------------------------
// Overlap resolution (SPEC 13 §5.1 req 3) and velocity inheritance (req 2)
// ---------------------------------------------------------------------------

/** Per-frame ride offer pushed by a carrier entity. */
export interface CarrierRideOffer {
  /** Carrier entity id (diagnostics; also breaks exact ties stably). */
  carrierId: string;
  /** World Y of the deck top under the player (overlap priority). */
  deckY: number;
  /** World-space displacement delta applied this frame, meters. */
  delta: { x: number; y: number; z: number };
  /** Instantaneous carrier velocity, m/s (inherited on jump, capped). */
  velocity: { x: number; y: number; z: number };
  /**
   * Yaw carried this frame, radians (angular carry, RF-134 part II).
   * Only spinning decks push it; linear/vertical carriers omit it (0).
   */
  yawDelta?: number;
}

/**
 * Resolves which carrier carries the player when several overlap: the one
 * with the highest deck under the capsule wins (SPEC 13 §5.1 req 3). Exact
 * deck ties resolve to the first offer (stable). Null when no carrier holds.
 */
export function resolveCarrierRide(offers: readonly CarrierRideOffer[]): CarrierRideOffer | null {
  let best: CarrierRideOffer | null = null;
  for (const offer of offers) {
    if (best === null || offer.deckY > best.deckY) best = offer;
  }
  return best;
}

/** 3D velocity vector (plain object; no three.js dependency). */
export interface VelocityVec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Velocity inheritance on jump (SPEC 13 §5.1 req 2): the carrier's velocity
 * is added to the player's would-be jump velocity, with the INHERITED
 * component capped at `maxInherit` m/s overall (so fast carriers cannot
 * fling the player beyond design reach). The cap applies to the magnitude of
 * the added vector, not to the player's resulting speed.
 */
export function inheritCarrierVelocity(
  base: VelocityVec3,
  carrier: VelocityVec3,
  maxInherit: number,
): VelocityVec3 {
  const mag = Math.hypot(carrier.x, carrier.y, carrier.z);
  const cap = Math.min(mag, maxInherit);
  const scale = mag > 1e-6 ? cap / mag : 0;
  return {
    x: base.x + carrier.x * scale,
    y: base.y + carrier.y * scale,
    z: base.z + carrier.z * scale,
  };
}
