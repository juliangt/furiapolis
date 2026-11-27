import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { IUniform, Material, Mesh, Scene } from 'three';
import { BackSide, Color, MeshBasicMaterial, MeshLambertMaterial } from 'three';
import { VISION_CONFIG } from '@/core/config';
import { useVisionStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { visionMixState } from './visionMix';
import { collectSchematicCandidates, type VisionTagNames } from './schematicCandidates';
import { shadowBudgetAction } from './schematicShadowBudget';

/**
 * Saved material state per eligible mesh, so deactivation restores the
 * exact original materials (single or array), plus the original base color
 * used as the `uOriginalColor` crossfade endpoint while the mix ramp runs.
 * Ink-silhouette meshes (`visionTreatment` tag, E07d phase 6) additionally
 * carry the inverted-hull outline shell spawned for the swap, removed on
 * restore.
 */
interface SavedMaterial {
  material: Material | Material[];
  /** `material.color` of the first saved material (schematic solid as fallback). */
  color: Color;
  /** White contour shell added while swapped (ink-silhouette meshes only). */
  shell?: Mesh;
}

/** Tag names passed to the pure candidate filter (kept in sync with `VISION_CONFIG`). */
const VISION_TAGS: VisionTagNames = {
  exclude: VISION_CONFIG.excludeTag,
  category: VISION_CONFIG.excludeCategoryTag,
  reveal: VISION_CONFIG.revealTag,
  treatment: VISION_CONFIG.treatmentTag,
};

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
 * Pure Lambert fragment-shader patch shared by the bone-white and ink
 * schematic fills (issue #199 phase 2): expects the `uVisionMix` /
 * `uOriginalColor` uniforms to have been wired by the caller, and returns the
 * patched fragment source that (a) crossfades the albedo toward the per-draw
 * original color and (b) steps the LIT output (`outgoingLight`) to two
 * neutral gray tones via `schematicShadingMath`'s 2-tone quantization, so
 * the colored level lights (Abysal orange, Portuary blue) can never tint the
 * B/W blueprint — gray is the only fixed point of any light-color multiply.
 * Quantization blends with `uVisionMix`, so the 0.3 s crossfade stays smooth.
 */
function schematicLambertFragmentPatch(shading: {
  threshold: number;
  darkLevel: number;
  lightLevel: number;
}): (fragmentShader: string) => string {
  return (fragmentShader) =>
    fragmentShader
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
      )
      .replace(
        '#include <opaque_fragment>',
        [
          // Pure B/W shading (issue #199): quantize the LIT color to two
          // neutral gray tones (mirrors schematicShadingMath.twoTone).
          '{',
          'float uLum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));',
          `float uTone = uLum > ${shading.threshold} ? ${shading.lightLevel} : ${shading.darkLevel};`,
          'outgoingLight = mix(outgoingLight, vec3(uTone), uVisionMix);',
          '}',
          '#include <opaque_fragment>',
        ].join('\n'),
      );
}

/**
 * Exclusion tags (see `schematicCandidates.ts` for the predicate itself):
 * - `userData.excludeVision = true` — per-mesh/group opt-out.
 * - `userData.visionExclude = <category>` — category opt-out (SPEC 04 §3:
 *   sky, particles, HUD-3D sprites, ghost/reveal layers).
 * - `userData.revealLayer = <id>` — reveal-layer meshes (SPEC 04 §2 pass 3,
 *   E04 phase 4): they render only during vision with their own ghost
 *   material owned by `RevealLayers`, never the schematic swap.
 */
/**
 * Walks `root`, swapping every eligible mesh not yet in `saved` to the
 * schematic material and recording its original material/base color.
 *
 * Used both by the one-shot activation walk (empty `saved`) and by the
 * periodic re-scan while vision is active (`saved` = already-swapped meshes,
 * so only late-mounted ones are touched — E07b phase 7). Late-mounted meshes
 * appear schematic immediately at the CURRENT mix: `uVisionMix` is a single
 * shared uniform refreshed every frame, so no per-mesh transition state is
 * needed; their saved base color feeds the per-draw `uOriginalColor` via
 * `onBeforeRender`.
 *
 * Selection (eligibility + known-set diff + inherited `visionTreatment`)
 * is delegated to the pure `collectSchematicCandidates` helper (unit-tested
 * without three.js).
 *
 * Ink-silhouette treatment (E07d phase 6, SPEC 04 §3 Kael row): meshes tagged
 * (directly or via an ancestor) with `visionTreatment: 'ink-silhouette'` get
 * the shared BLACK schematic material and an inverted-hull white contour
 * shell (a clone of the mesh with the outline material on back faces, grown
 * along normals) so the player reads as an ink silhouette. The shell is a
 * child of its mesh, tagged `excludeVision` so the re-scan never picks it up,
 * and is removed verbatim on restore. SkinnedMesh clones share the original
 * skeleton, so the contour deforms with the animation.
 */
function swapEligibleMeshes(
  root: Scene,
  saved: Map<Mesh, SavedMaterial>,
  materials: {
    schematic: Material;
    ink: Material;
    shell: Material;
  },
): void {
  const candidates = collectSchematicCandidates(root, saved, VISION_TAGS);
  for (const { node: candidate, treatment } of candidates) {
    const mesh = candidate as Mesh;
    const shell =
      treatment === 'ink-silhouette' ? buildInkShell(mesh, materials.shell) : undefined;
    saved.set(mesh, {
      material: mesh.material,
      color: originalColor(mesh.material, new Color()),
      shell,
    });
    mesh.material = treatment === 'ink-silhouette' ? materials.ink : materials.schematic;
  }
}

/**
 * Builds the inverted-hull contour shell for an ink-silhouette mesh: a clone
 * sharing geometry (and, for skinned meshes, the SAME skeleton instance) with
 * the back-face white outline material, added as a child so it follows the
 * mesh transform. Tagged `excludeVision` so the vision re-scan ignores it.
 * Shared GPU resources are never disposed per shell (geometry/material are
 * owned elsewhere) — removing it from the parent is the full teardown.
 */
function buildInkShell(mesh: Mesh, shellMaterial: Material): Mesh {
  const shell = mesh.clone();
  shell.material = shellMaterial;
  shell.castShadow = false;
  shell.receiveShadow = false;
  shell.userData = { [VISION_CONFIG.excludeTag]: true };
  mesh.add(shell);
  return shell;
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
 * restore at mix returning to 0); what the user perceives during the 0.3 s
 * is a continuous crossfade.
 *
 * E07b phase 7 — late-mounted meshes: entities/props spawned WHILE vision is
 * active miss the one-shot activation walk, so while the swap is live the
 * scene graph is re-walked every `VISION_CONFIG.rescanIntervalS` of game
 * delta and only meshes not yet swapped are picked up (see
 * `schematicCandidates.ts` and `swapEligibleMeshes` below). They appear
 * schematic immediately at the current mix; when the mix returns to 0 their
 * originals restore like everything else.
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
  const gl = useThree((state) => state.gl);
  const savedRef = useRef(new Map<Mesh, SavedMaterial>());
  const swappedRef = useRef(false);
  /** GAME-delta accumulator for the throttled mid-vision re-scan. */
  const rescanTimerRef = useRef(0);
  /** Shadow-map freeze state (issue #199 draw-call budget, see below). */
  const shadowFrozenRef = useRef(false);

  // Safety net: never leave the renderer with frozen shadow maps on unmount.
  useEffect(
    () => () => {
      gl.shadowMap.autoUpdate = true;
    },
    [gl],
  );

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

    // One-shot shader patch: `uVisionMix` crossfade + pure B/W 2-tone
    // quantization of the LIT output (issue #199).
    const fragmentPatch = schematicLambertFragmentPatch(VISION_CONFIG.shading);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uVisionMix = mixUniformRef.current;
      shader.uniforms.uOriginalColor = originalColorUniformRef.current;
      shader.fragmentShader = fragmentPatch(shader.fragmentShader);
    };
    // Per-draw original color: refreshed just before each mesh renders, so the
    // ONE shared schematic material crossfades each mesh toward its own saved
    // base color (cheap: one map lookup + Color copy per mesh per frame).
    material.onBeforeRender = (_renderer, _scene, _camera, _geometry, object) => {
      const saved = savedRef.current.get(object as Mesh);
      if (saved) originalColorUniformRef.current.value.copy(saved.color);
    };

    return material;
  }, []);

  // Ink-silhouette fill (E07d phase 6, SPEC 04 §3 Kael row): same shared,
  // ramp-crossfaded swap as the bone-white solid, but in ink black — the
  // player reads as a silhouette instead of architecture. Same shader patch
  // (the two fills share the SAME uniform objects, so the ramp, the per-mesh
  // crossfade and the 2-tone quantization stay perfectly in sync).
  const inkMaterial = useMemo(() => {
    const material = new MeshLambertMaterial({
      color: VISION_CONFIG.palette.ink,
      // Flat near-black: quantization keeps the silhouette read dark
      // (lit values stay below the threshold → dark tone).
    });
    const fragmentPatch = schematicLambertFragmentPatch(VISION_CONFIG.shading);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uVisionMix = mixUniformRef.current;
      shader.uniforms.uOriginalColor = originalColorUniformRef.current;
      shader.fragmentShader = fragmentPatch(shader.fragmentShader);
    };
    material.onBeforeRender = (_renderer, _scene, _camera, _geometry, object) => {
      const saved = savedRef.current.get(object as Mesh);
      if (saved) originalColorUniformRef.current.value.copy(saved.color);
    };
    return material;
  }, []);

  // Ink-silhouette contour (SPEC 04 §3: white outline): inverted-hull shell
  // material — back faces of a clone grown along vertex normals by
  // `uInkOutlineWidth * uVisionMix`, so only the rim around the black fill
  // shows as a constant-width white contour. Unlit (basic) so the line stays
  // pure white; the same `uVisionMix` ramp grows the shell in with the rest
  // of the transition.
  const inkShellMaterial = useMemo(() => {
    const material = new MeshBasicMaterial({
      color: VISION_CONFIG.palette.playerOutline,
      side: BackSide,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uVisionMix = mixUniformRef.current;
      shader.uniforms.uInkOutlineWidth = { value: VISION_CONFIG.inkSilhouette.outlineWidthM };
      shader.vertexShader = shader.vertexShader
        .replace(
          'void main() {',
          ['uniform float uVisionMix;', 'uniform float uInkOutlineWidth;', 'void main() {'].join(
            '\n',
          ),
        )
        .replace(
          '#include <begin_vertex>',
          [
            '#include <begin_vertex>',
            // Offset BEFORE morphtarget/skinning chunks, so the shell is
            // deformed by the skeleton together with the fill mesh.
            'transformed += normal * uInkOutlineWidth * uVisionMix;',
          ].join('\n'),
        );
    };
    return material;
  }, []);

  // Free GPU resources on unmount (dev-only scene switch recreates this).
  useEffect(
    () => () => {
      schematicMaterial.dispose();
      inkMaterial.dispose();
      inkShellMaterial.dispose();
    },
    [schematicMaterial, inkMaterial, inkShellMaterial],
  );

  useFrame((state) => {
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
      swapEligibleMeshes(scene, savedRef.current, {
        schematic: schematicMaterial,
        ink: inkMaterial,
        shell: inkShellMaterial,
      });
      swappedRef.current = true;
    } else if (visionMixState.mix === 0 && swappedRef.current) {
      // Restore originals exactly as captured (single or array) — including
      // meshes mounted mid-vision and caught by the re-scan below. Ink meshes
      // also drop their contour shells.
      for (const [mesh, saved] of savedRef.current) {
        mesh.material = saved.material;
        saved.shell?.removeFromParent();
      }
      savedRef.current.clear();
      swappedRef.current = false;
      rescanTimerRef.current = 0;
    }

    // --- Re-scan (E07b phase 7): catch meshes mounted while vision is on ---
    // Enemies/props spawned mid-vision miss the one-shot activation walk, so
    // while the swap is live we re-walk the graph every `rescanIntervalS` of
    // GAME delta (pause-safe, matching the ramp). Cost: one traverse per
    // interval; the known-set diff means only NEW eligible meshes are touched.
    if (swappedRef.current) {
      rescanTimerRef.current += getGameDelta();
      if (rescanTimerRef.current >= VISION_CONFIG.rescanIntervalS) {
        rescanTimerRef.current = 0;
        swapEligibleMeshes(scene, savedRef.current, {
          schematic: schematicMaterial,
          ink: inkMaterial,
          shell: inkShellMaterial,
        });
      }
    }

    if (swappedRef.current) {
      mixUniformRef.current.value = visionMixState.mix;
    }

    // --- Draw-call budget (issue #199): freeze shadow maps at full vision ---
    // The shadow pass is the dominant vision-spike cost (every castShadow
    // mesh re-renders into the light maps each frame). Under fully saturated
    // Schematic Vision the fills are 2-tone quantized grays and the line work
    // belongs to the outline pass, so one final shadow update on entry keeps
    // the static architecture shaded and per-frame re-renders stop. The pure
    // `shadowBudgetAction` state machine fires exactly once per edge; the
    // fade-out (mix < 1) resumes live shadows. Detection is geometric, so no
    // gameplay outcome changes.
    const shadowAction = shadowBudgetAction(visionMixState.mix, shadowFrozenRef.current);
    if (shadowAction === 'freeze') {
      state.gl.shadowMap.needsUpdate = true;
      state.gl.shadowMap.autoUpdate = false;
      shadowFrozenRef.current = true;
    } else if (shadowAction === 'resume') {
      state.gl.shadowMap.autoUpdate = true;
      shadowFrozenRef.current = false;
    }
  });

  return null;
}
