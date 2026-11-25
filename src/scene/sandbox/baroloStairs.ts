import type { Vec3 } from '@/core/config';

/**
 * Pure geometry of the N7 helical stair module (E15 part 5, issue #16 —
 * PROP-N7-01): ONE module = 3/4 turn (270°) rising 8 m around a core, 26
 * radial treads at 0.3 m rise (walkable without jumping, < 0.35 m). Modules
 * STACK: level k adds exactly (8 m of rise, 270° of turn), so a run of N
 * modules is N copies of the same asset, each rotated by the accumulated
 * turn (instancing-friendly — one draw set for the whole tower).
 *
 * Coordinate convention matches the glTF export of the Blender script
 * (Blender Z-up → glTF Y-up): a Blender (cos θ·r, sin θ·r, z) lands at
 * (cos θ·r, z, −sin θ·r) and a Blender Z-rotation θ becomes a three.js
 * rotation-y of −θ. All pure math — unit-tested in `baroloStairs.test.ts`.
 */

/** Tunables of the stair module (must match PROP-N7-01 + its script). */
export const BAROLO_STAIR = {
  /** Radial treads per module. */
  stepsPerModule: 26,
  /** Tread rise (m) — walkable, SPEC N7 "< 0.35". */
  risePerStep: 0.3,
  /** Turn per module (degrees) — 3/4 of a full circle. */
  moduleTurnDeg: 270,
  /** Nominal module rise (m): 26 × 0.3 treads + the 0.2 top-cap ring. */
  moduleRise: 8,
  /** Tread center radius (m) — steps span r 2.4..3.6 around the core. */
  midRadius: 3,
  /**
   * Walkable slab (collider) per tread: radial × thick × tangential (m).
   * Two documented deviations from the visual mesh (issue #16 part 5
   * fall-cost runs, verified in-browser):
   * - WIDER than the visual tread (0.5 m): a 0.5 m helical ribbon reads as
   *   unfair edge falls in playtest — the mesh stays prompt-exact, the walk
   *   surface is forgiving.
   * - FULL-STEP height (0.3 = risePerStep): the slab sits flush on the
   *   previous tread (bottom = previous top), because the character
   *   controller's autostep needs a ledge WIDTH ≥ 0.2 m (autostepMinWidth)
   *   and a 0.12 m thin slab presents only its 0.12 m edge — the player
   *   gets stuck against the lip instead of climbing.
   */
  stepSlab: [1.2, 0.3, 0.9] as const,
} as const;

export interface StairModulePlacement {
  /** Core-axis (x, z) of the module bottom. */
  core: [number, number];
  /** Y of the module base plane (bottom step sits at baseY + 0.3). */
  baseY: number;
  /** Accumulated yaw (rad) at the module BOTTOM (level stack yaw). */
  yaw0: number;
}

/** Turn (rad) of one module. */
export const MODULE_TURN_RAD = (BAROLO_STAIR.moduleTurnDeg / 180) * Math.PI;

/** Tread index angle: treads sit at (i+1)/26 of the module turn. */
export function stepAngle(module: StairModulePlacement, i: number): number {
  return module.yaw0 + (MODULE_TURN_RAD * (i + 1)) / BAROLO_STAIR.stepsPerModule;
}

/** Top surface Y of tread i. */
export function stepTopY(module: StairModulePlacement, i: number): number {
  return module.baseY + BAROLO_STAIR.risePerStep * (i + 1);
}

/**
 * Walkable slab (collider) transform for tread i — matches the visual
 * asset's tread positions so the mesh and the collision agree.
 *
 * Rotation convention (verified in-browser, issue #16 part 5): the exported
 * module tread at Blender angle θ lands in the glTF local frame pointing
 * (cos θ, −sin θ); a three.js rotation-y of φ maps that direction to the
 * world angle θ + φ (dir = (cos α, −sin α) ↔ α = θ + φ). So the world tread
 * angle α = yaw0 + θ needs BOTH the instance rotation-y = +yaw0 AND the
 * slab rotY = +α — the sign is +, not the naive exporter flip.
 */
export function stepTransform(
  module: StairModulePlacement,
  i: number,
): { position: [number, number, number]; rotY: number; size: [number, number, number] } {
  const a = stepAngle(module, i);
  return {
    position: [
      module.core[0] + Math.cos(a) * BAROLO_STAIR.midRadius,
      stepTopY(module, i) - BAROLO_STAIR.stepSlab[1] / 2,
      module.core[1] - Math.sin(a) * BAROLO_STAIR.midRadius,
    ],
    rotY: a,
    size: [...BAROLO_STAIR.stepSlab] as [number, number, number],
  };
}

/** Top tread angle of a module (the exit direction of the stack level). */
export function moduleTopAngle(module: StairModulePlacement): number {
  return module.yaw0 + MODULE_TURN_RAD;
}

/** Top tread Y of a module (its 26th tread). */
export function moduleTopStepY(module: StairModulePlacement): number {
  return module.baseY + BAROLO_STAIR.risePerStep * BAROLO_STAIR.stepsPerModule;
}

/** Yaw accumulated AFTER a module (the yaw0 of the next stacked module). */
export function nextModuleYaw(module: StairModulePlacement): number {
  return module.yaw0 + MODULE_TURN_RAD;
}

/**
 * Rest/exit landing placement after a module's top tread: a square platform
 * whose top sits 0.1 m above the top tread (a trivial 0.1 m step-up), at
 * radius `landingRadius` along the module exit direction.
 */
export function landingPlacement(
  module: StairModulePlacement,
  landingRadius = 4.5,
  size = 3,
): { position: [number, number, number]; size: [number, number, number]; topY: number } {
  const a = moduleTopAngle(module);
  const topY = moduleTopStepY(module) + 0.1;
  return {
    position: [
      module.core[0] + Math.cos(a) * landingRadius,
      topY - 0.5,
      module.core[1] - Math.sin(a) * landingRadius,
    ],
    size: [size, 1, size],
    topY,
  };
}

/** Checkpoint pad transform ON a module's top tread (fall-cost splitter). */
export function moduleTopPad(module: StairModulePlacement): {
  position: [number, number, number];
  topY: number;
} {
  const a = moduleTopAngle(module);
  const topY = moduleTopStepY(module);
  return {
    position: [
      module.core[0] + Math.cos(a) * BAROLO_STAIR.midRadius,
      topY,
      module.core[1] - Math.sin(a) * BAROLO_STAIR.midRadius,
    ],
    topY,
  };
}

/**
 * Stack helper: `count` modules chained from a first placement — level k
 * keeps the same core and adds (8 m, 270°) per level (PROP-N7-01 stacking
 * contract). Returns the placements plus the exit landing.
 */
export function stackModules(
  first: StairModulePlacement,
  count: number,
  landingRadius = 4.5,
): { modules: StairModulePlacement[]; landing: ReturnType<typeof landingPlacement> } {
  const modules: StairModulePlacement[] = [];
  let yaw = first.yaw0;
  for (let k = 0; k < count; k++) {
    const m: StairModulePlacement = { core: first.core, baseY: first.baseY + BAROLO_STAIR.moduleRise * k, yaw0: yaw };
    modules.push(m);
    yaw = nextModuleYaw(m);
  }
  const last = modules[modules.length - 1];
  return { modules, landing: landingPlacement(last, landingRadius) };
}

/**
 * Ascent validation (pure — the room refuses to mount an invalid layout,
 * same spirit as the lab-room relay validation): tread rise walkable,
 * every checkpoint above the kill volume and inside its XY reach, every
 * landing/pad on the ascent monotonic (heights never go down along the
 * ordered checkpoint list).
 */
export interface AscentCheckInput {
  killVolume: { position: [number, number, number]; size: [number, number, number] };
  /** Ordered along the ascent: every checkpoint the room declares. */
  checkpoints: ReadonlyArray<{ id: string; position: [number, number, number] }>;
}

export function validateAscent(input: AscentCheckInput): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (BAROLO_STAIR.risePerStep >= 0.35) {
    errors.push(`tread rise ${BAROLO_STAIR.risePerStep} m is not walkable (< 0.35 required)`);
  }
  const [kx, ky, kz] = input.killVolume.position;
  const [sx, sy, sz] = input.killVolume.size;
  const killTop = ky + sy / 2;
  const x0 = kx - sx / 2;
  const x1 = kx + sx / 2;
  const z0 = kz - sz / 2;
  const z1 = kz + sz / 2;
  for (const cp of input.checkpoints) {
    const [x, y, z] = cp.position;
    if (y <= killTop) errors.push(`checkpoint '${cp.id}' (y ${y}) is at/below the kill volume top (${killTop})`);
    if (x < x0 || x > x1 || z < z0 || z > z1) {
      errors.push(`checkpoint '${cp.id}' (${x}, ${z}) lies outside the kill volume XY reach — a fall there would not respawn`);
    }
  }
  for (let i = 1; i < input.checkpoints.length; i++) {
    if (input.checkpoints[i].position[1] < input.checkpoints[i - 1].position[1]) {
      errors.push(
        `ascent is not monotonic: '${input.checkpoints[i].id}' sits below '${input.checkpoints[i - 1].id}'`,
      );
    }
  }
  return { ok: errors.length === 0, errors };
}

/** Vec3 import guard (type-only use, keeps the config dependency explicit). */
export type { Vec3 };
