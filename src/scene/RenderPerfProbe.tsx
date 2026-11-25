import { useEffect } from 'react';
import type { InstancedMesh, Mesh, Object3D, Scene } from 'three';
import { renderBudgetForLevel } from '@/core/config';
import { useCampaignStore } from '@/core/store';

/**
 * ===========================================================================
 * RenderPerfProbe — DEV-ONLY draw-call attribution probe (issue #47 phase 1).
 * ===========================================================================
 *
 * Mount-gated by `?perf=1` (see Experience.tsx) and stripped from production
 * (`import.meta.env.DEV`). It renders nothing and does no per-frame work: it
 * only publishes a `window.__renderBreakdown()` dev bridge that walks the
 * scene ON DEMAND and attributes visible meshes / triangles to their source:
 *
 *   - `assetId`: every `<BlenderAsset>` instance tags its meshes with
 *     `userData.assetId` (registry id) — kit pieces, props, player visual.
 *   - `(graybox)`: plain `<mesh>` JSX geometry (level slabs, volumes, entities'
 *     placeholder visuals, colliders debug, etc.).
 *
 * Per group it reports mesh count (visible only), triangles (InstancedMesh
 * multiplies by instance count), how many cast shadows (each shadow-casting
 * mesh adds ~1 draw call to the directional-light shadow pass, so main+shadow
 * ≈ 2× these counts), and instanced vs individual meshes. Totals mirror the
 * exact per-frame `renderer.info` sampled by `StatsSampler` (`__renderInfo`).
 *
 * This is instrumentation ONLY — no batching logic ships in this phase.
 */

/** Aggregated stats for one attribution group. */
interface GroupStats {
  meshes: number;
  triangles: number;
  castShadow: number;
  instancedMeshes: number;
  instances: number;
}

/** Triangle count of a geometry (index count when indexed, else vertex count). */
function geometryTriangles(mesh: Mesh): number {
  const geometry = mesh.geometry;
  const index = geometry.index;
  const count = index ? index.count : geometry.getAttribute('position')?.count ?? 0;
  // Non-instanced: each full geometry counts once (frustum culling happens
  // per mesh at render time; this walk is the worst case of what is IN scene).
  return count / 3;
}

function addMesh(group: GroupStats, mesh: Mesh): void {
  const instanced = (mesh as InstancedMesh).isInstancedMesh === true;
  const instances = instanced ? (mesh as InstancedMesh).count : 1;
  group.meshes += 1;
  group.triangles += geometryTriangles(mesh) * instances;
  if (mesh.castShadow) group.castShadow += 1;
  if (instanced) {
    group.instancedMeshes += 1;
    group.instances += instances;
  }
}

function walk(root: Object3D): { groups: Record<string, GroupStats>; visibleMeshes: number } {
  const groups: Record<string, GroupStats> = {};
  let visibleMeshes = 0;
  root.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    // Skip meshes whose ancestors are hidden (traverse does not check).
    let ancestor: Object3D | null = mesh.parent;
    while (ancestor) {
      if (!ancestor.visible) return;
      ancestor = ancestor.parent;
    }
    const key =
      typeof mesh.userData.assetId === 'string' ? mesh.userData.assetId : '(graybox)';
    groups[key] ??= { meshes: 0, triangles: 0, castShadow: 0, instancedMeshes: 0, instances: 0 };
    addMesh(groups[key], mesh);
    visibleMeshes += 1;
  });
  return { groups, visibleMeshes };
}

function total(groups: Record<string, GroupStats>): GroupStats {
  const sum: GroupStats = { meshes: 0, triangles: 0, castShadow: 0, instancedMeshes: 0, instances: 0 };
  for (const g of Object.values(groups)) {
    sum.meshes += g.meshes;
    sum.triangles += Math.round(g.triangles);
    sum.castShadow += g.castShadow;
    sum.instancedMeshes += g.instancedMeshes;
    sum.instances += g.instances;
  }
  return sum;
}

export function RenderPerfProbe() {
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = window as unknown as Record<string, unknown>;
    bridge.__renderBreakdown = () => {
      const scene = bridge.__scene as Scene | undefined;
      if (!scene) return { error: 'no scene exposed yet (StatsSampler not mounted?)' };
      const { groups, visibleMeshes } = walk(scene);
      const sorted = Object.fromEntries(
        Object.entries(groups).sort(([, a], [, b]) => b.meshes - a.meshes),
      );
      const totals = total(groups);
      // Draw-call budget check (issue #47 phase 3): compare the sampled
      // per-frame `renderer.info` calls against the level's budget and warn
      // when over — a regression tripwire, not a target.
      const calls = (bridge.__renderInfo as { calls?: number } | undefined)?.calls;
      const budget = renderBudgetForLevel(useCampaignStore.getState().levelId);
      if (typeof calls === 'number' && calls > budget) {
        console.warn(
          `[perf] OVER BUDGET: ${calls} draw calls > ${budget} (level ${useCampaignStore.getState().levelId ?? '?'}) — see RENDER_BUDGET_CONFIG`,
        );
      }
      return { visibleMeshes, total: totals, budget, drawCalls: calls, overBudget: typeof calls === 'number' ? calls > budget : null, byAsset: sorted };
    };
    console.info(
      '[perf] probe ready: __renderBreakdown() → visible meshes + triangles grouped by asset id (issue #47)',
    );
    return () => {
      delete bridge.__renderBreakdown;
    };
  }, []);
  return null;
}
