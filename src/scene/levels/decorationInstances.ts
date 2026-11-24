import type { DecorPresetId, Vec3 } from '@/core/config';
import { DECORATION_PRESETS } from '@/core/config';
import { Matrix4, Quaternion, Vector3 } from 'three';

/**
 * Decoración instanciada (RF-123, E08): expansión PURE de "runs" de nivel a
 * matrices de instancia, determinista (sin RNG con estado — el jitter usa
 * índices con funciones trigonométricas estables). Testeado en
 * `decorationInstances.test.ts`; `LevelDecoration` solo monta los resultados.
 */

/** A decoration run: `count` copies of a preset along a line (or one-off). */
export interface DecorRun {
  preset: DecorPresetId;
  /** First instance position (world). */
  origin: Vec3;
  /** Unit direction of the run line (default +X). */
  direction?: Vec3;
  /** Spacing between instances (m). */
  spacing?: number;
  /** Instance count (default 1 — single placement). */
  count?: number;
  /** Fixed yaw offset (rad) added to the run orientation (default 0). */
  yaw?: number;
  /** Per-instance pitch (rad) — rivets laid on walls face sideways (π/2). */
  pitch?: number;
  /** Vertical offset per index (m, deterministic zigzag amplitude). */
  zigzagY?: number;
}

/** Expanded instance list for one preset (fed to an `InstancedMesh`). */
export interface DecorInstanceGroup {
  preset: DecorPresetId;
  /** World matrices, one per instance (column-major `Array.from(matrix)`). */
  matrices: Array<number[]>;
}

// Scratch objects (module-level, mutated in place — no per-instance allocs).
const _pos = new Vector3();
const _dir = new Vector3();
const _scale = new Vector3();
const _quat = new Quaternion();
const _quatPitch = new Quaternion();
const _mat = new Matrix4();
const UP = new Vector3(0, 1, 0);
const RIGHT = new Vector3(1, 0, 0);

/**
 * Expand `runs` into per-preset instance matrices. Deterministic: same input
 * → same matrices (jitter = trig of the instance index, no RNG).
 */
export function buildDecorInstanceGroups(runs: readonly DecorRun[]): DecorInstanceGroup[] {
  const byPreset = new Map<DecorPresetId, number[][]>();
  let index = 0;

  for (const run of runs) {
    const preset = DECORATION_PRESETS[run.preset];
    const count = run.count ?? 1;
    const spacing = run.spacing ?? 0;
    _dir.set(...(run.direction ?? [1, 0, 0])).normalize();

    for (let i = 0; i < count; i++) {
      // Deterministic per-index jitter (stable across runs/machines).
      const jitter = Math.sin(index * 12.9898) * 0.5 + 0.5; // 0..1
      const zig = run.zigzagY ? (i % 2 === 0 ? 1 : -1) * run.zigzagY : 0;

      _pos.set(
        run.origin[0] + _dir.x * spacing * i,
        run.origin[1] + _dir.y * spacing * i + zig,
        run.origin[2] + _dir.z * spacing * i,
      );

      // Orientation: run yaw (occasional deterministic flip), then pitch.
      const yaw = (run.yaw ?? 0) + (jitter > 0.9 && preset.scaleJitter ? Math.PI : 0);
      _quat.setFromAxisAngle(UP, yaw);
      if (run.pitch) {
        _quatPitch.setFromAxisAngle(RIGHT, run.pitch);
        _quat.multiply(_quatPitch);
      }

      const scaleRange = preset.scaleJitter;
      const s = scaleRange ? scaleRange[0] + (scaleRange[1] - scaleRange[0]) * jitter : 1;
      _scale.set(s, s, s);

      _mat.compose(_pos, _quat, _scale);
      const list = byPreset.get(run.preset) ?? [];
      list.push(Array.from(_mat.toArray()));
      byPreset.set(run.preset, list);
      index++;
    }
  }

  return [...byPreset.entries()].map(([presetId, matrices]) => ({ preset: presetId, matrices }));
}

/** Convenience for tests/consumers: total instance count across groups. */
export function countDecorInstances(groups: readonly DecorInstanceGroup[]): number {
  return groups.reduce((total, group) => total + group.matrices.length, 0);
}
