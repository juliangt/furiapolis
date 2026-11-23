import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Material, Mesh, Object3D, Scene } from 'three';
import { MeshBasicMaterial } from 'three';
import { VISION_CONFIG } from '@/core/config';
import { useVisionStore } from '@/core/store';

/**
 * Saved per-mesh state so deactivation restores the exact original material
 * and visibility flag.
 */
interface SavedRevealMesh {
  material: Material | Material[];
  visible: boolean;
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
 * Ghost reveal layers (SPEC 04 §2 pass 3, E04 phase 4).
 *
 * Meshes flagged with `userData.revealLayer = <id>` (cables, pipes,
 * vision-cone, …) are invisible in normal mode and render ONLY while vision
 * is active, using ONE shared translucent ghost material per layer (grouped
 * by shared material to minimize state changes). Per SPEC 04 §3,
 * cables/pipes read as black dashed/thin line work — approximated here with
 * a translucent wireframe fill (documented phase-4 simplification); cones use
 * the 30% accent yellow (see `RevealCone`).
 *
 * Levels/E09 flag meshes via `userData` only: this component has NO imports
 * from `entities/` or level code — the scene composes.
 *
 * Scan strategy: one full scene walk on mount (hides everything flagged up
 * front, whatever the vision state) plus a re-walk on every vision ACTIVATION
 * to catch meshes mounted after mount (lazy/conditional levels). Per-frame
 * cost is a boolean compare + a `visible` write per flagged mesh; no React
 * state, no allocations while idle.
 */
export function RevealLayers() {
  const scene = useThree((state) => state.scene);
  const savedRef = useRef(new Map<Mesh, SavedRevealMesh>());
  const activeRef = useRef(false);

  // ONE shared ghost material per reveal layer id: cables/pipes get the black
  // wireframe (translucent), cones the yellow 30% fill. Created lazily on
  // first use per layer and reused by every mesh in that layer (single GL
  // state switch per layer per frame).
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
    return () => {
      for (const material of ghostMaterials.values()) material.dispose();
      ghostMaterials.clear();
      // Restore any still-flagged meshes before unmounting (dev scene switch).
      for (const [mesh, state] of saved) {
        mesh.material = state.material;
        mesh.visible = state.visible;
      }
      saved.clear();
    };
  }, []);

  /** Scene walk: capture + hide + ghost-material every flagged mesh. */
  const scan = () => {
    scene.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh || savedRef.current.has(mesh)) return;
      const layer = revealLayerOf(mesh, scene);
      if (!layer) return;
      savedRef.current.set(mesh, { material: mesh.material, visible: mesh.visible });
      mesh.material = ghostMaterialFor(layer);
      mesh.visible = activeRef.current;
    });
  };

  // Initial pass: after mount, all scene siblings are attached, so flagged
  // dev-room props are hidden from frame one (before any vision toggle).
  useEffect(scan, [scene, ghostMaterialFor]);

  useFrame(() => {
    const { visionActive } = useVisionStore.getState();
    if (visionActive && !activeRef.current) {
      // Re-walk on activation: catches meshes mounted since the last scan.
      scan();
    }
    if (visionActive !== activeRef.current) {
      activeRef.current = visionActive;
      for (const mesh of savedRef.current.keys()) mesh.visible = visionActive;
    }
  });

  return null;
}
