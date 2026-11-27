import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, CanvasTexture, NearestFilter, RepeatWrapping } from 'three';
import type { Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { VISION_CONFIG } from '@/core/config';
import { visionMixState } from './visionMix';
import { gridTextureRepeat, planeSizeAtDistance } from './visionBackdropMath';

/**
 * Technical grid background (SPEC 04 §3, issue #128): while Vision is active
 * the deep-black background gains a subtle technical-plan grid (2 m cells).
 *
 * Implementation: a camera-following additive backdrop plane at a fixed
 * depth. Additive blending over the (already dark) scene background means at
 * mix 0 it contributes nothing — no hard cut against the normal-mode look —
 * and at mix 1 only the grid lines add light, keeping the cells deep black.
 * `depthTest` stays ON so any geometry closer than the backdrop occludes the
 * grid (the grid reads as a background, never as an overlay on top of the
 * scene); the plane is excluded from the schematic material swap via the
 * `sky-background` category tag.
 *
 * All frame work mutates refs/three.js objects — no React state (AGENTS rule
 * 1). The plane follows the camera every frame it is visible, and its
 * texture repeat is refreshed so cells stay at a constant world scale
 * (`VISION_CONFIG.background.gridCellM` at the backdrop depth) regardless of
 * FOV/aspect changes (including the #128 FOV blend itself).
 */
export function VisionBackground() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const meshRef = useRef<Mesh>(null);

  // Grid tile: one cell, line drawn on the top/left edges so a repeated tile
  // forms a clean square grid (created per mount; disposed on unmount).
  const gridTexture = useMemo(() => {
    const px = 64;
    const canvas = document.createElement('canvas');
    canvas.width = px;
    canvas.height = px;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const thickness = Math.max(1, Math.round(px / 32));
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, px, px);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = thickness;
      ctx.beginPath();
      ctx.moveTo(thickness / 2, 0);
      ctx.lineTo(thickness / 2, px);
      ctx.moveTo(0, thickness / 2);
      ctx.lineTo(px, thickness / 2);
      ctx.stroke();
    }
    const texture = new CanvasTexture(canvas);
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    // Nearest keeps the lines crisp at any repeat density.
    texture.magFilter = NearestFilter;
    return texture;
  }, []);

  useEffect(() => () => gridTexture.dispose(), [gridTexture]);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const mix = visionMixState.mix;
    const mat = mesh.material as MeshBasicMaterial;
    mat.opacity = mix * VISION_CONFIG.background.lineOpacity;
    mesh.visible = mat.opacity > 0.001;
    if (!mesh.visible) return;

    mesh.position.copy(camera.position);
    mesh.quaternion.copy(camera.quaternion);
    mesh.translateZ(-VISION_CONFIG.background.depthM);
    const size = planeSizeAtDistance(
      camera.fov,
      camera.aspect,
      VISION_CONFIG.background.depthM,
    );
    // Slight overscan so camera damping never exposes the plane's edges.
    mesh.scale.set(size.width * 1.2, size.height * 1.2, 1);
    const repeat = gridTextureRepeat(
      size.width * 1.2,
      size.height * 1.2,
      VISION_CONFIG.background.gridCellM,
    );
    gridTexture.repeat.set(repeat.width, repeat.height);
  });
  return (
    <mesh ref={meshRef} visible={false} renderOrder={-1} userData={{ [VISION_CONFIG.excludeCategoryTag]: 'sky-background' }}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={gridTexture}
        transparent
        opacity={0}
        depthWrite={false}
        fog={false}
        blending={AdditiveBlending}
      />
    </mesh>
  );
}
