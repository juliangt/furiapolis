import { describe, expect, it } from 'vitest';
import {
  countPhysicsWorld,
  installPhysicsBudgetProbe,
  physicsBudgetProbe,
  type PhysicsWorldLike,
} from './physicsBudget';

/** Minimal fixed/kinematic/dynamic body stub. */
function body(kind: 'fixed' | 'kinematic' | 'dynamic') {
  return {
    isFixed: () => kind === 'fixed',
    isKinematic: () => kind === 'kinematic',
    isDynamic: () => kind === 'dynamic',
  };
}

/** World stub whose body handles are SPARSE, like real rapier after frees
 * (e.g. React StrictMode double-mount): `len` counts alive entries but the
 * handle space has holes — this is why countPhysicsWorld must use forEach. */
function fakeWorld(): PhysicsWorldLike {
  const bodies = [body('fixed'), body('kinematic'), body('kinematic'), body('dynamic')];
  const colliders = [
    { parent: () => bodies[0] },
    { parent: () => bodies[0] },
    { parent: () => bodies[1] },
    { parent: () => bodies[3] },
    { parent: () => null },
  ];
  return {
    bodies: {
      len: () => bodies.length,
      forEach: (fn) => {
        // handles 0, 2 and 9 exist; 1 and 3 were freed (holes).
        for (const [handle, entry] of [[0, bodies[0]], [2, bodies[1]], [9, bodies[2]], [12, bodies[3]]] as const) {
          void handle;
          fn(entry);
        }
      },
    },
    colliders: {
      len: () => colliders.length,
      forEach: (fn) => colliders.forEach(fn),
    },
    step: () => 'step',
    castRay: () => 'ray',
    castRayAndGetNormal: () => 'rayNormal',
  };
}

describe('countPhysicsWorld', () => {
  it('counts colliders by parent body type and kinematic bodies', () => {
    const counts = countPhysicsWorld(fakeWorld());
    expect(counts).toEqual({
      colliders: 5,
      collidersFixed: 2,
      collidersKinematic: 1,
      collidersDynamic: 1,
      kinematicBodies: 2,
    });
  });

  it('handles empty worlds', () => {
    const empty = fakeWorld();
    const zero = {
      bodies: { len: () => 0, forEach: () => undefined },
      colliders: { len: () => 0, forEach: () => undefined },
      step: empty.step,
      castRay: empty.castRay,
    };
    expect(countPhysicsWorld(zero)).toEqual({
      colliders: 0,
      collidersFixed: 0,
      collidersKinematic: 0,
      collidersDynamic: 0,
      kinematicBodies: 0,
    });
  });
});

describe('installPhysicsBudgetProbe', () => {
  it('counts raycasts and step time without changing return values', () => {
    physicsBudgetProbe.reset();
    const world = fakeWorld();
    const uninstall = installPhysicsBudgetProbe(world);
    expect(world.step()).toBe('step');
    expect(world.castRay()).toBe('ray');
    world.castRayAndGetNormal?.();
    expect(physicsBudgetProbe.raycasts).toBe(2);
    expect(physicsBudgetProbe.steps).toBe(1);
    expect(physicsBudgetProbe.stepMsSum).toBeGreaterThanOrEqual(0);
    uninstall();
    expect(physicsBudgetProbe.raycasts).toBe(0);
    expect(physicsBudgetProbe.steps).toBe(0);
  });

  it('is idempotent per world', () => {
    const world = fakeWorld();
    const uninstallA = installPhysicsBudgetProbe(world);
    const uninstallB = installPhysicsBudgetProbe(world);
    world.castRay();
    expect(physicsBudgetProbe.raycasts).toBe(1);
    uninstallB();
    uninstallA();
    expect(physicsBudgetProbe.raycasts).toBe(0);
  });
});
