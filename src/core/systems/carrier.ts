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
 */
export function tickCarrierCycle(
  state: CarrierCycleState,
  config: CarrierCycleConfig,
  dt: number,
): CarrierCycleState {
  if (dt <= 0) return state;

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
