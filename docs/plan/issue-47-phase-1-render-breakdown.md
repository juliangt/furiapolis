# Issue #47 — Phase 1: N1 render breakdown and batching decision

Measurement deliverable for [#47](`gh issue view 47`). Instrumentation shipped in
this phase (dev-only, production builds strip it):

- `src/scene/RenderPerfProbe.tsx` — mounts with `?perf=1`, exposes
  `window.__renderBreakdown()` (visible meshes + triangles grouped by asset id,
  shadow-casting counts, instanced vs individual).
- `src/assets-pipeline/BlenderAsset.tsx` — tags every instance's meshes with
  `userData.assetId` so the probe can attribute them.

Method: dev server, campaign default (N1 boots via `CampaignScene`),
1280x720, one `__renderBreakdown()` call after full load, cross-checked
against `__renderInfo` (exact per-frame `renderer.info`, sampled by
`StatsSampler`).

## Measured breakdown (N1, dev, 1280x720)

`renderer.info` of the last frame: **12,252 draw calls / 470,451 triangles**.
Probe walk (scene graph, worst case): **12,589 visible meshes / 464,402 tris**.

Top offenders by mesh (≈ draw-call) count:

| Asset id | Meshes | Tris | Casts shadow |
| --- | ---: | ---: | ---: |
| kit.plate-floor | 5,000 | 79,200 | 5,000 |
| kit.wall-brick-straight | 3,381 | 115,644 | 3,381 |
| kit.vault-tunnel | 2,016 | 146,048 | 2,016 |
| kit.railing-straight | 324 | 8,496 | 324 |
| game.node-coil | 238 | 31,052 | 238 |
| kit.column-foundry | 216 | 5,536 | 216 |
| game.node-turbine | 210 | 4,320 | 210 |
| kit.vault... (arches, beams, lamps, valves, stations...) | ~700 | ~35,000 | ~700 |
| (graybox slabs/volumes, incl. 5 InstancedMeshes / 592 decor instances) | 82 | 21,112 | 23 |
| char.juan (player, tracked in #46) | 4 | 10,780 | 4 |
| props + mechanisms (wagon, substation, screens, tool) | ~95 | ~7,000 | ~95 |

Attribution summary:

- **Static kit pieces (`kit.*` placed via `LevelKit`, transforms baked in
  data): ~11,400 meshes ≈ 91% of all visible meshes** — every placement is one
  full `<BlenderAsset>` clone, one draw call per mesh, all shadow casters.
  The three big modules (plate-floor, wall-brick-straight, vault-tunnel) are
  82% of them.
- **Frequency/mechanism entities (`game.*` coils, turbines, stations,
  floodgates): ~700 meshes** — animated or interactable, must stay per-entity.
- **Graybox + decoration**: already cheap (decoration is instanced since E08,
  RF-123).
- Physics colliders are SEPARATE from visuals (fixed `RigidBody` +
  proxy shapes per piece, `BlenderAsset` renders visuals only) — batching the
  visuals does not touch Rapier at all.
- Shadow pass: the single key directional light renders all ~12.5k casters
  again; main + shadow roughly doubles everything.

## Approach decision: per-asset-id `InstancedMesh` batching (option b), hybrid at the edges

**Recommendation: instance per kit asset id.** One `InstancedMesh` per
`(assetId, material)` for the static `LevelKit` placements; unique/mechanism
assets keep their individual meshes. Expected result for N1: ~11,400 static
meshes → **~15–20 instanced draws**, total scene from ~12.5k to well under
1,500 draws including shadow pass.

Why instancing over static merge (`BufferGeometryUtils.mergeGeometries`):

1. **The pipeline already shares resources**: `SkeletonUtils.clone` keeps
   geometry and materials shared across all clones of an asset, so an
   `InstancedMesh` per asset id reuses exactly the same GPU buffers — zero
   merge/decode cost, trivial disposal (nothing is duplicated, clones stop
   being mounted).
2. **Transforms stay per-instance matrices**: a placement is position + rotY
   only; `setMatrixAt` at mount reproduces it exactly. Merge would have to
   bake (and re-bake per level reload), and merged geometry loses the
   per-piece frustum story entirely.
3. **Visión Esquemática is already validated on `InstancedMesh`**: E04
   validated the material swap on instanced draws (`InstancedPillars`,
   `FrequencyScene`); the swap is plain `mesh.material = shared`. The ink
   silhouette (BackSide shell) is only used on the player — never on level
   geometry — so the merged/instanced outline concern does not apply.
   One caveat: the schematic crossfade's `uOriginalColor` is refreshed per
   draw via `onBeforeRender`; an instanced batch yields ONE color per batch
   instead of per piece. Acceptable (vision is flat B/W at mix=1; the 0.3 s
   crossfade just uses the batch's shared base color).
4. **Chunking stays optional**: N1 is a ~112 m linear tube with ~465k tris
   total; even one always-visible instanced draw of 146k tris (vaults) is
   trivially cheap. Region-chunked instances (group matrices by X range) can
   be added later if profiling demands coarse-culling recovery.
5. Merge's remaining advantages (arbitrary per-piece scale variety,
   sub-mesh materials inside one glb) don't hold here: kit modules are
   rigid, uniformly transformed and 1–2 materials each.

### What stays individual (hybrid boundary)

- Mechanism/interactable assets mounted by entities (`game.*`, `prop.n1.wagon`
  and other puzzle pieces) — they spin/track/react per instance and anchor
  named nodes (`Handwheel_Spin`, `YawJoint`).
- Player visual (separate issue #46).
- Graybox slabs and decoration (already fine / instanced).

### Risks

- **Vision re-scan cost**: the periodic re-walk during vision is per-mesh;
  instancing reduces the mesh count, so cost drops too. No risk.
- **`userData` tags**: per-instance interaction tags (reveal layers, vision
  exclusions) are per-group today; batched placements must share identical
  tags. True for kit dressing; verify per level in phase 2.
- **Shadow pass**: one `InstancedMesh` casts shadows as a single draw —
  improvement, but confirm no acne regressions from changed draw order
  (shadow-normalBias already tuned).
- **Placement overrides**: `KitPiecePlacement.collider` affects physics only;
  visual batching must ignore it (already separate paths).
- **future kit modules with vertex-color/texture variation** would split the
  batch per material — key the instance group by `(assetId, material)` from
  the start.

## Proposed phase 2 (implementation) task list

1. `src/scene/levels/` — add a `LevelKitBatched` renderer: group
   `KitPiecePlacement`s by asset id (and material, defensively), build one
   `InstancedMesh` per group at mount (reuse cached geometry/material via
   `useBlenderModel`/`assetCache`), write matrices once (same mount-time
   pattern as `LevelDecoration`), set shadows per current `BlenderAsset`
   defaults.
2. Keep placements with non-default visual needs (none today; guard with an
   assertion/dev warning) on the individual `BlenderAsset` path.
3. Switch `LevelKit` usage in the level entries to the batched path (flag or
   direct swap — decide by diff size), keep colliders untouched.
4. Re-measure with `?perf=1`: target < 1,500 total draws / ~same tris; verify
   Visión Esquemática (swap, crossfade, restore) and the shadow pass on N1 in
   the browser.
5. Add a draw-call budget check to the dev tooling (DebugPanel display and/or
   `assets:verify`-style assertion) per the issue proposal.
