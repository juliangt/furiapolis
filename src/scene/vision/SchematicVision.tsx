import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { IUniform, Material, Mesh, Object3D, Scene } from 'three';
import { Color, MeshLambertMaterial } from 'three';
import { VISION_CONFIG } from '@/core/config';
import { useVisionStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { visionMixState } from './visionMix';

/**
 * Saved material state per eligible mesh, so deactivation restores the
 * exact original materials (single or array), plus the original base color
 * used as the `uOriginalColor` crossfade endpoint while the mix ramp runs.
 */
interface SavedMaterial {
  material: Material | Material[];
  /** `material.color` of the first saved material (schematic solid as fallback). */
  color: Color;
}

/**
 * Extracts the base color used as the color→B/W crossfade start point.
 * Material arrays (multi-pass meshes) contribute their first slot's color —
 * good enough for a 0.3 s fade, and the exact original materials are still
 * restored verbatim on deactivation.
 */
function originalColor(material: Material | Material[], out: Color): Color {
  const first = Array.isArray(material) ? material[0] : material;
  const color = (first as { color?: Color }).color;
  return color ? out.copy(color) : out.set(VISION_CONFIG.palette.solid);
}

/**
 * Exclusion predicate: a mesh is excluded when it (or any ancestor, so a
 * tagged group excludes its whole subtree) carries one of the config tags:
 * - `userData.excludeVision = true` — per-mesh/group opt-out.
 * - `userData.visionExclude = <category>` — category opt-out (SPEC 04 §3:
 *   sky, particles, HUD-3D sprites, ghost/reveal layers).
 * - `userData.revealLayer = <id>` — reveal-layer meshes (SPEC 04 §2 pass 3,
 *   E04 phase 4): they render only during vision with their own ghost
 *   material owned by `RevealLayers`, never the schematic swap.
 */
function isExcluded(mesh: Mesh, scene: Scene): boolean {
  let node: Object3D | null = mesh;
  while (node && node !== scene) {
    if (node.userData[VISION_CONFIG.excludeTag] === true) return true;
    if (typeof node.userData[VISION_CONFIG.excludeCategoryTag] === 'string') return true;
    if (typeof node.userData[VISION_CONFIG.revealTag] === 'string') return true;
    node = node.parent;
  }
  return false;
}

/**
 * Schematic vision (SPEC 04 / issue #5, E04 phases 1–3).
 *
 * While `visionActive`, the whole scene graph is flattened into a B/W
 * architectural look by swapping every eligible mesh's material(s) for ONE
 * shared high-contrast bone-white `MeshLambertMaterial` (lit by the existing
 * rig's lights, giving the subtle 2-level shading of SPEC 04 §3 for free).
 * Excluded meshes are never touched, so they keep their original materials.
 *
 * PHASE 3 — `uVisionMix` transition (RF-020): the swap is no longer a hard
 * cut. A single module-level scalar (`visionMixState.mix`) ramps 0→1 on
 * activation and 1→0 on deactivation over `VISION_CONFIG.transitionTimeS`,
 * updated imperatively in `useFrame` (no React state, no re-renders; the
 * Zustand store stays boolean).
 *
 * Crossfade mechanism (documented alternative from the phase plan — per-mesh
 * material clones were rejected because arbitrary original material types
 * cannot be re-derived under one schematic shader): the shared schematic
 * material is patched once via `onBeforeCompile` with two uniforms:
 * - `uVisionMix` — the ramp value, mixing the flat schematic albedo back
 *   toward the mesh's saved original base color, so fills crossfade
 *   color→B/W during the ramp.
 * - `uOriginalColor` — refreshed per draw in `onBeforeRender` from the
 *   mesh being rendered (one `Color.copy` per mesh per frame; only while the
 *   schematic material is in use, and the uniform update is negligible).
 * Both endpoints are lambert-lit, so the crossfade is a smooth albedo lerp.
 *
 * The swap itself still happens as a single binary step (at mix leaving 0,
 * restore at mix returning to 0) to keep the scene walk once-per-toggle;
 * what the user perceives during the 0.3 s is a continuous crossfade.
 *
 * Mid-ramp reversibility: the mix approaches the store target linearly each
 * frame, so toggling mid-ramp flips the ramp direction from the current
 * value — the swap state follows `mix > 0`, so it never snaps.
 *
 * IMPLEMENTATION NOTE — why per-mesh swap instead of `scene.overrideMaterial`:
 * `scene.overrideMaterial` is applied by the renderer to EVERY rendered
 * object with no per-mesh escape hatch, so excluded meshes (sky, particles,
 * HUD sprites, later reveal layers) could not keep their materials while it
 * is set.
 *
 * Zero cost when off: the useFrame only compares a boolean (store) and the
 * mix against 0; no scene walk, no allocation. The activation walk itself
 * runs once per toggle. The `vision` input edge is consumed in the Player
 * tick (single `readInput()` call per frame) and routed to
 * `visionStore.toggleVision()`.
 *
 * Known risk validated here (issue #5): `InstancedMesh` renders correctly
 * with the material swap — see `InstancedPillars` in `FrequencyScene.tsx`
 * (E04 phase-1 validation fixture). No fallback needed: three r1xx applies
 * `mesh.material` to instanced draws normally, and the swap is plain
 * `mesh.material = shared`, so instancing is orthogonal.
 */
export function SchematicVision() {
  const scene = useThree((state) => state.scene);
  const savedRef = useRef(new Map<Mesh, SavedMaterial>());
  const swappedRef = useRef(false);

  // The two injected uniforms, kept in stable refs so onBeforeCompile and
  // onBeforeRender share them and useFrame writes `uVisionMix` each frame.
  const mixUniformRef = useRef<IUniform<number>>({ value: 0 });
  const originalColorUniformRef = useRef<IUniform<Color>>({ value: new Color() });

  // Shared flat B/W material: bone white, no textures, lambert shading for
  // the subtle light/dark 2-level read (dim rig lighting is enough at this
  // phase; a dedicated two-tone shader can replace it later without touching
  // call sites since every eligible mesh references this single instance).
  // All per-frame hooks (`onBeforeCompile`, `onBeforeRender`) are wired inside
  // the factory: the shader patch injects the two transition uniforms once,
  // and `onBeforeRender` refreshes `uOriginalColor` per draw (see below).
  const schematicMaterial = useMemo(() => {
    const material = new MeshLambertMaterial({
      color: VISION_CONFIG.palette.solid,
      // Deliberately flat: no specular, no emissive, no maps (SPEC 04 §3).
    });

    // One-shot shader patch: `uVisionMix` crossfades the schematic albedo back
    // toward the per-draw `uOriginalColor`, giving the color→B/W transition.
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uVisionMix = mixUniformRef.current;
      shader.uniforms.uOriginalColor = originalColorUniformRef.current;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          'void main() {',
          [
            'uniform float uVisionMix;',
            'uniform vec3 uOriginalColor;',
            'void main() {',
          ].join('\n'),
        )
        .replace(
          '#include <color_fragment>',
          [
            '#include <color_fragment>',
            // color→B/W crossfade endpoint (RF-020): mix=1 fully schematic.
            'diffuseColor.rgb = mix(uOriginalColor, diffuseColor.rgb, uVisionMix);',
          ].join('\n'),
        );
    };

    // Per-draw original color: refreshed just before each mesh renders, so the
    // ONE shared schematic material crossfades each mesh toward its own saved
    // base color (cheap: one map lookup + Color copy per mesh per frame, and
    // only while the schematic material is in use).
    material.onBeforeRender = (_renderer, _scene, _camera, _geometry, object) => {
      const saved = savedRef.current.get(object as Mesh);
      if (saved) originalColorUniformRef.current.value.copy(saved.color);
    };

    return material;
  }, []);

  // Free GPU resource on unmount (dev-only scene switch recreates this).
  useEffect(() => () => schematicMaterial.dispose(), [schematicMaterial]);

  useFrame((_state) => {
    // NOTE: the `vision` toggle edge is consumed in the Player tick (the only
    // place the per-frame input snapshot is read — `readInput()` is stateful
    // and its edge flags are cleared by the next call, so it must be called
    // exactly once per frame). This component only mirrors the store value.
    const { visionActive } = useVisionStore.getState();

    // --- Ramp (RF-020): approach the store target; reversible mid-ramp ---
    // because the direction is recomputed every frame from the current mix.
    // The ramp advances on the GAME delta (RF-137): pausing mid-ramp holds
    // the crossfade instead of finishing it under the pause screen.
    const step = getGameDelta() / VISION_CONFIG.transitionTimeS;
    const target = visionActive ? 1 : 0;
    const mix = visionMixState.mix;
    visionMixState.mix = mix < target ? Math.min(mix + step, target) : Math.max(mix - step, target);

    // --- Swap state follows the mix, not the boolean (no snap mid-ramp) ---
    if (visionMixState.mix > 0 && !swappedRef.current) {
      // One-shot scene walk: swap every eligible mesh to the shared material.
      savedRef.current.clear();
      scene.traverse((object) => {
        const mesh = object as Mesh;
        if (!mesh.isMesh || isExcluded(mesh, scene)) return;
        savedRef.current.set(mesh, {
          material: mesh.material,
          color: originalColor(mesh.material, new Color()),
        });
        mesh.material = schematicMaterial;
      });
      swappedRef.current = true;
    } else if (visionMixState.mix === 0 && swappedRef.current) {
      // Restore originals exactly as captured (single or array).
      for (const [mesh, saved] of savedRef.current) {
        mesh.material = saved.material;
      }
      savedRef.current.clear();
      swappedRef.current = false;
    }

    if (swappedRef.current) {
      mixUniformRef.current.value = visionMixState.mix;
    }
  });

  return null;
}
