/**
 * Procedural per-stratum Image-Based Lighting (issue #191).
 *
 * No `scene.environment` / PMREM was configured anywhere, leaving the
 * high-metalness Art Déco materials (WORLD_PALETTE.floor metalness 0.55,
 * rivet/beam/lamp-post presets 0.70–0.85, Blender brass/iron/copper) flat
 * and dark: in three.js PBR the diffuse ambient/hemisphere light scales by
 * `(1 - metalness)`, so metal reads only through envMap specular.
 *
 * This module builds a tiny offscreen "studio" scene (colored lightformer
 * panels matching the stratum's key/rim/horizon palette) that
 * `ProceduralIBL` renders through `PMREMGenerator` once on mount. Scene
 * building/disposal is plain three.js — no GL context — so it is fully
 * unit-testable headless; only `pmrem.fromScene` needs the renderer (kept
 * in the thin React component).
 */
import { BackSide, Mesh, MeshBasicMaterial, PlaneGeometry, Scene } from 'three';

/** Minimal lighting snapshot needed to derive the panel palette. */
export interface IBLSourceLighting {
  key: { color: string };
  rim: { color: string };
  hemisphere: { sky: string };
}

/** One lightformer panel in the studio scene (unit quad, facing origin). */
export interface IBLPanelSpec {
  color: string;
  /** Panel center position (studio units — normalized by PMREM anyway). */
  x: number;
  y: number;
  z: number;
  /** Quad edge length. */
  size: number;
  /** Emissive strength → basic material color multiplied. */
  intensity: number;
}

/**
 * Derive the studio panel layout from the stratum's light rig (issue #191):
 * key panel above (warm key bounce), rim panel behind (cold contraluz),
 * horizon ring panels at eye level (hemisphere sky) + a dim floor panel
 * (hemisphere ground analogue) so upward-facing metal isn't pure black.
 */
export function iblPanelsFromLighting(lighting: IBLSourceLighting): IBLPanelSpec[] {
  return [
    // Key: large warm panel overhead, slightly offset.
    { color: lighting.key.color, x: 2, y: 6, z: 2, size: 8, intensity: 1.0 },
    // Rim: cold back light opposite the key.
    { color: lighting.rim.color, x: -4, y: 3, z: -4, size: 6, intensity: 0.8 },
    // Horizon: two mid panels at eye level with the hemisphere sky color.
    { color: lighting.hemisphere.sky, x: 6, y: 1, z: 0, size: 5, intensity: 0.5 },
    { color: lighting.hemisphere.sky, x: 0, y: 1, z: -6, size: 5, intensity: 0.5 },
    // Floor bounce: dim panel below so downward metal isn't black.
    { color: lighting.hemisphere.sky, x: 0, y: -6, z: 0, size: 10, intensity: 0.15 },
  ];
}

/** Build the offscreen studio scene from panel specs (headless-safe). */
export function createEnvironmentStudio(panels: readonly IBLPanelSpec[]): Scene {
  const scene = new Scene();
  for (const panel of panels) {
    const material = new MeshBasicMaterial({ color: panel.color, side: BackSide });
    material.color.multiplyScalar(panel.intensity);
    const mesh = new Mesh(new PlaneGeometry(panel.size, panel.size), material);
    mesh.position.set(panel.x, panel.y, panel.z);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  }
  return scene;
}

/**
 * Dispose the studio scene: geometry + material per mesh, then clear.
 * Called on unmount / palette change (issue #191 disposal lifecycle).
 */
export function disposeEnvironmentStudio(scene: Scene): void {
  for (const child of [...scene.children]) {
    if (child instanceof Mesh) {
      child.geometry.dispose();
      (child.material as MeshBasicMaterial).dispose();
    }
    scene.remove(child);
  }
}

/**
 * Per-stratum `scene.environmentIntensity` (issue #191): zeroed cleanly
 * during Schematic Vision (the flat-shaded schematic look must not receive
 * specular IBL). Pure arithmetic so the frame component stays thin.
 */
export function environmentIntensityForFrame(baseIntensity: number, visionMix: number): number {
  return baseIntensity * (1 - Math.min(1, Math.max(0, visionMix)));
}
