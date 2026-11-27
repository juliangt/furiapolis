import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Material, Object3D, Scene } from 'three';
import { Matrix4, Mesh, MeshBasicMaterial } from 'three';
import { VISION_CONFIG } from '@/core/config';
import { useSettingsStore, useVisionStore } from '@/core/store';
import { revealLayerVisible } from '@/core/systems';
import { mergeStaticByMaterial, type StaticMeshSpec } from '@/assets-pipeline/staticMeshMerge';

/**
 * Saved per-mesh state so deactivation restores the exact original material
 * and visibility flag.
 */
interface SavedRevealMesh {
  material: Material | Material[];
  visible: boolean;
  /** Reveal layer id (needed to rebuild the per-layer merged ghost mesh). */
  layer: string;
  /**
   * Rendered as an INDIVIDUAL ghost mesh (skinned/instanced/dynamic-cone
   * meshes are excluded from the static merge): its `visible` toggles per
   * frame like before the merge optimization. Merged meshes are represented
   * by the per-layer merged mesh instead.
   */
  individual: boolean;
}

/**
 * Reveal-layer predicate: a mesh belongs to a reveal layer when it (or any
 * ancestor, so tagging a Group flags its whole subtree) carries
 * `userData.revealLayer = <RevealLayerId>`. Mirrors the ancestor walk of
 * SchematicVision's exclusion check — the two stay consistent by construction.
 */
function revealLayerOf(mesh: Mesh, scene: Scene): string | null {
  let node: Object3D | null = mesh;
  while (node && node !== scene) {
    const layer = node.userData[VISION_CONFIG.revealTag];
    if (typeof layer === 'string') return layer;
    node = node.parent;
  }
  return null;
}

/**
 * Layers that must stay INDIVIDUAL ghost meshes: the vision cone tracks a
 * watcher per frame (baking its world matrix at scan time would freeze it),
 * so it never joins the static merge.
 */
const DYNAMIC_LAYERS: ReadonlySet<string> = new Set(['vision-cone']);

/** Layer toggle ids compared per frame for live re-application (RF-022). */
const REVEAL_TOGGLE_IDS = ['cables', 'pipes', 'vision-cone', 'light-volume'] as const;

/**
 * Ghost reveal layers (SPEC 04 §2 pass 3, E04 phase 4).
 *
 * Meshes flagged with `userData.revealLayer = <id>` (cables, pipes,
 * vision-cone, …) are invisible in normal mode and render ONLY while vision
 * is active, using ONE shared translucent ghost material per layer. Per SPEC
 * 04 §3, cables/pipes read as black dashed/thin line work — approximated here
 * with a translucent wireframe fill (documented phase-4 simplification);
 * cones use the 30% accent yellow (see `RevealCone`).
 *
 * Levels/E09 flag meshes via `userData` only: this component imports from
 * `core/` and the assets-pipeline MERGE HELPER (a pure utility, same pattern
 * as issue #47's kit batching) — never from `entities/` or level code.
 *
 * Batch strategy (issue #67, kit-batching pattern): meshes in a layer
 * already shared ONE ghost material, but still cost one draw call each in
 * the main pass AND the vision NormalPass. Each scan bakes every static
 * flagged mesh's world matrix into ONE merged geometry per layer (per
 * attribute layout) and renders a single ghost `Mesh` per layer — one draw
 * per layer regardless of mesh count. Skinned/instanced meshes and the
 * dynamic `vision-cone` layer keep the original per-mesh ghost-material
 * treatment (their transforms/skeletons stay live). Original meshes are
 * hidden permanently (their exact material/visibility is restored on
 * unmount) and keep their `userData.revealLayer` tags, so traversal systems
 * still see them.
 *
 * Scan strategy: one full scene walk on mount (hides everything flagged up
 * front, whatever the vision state) plus a re-walk + merged rebuild on every
 * vision ACTIVATION to catch meshes mounted after mount (lazy/conditional
 * levels). Per-frame cost is a boolean compare + a `visible` write per
 * dynamic mesh + per merged layer; no React state, no allocations while idle.
 */
export function RevealLayers() {
  const scene = useThree((state) => state.scene);
  const savedRef = useRef(new Map<Mesh, SavedRevealMesh>());
  const activeRef = useRef(false);
  /** Last applied per-layer toggle map (live re-application on change). */
  const lastTogglesRef = useRef<Record<string, boolean>>({});
  /** Per-layer merged ghost meshes (added at the scene root; 1+ per layer —
      `mergeStaticByMaterial` may split on attribute-layout variants). */
  const mergedRef = useRef(new Map<string, Mesh[]>());

  // ONE shared ghost material per reveal layer id: cables/pipes get the black
  // wireframe (translucent), cones the yellow 30% fill. Created lazily on
  // first use per layer and reused by every mesh AND the merged mesh in that
  // layer (single GL state switch per layer per frame).
  const ghostMaterialsRef = useRef(new Map<string, MeshBasicMaterial>());
  const ghostMaterialFor = useMemo(() => {
    return (layer: string): MeshBasicMaterial => {
      let material = ghostMaterialsRef.current.get(layer);
      if (!material) {
        const color = (VISION_CONFIG.reveal.layerColors as Record<string, string>)[layer]
          ?? VISION_CONFIG.palette.lines;
        const isCone = layer === 'vision-cone';
        material = new MeshBasicMaterial({
          color,
          transparent: true,
          opacity: isCone ? VISION_CONFIG.reveal.coneOpacity : VISION_CONFIG.reveal.ghostOpacity,
          wireframe: !isCone, // dashed/thin black line look (SPEC 04 §3 approximation).
          depthWrite: false, // ghost overlay: never occlude schematic geometry.
        });
        ghostMaterialsRef.current.set(layer, material);
      }
      return material;
    };
  }, []);

  useEffect(() => {
    const saved = savedRef.current;
    const ghostMaterials = ghostMaterialsRef.current;
    const merged = mergedRef.current;
    return () => {
      for (const material of ghostMaterials.values()) material.dispose();
      ghostMaterials.clear();
      // Remove + dispose the merged ghost meshes (their geometries are baked
      // copies; the shared ghost materials were disposed above).
      for (const meshes of merged.values()) {
        for (const mesh of meshes) {
          mesh.removeFromParent();
          mesh.geometry.dispose();
        }
      }
      merged.clear();
      // Restore any still-flagged meshes before unmounting (dev scene switch).
      for (const [mesh, state] of saved) {
        mesh.material = state.material;
        mesh.visible = state.visible;
      }
      saved.clear();
    };
  }, []);

  /**
   * Scene walk: capture + hide every flagged mesh, then rebuild ONE merged
   * ghost mesh per layer from all static specs captured so far (world
   * matrices baked; see `mergeStaticByMaterial`). Dynamic meshes (skinned,
   * instanced, dynamic layers) keep the per-mesh ghost material instead.
   */
  const scan = () => {
    // Fresh world matrices: the mount-time scan runs BEFORE the first render
    // (unvisited `matrixWorld` = identity), which would bake every ghost at
    // the origin. Activation-time rescans re-run this cheaply.
    scene.updateMatrixWorld(true);
    scene.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh || savedRef.current.has(mesh)) return;
      const layer = revealLayerOf(mesh, scene);
      if (!layer) return;
      const flags = object as { isInstancedMesh?: boolean; isSkinnedMesh?: boolean };
      const dynamic =
        DYNAMIC_LAYERS.has(layer) || flags.isInstancedMesh === true || flags.isSkinnedMesh === true;
      savedRef.current.set(mesh, {
        material: mesh.material,
        visible: mesh.visible,
        layer,
        individual: dynamic,
      });
      if (dynamic) {
        mesh.material = ghostMaterialFor(layer);
        mesh.visible = revealLayerVisible(
          activeRef.current,
          useSettingsStore.getState().revealLayers,
          layer,
        );
      } else {
        // Static: hidden outright; the per-layer merged mesh renders for it.
        mesh.visible = false;
      }
    });

    // Rebuild the merged ghost mesh per layer: drop the previous bake (its
    // geometry is a disposable copy) and merge ALL static specs captured so
    // far — including meshes saved by earlier scans — so late-mounted meshes
    // are folded in on the next activation.
    const sceneInverse = new Matrix4().copy(scene.matrixWorld).invert();
    const specsByLayer = new Map<string, StaticMeshSpec[]>();
    for (const [mesh, state] of savedRef.current) {
      if (state.individual) continue;
      const specs = specsByLayer.get(state.layer) ?? [];
      specs.push({
        geometry: mesh.geometry,
        material: ghostMaterialFor(state.layer),
        matrix: Array.from(
          new Matrix4().copy(mesh.matrixWorld).premultiply(sceneInverse).elements,
        ),
        mesh,
      });
      specsByLayer.set(state.layer, specs);
    }
    for (const [layer, oldMeshes] of mergedRef.current) {
      if (!specsByLayer.has(layer)) {
        for (const mesh of oldMeshes) {
          mesh.removeFromParent();
          mesh.geometry.dispose();
        }
        mergedRef.current.delete(layer);
      }
    }
    for (const [layer, specs] of specsByLayer) {
      const { groups, unmergeable } = mergeStaticByMaterial(specs);
      const oldMeshes = mergedRef.current.get(layer);
      if (oldMeshes) {
        for (const mesh of oldMeshes) {
          mesh.removeFromParent();
          mesh.geometry.dispose();
        }
      }
      // Unmergeable specs (single-mesh buckets, attribute-layout stragglers,
      // failed merges): keep the ORIGINAL mesh as its own individual ghost —
      // otherwise it would stay hidden with NO merged representative and
      // vanish from the vision reveal entirely.
      for (const spec of unmergeable) {
        const state = savedRef.current.get(spec.mesh);
        if (!state || !state.individual) {
          if (state) state.individual = true;
          spec.mesh.material = ghostMaterialFor(layer);
          spec.mesh.visible = revealLayerVisible(
            activeRef.current,
            useSettingsStore.getState().revealLayers,
            layer,
          );
        }
      }
      if (groups.length === 0) {
        mergedRef.current.delete(layer);
        continue;
      }
      // One draw per (layer, attribute layout): all groups share the layer's
      // ghost material, so they render as one batch. Tagged `excludeVision`
      // so the schematic swap and future re-scans never touch the bake.
      const meshes = groups.map((group) => {
        const mergedMesh = new Mesh(group.geometry, group.material);
        mergedMesh.name = `reveal-layer.${layer}#merged-ghost`;
        mergedMesh.userData = { [VISION_CONFIG.excludeTag]: true };
        mergedMesh.visible = activeRef.current;
        mergedMesh.frustumCulled = false; // baked world-space; no local bounds
        scene.add(mergedMesh);
        return mergedMesh;
      });
      mergedRef.current.set(layer, meshes);
    }
  };

  // Initial pass: after mount, all scene siblings are attached, so flagged
  // dev-room props are hidden from frame one (before any vision toggle).
  useEffect(scan, [scene, ghostMaterialFor]);

  useFrame(() => {
    const { visionActive } = useVisionStore.getState();
    const { revealLayers } = useSettingsStore.getState();
    if (visionActive && !activeRef.current) {
      // Re-walk + rebuild on activation: catches meshes mounted since the
      // last scan (lazy/conditional levels).
      scan();
    }
    // Reveal toggles (RF-022, issue #124) are applied live: any change to the
    // vision flag OR any layer toggle re-applies visibility (per-layer merged
    // meshes keep their layer id in the mesh name; dynamic meshes carry it in
    // their saved state). Cheap: one boolean compare per merged mesh / dynamic
    // mesh per frame.
    const togglesChanged = REVEAL_TOGGLE_IDS.some(
      (id) => revealLayers[id] !== lastTogglesRef.current[id],
    );
    if (visionActive !== activeRef.current || togglesChanged) {
      activeRef.current = visionActive;
      lastTogglesRef.current = { ...revealLayers };
      // Per-frame toggle: one write per merged layer + per dynamic mesh.
      for (const [layer, meshes] of mergedRef.current.entries()) {
        const visible = revealLayerVisible(visionActive, revealLayers, layer);
        for (const mesh of meshes) mesh.visible = visible;
      }
      savedRef.current.forEach((state, mesh) => {
        if (state.individual) {
          mesh.visible = revealLayerVisible(visionActive, revealLayers, state.layer);
        }
      });
    }
  });

  return null;
}
