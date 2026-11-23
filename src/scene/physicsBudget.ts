/**
 * Physics budget instrumentation (E07c part 7 / SPEC 13 §13).
 *
 * Counts what the level physics actually costs so the budget can be checked
 * in the DebugPanel: colliders by parent body type, kinematic bodies,
 * raycasts per frame and Rapier step time. Everything here mutates plain
 * module-level holders — nothing renders, nothing triggers React updates;
 * the sampler component (scene/PhysicsStatsSampler.tsx) reads these holders
 * at ~2 Hz and pushes numbers into `core/store/debugStore`.
 *
 * The wrappers are pure instrumentation: original `world.step` /
 * `world.castRay` behavior is forwarded untouched.
 */

/** Structural views of the Rapier world (keeps this file decoupled from the
 * rapier typings and unit-testable with plain fakes). */
export interface PhysicsBodyLike {
  isFixed(): boolean;
  isKinematic(): boolean;
  isDynamic(): boolean;
}

export interface PhysicsColliderLike {
  parent(): PhysicsBodyLike | null;
}

export interface PhysicsWorldLike {
  bodies: {
    len(): number;
    /** NOTE: rapier handles are SPARSE (freed bodies leave holes), so sets
     * must be walked with `forEach`, never by index 0..len. */
    forEach(fn: (body: PhysicsBodyLike) => void): void;
  };
  colliders: {
    len(): number;
    forEach(fn: (collider: PhysicsColliderLike) => void): void;
  };
  step(...args: unknown[]): unknown;
  castRay(...args: unknown[]): unknown;
  castRayAndGetNormal?(...args: unknown[]): unknown;
}

export interface PhysicsBudgetCounts {
  /** All colliders alive in the world. */
  colliders: number;
  /** Colliders whose parent body is fixed (level geometry / kit proxies). */
  collidersFixed: number;
  /** Colliders whose parent body is kinematic (carriers, mechanisms). */
  collidersKinematic: number;
  /** Colliders whose parent body is dynamic (props). */
  collidersDynamic: number;
  /** Kinematic bodies alive in the world (SPEC 13 §13 budget: ≤ 40). */
  kinematicBodies: number;
}

/** Counts colliders by parent body type and kinematic bodies in one pass.
 * Walks the sets with `forEach` — rapier handles are sparse, index iteration
 * would silently skip bodies created after any freed handle. */
export function countPhysicsWorld(world: PhysicsWorldLike): PhysicsBudgetCounts {
  const counts: PhysicsBudgetCounts = {
    colliders: 0,
    collidersFixed: 0,
    collidersKinematic: 0,
    collidersDynamic: 0,
    kinematicBodies: 0,
  };
  world.bodies.forEach((body) => {
    if (body.isKinematic()) counts.kinematicBodies += 1;
  });
  world.colliders.forEach((collider) => {
    counts.colliders += 1;
    const parent = collider.parent();
    if (!parent) return;
    if (parent.isKinematic()) counts.collidersKinematic += 1;
    else if (parent.isDynamic()) counts.collidersDynamic += 1;
    else counts.collidersFixed += 1;
  });
  return counts;
}

export interface PhysicsBudgetSample extends PhysicsBudgetCounts {
  /** Rapier step time averaged over the sampling window (ms/frame). */
  physicsMs: number;
  /** Raycasts through `world.castRay*` per frame, window average. */
  raycastsPerFrame: number;
}

/** Mutable counters incremented by the installed world wrappers. */
export const physicsBudgetProbe = {
  raycasts: 0,
  stepMsSum: 0,
  steps: 0,
  reset(): void {
    this.raycasts = 0;
    this.stepMsSum = 0;
    this.steps = 0;
  },
};

/** Latest sampled snapshot (updated in place by the sampler ~2 Hz). */
export const physicsBudgetSample: PhysicsBudgetSample = {
  colliders: 0,
  collidersFixed: 0,
  collidersKinematic: 0,
  collidersDynamic: 0,
  kinematicBodies: 0,
  physicsMs: 0,
  raycastsPerFrame: 0,
};

const installedWorlds = new Set<PhysicsWorldLike>();

/**
 * Wraps `world.step` / `world.castRay` / `world.castRayAndGetNormal` to feed
 * `physicsBudgetProbe` without changing behavior. Idempotent per world;
 * returns an uninstall function.
 */
export function installPhysicsBudgetProbe(world: PhysicsWorldLike): () => void {
  if (installedWorlds.has(world)) return () => undefined;
  installedWorlds.add(world);
  const originalStep = world.step.bind(world);
  const originalCastRay = world.castRay.bind(world);
  const originalCastRayAndGetNormal = world.castRayAndGetNormal?.bind(world);
  world.step = (...args: unknown[]) => {
    const startedAt = performance.now();
    try {
      return originalStep(...args);
    } finally {
      physicsBudgetProbe.stepMsSum += performance.now() - startedAt;
      physicsBudgetProbe.steps += 1;
    }
  };
  world.castRay = (...args: unknown[]) => {
    physicsBudgetProbe.raycasts += 1;
    return originalCastRay(...args);
  };
  if (world.castRayAndGetNormal && originalCastRayAndGetNormal) {
    world.castRayAndGetNormal = (...args: unknown[]) => {
      physicsBudgetProbe.raycasts += 1;
      return originalCastRayAndGetNormal(...args);
    };
  }
  return () => {
    world.step = originalStep;
    world.castRay = originalCastRay;
    if (world.castRayAndGetNormal && originalCastRayAndGetNormal) {
      world.castRayAndGetNormal = originalCastRayAndGetNormal;
    }
    installedWorlds.delete(world);
    physicsBudgetProbe.reset();
  };
}
