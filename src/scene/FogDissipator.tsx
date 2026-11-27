import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BackSide, CanvasTexture, RepeatWrapping, Vector3 } from 'three';
import type { FogExp2, Mesh, MeshBasicMaterial } from 'three';
import { FOG_PULSE_CONFIG, VISION_CONFIG } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useVisionStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { hatchOverlayOpacity, planeSizeAtDistance } from './vision/visionBackdropMath';

/**
 * Niebla reactiva (RF-024, E08 part 3):
 *
 * 1. PULSO DISIPA NIEBLA — on `pulse:released` the level's FogExp2 density
 *    ramps down to `FOG_PULSE_CONFIG.residualDensityFactor × base` over
 *    `attackS`, holds the window open for `dissipateS` (8 s, RF-014) and
 *    ramps back over `releaseS`. A local fog SHELL (BackSide sphere at the
 *    pulse origin, fog-colored, dissolving) sells the "hole in the fog"
 *    without any custom fog shader — geometry inside the radius reads
 *    immediately while the global density dip opens the mid-distance.
 *
 * 2. VISIÓN ESQUEMÁTICA = TRAMA — while vision is active, the fog's real
 *    density is attenuated (`vision.densityFactor`) and the fog is drawn as
 *    a DOT HATCH (SPEC 04 §4, issue #128): a camera-facing screen-space
 *    overlay (dot-grid canvas texture) whose opacity scales with the
 *    EFFECTIVE density (manifest x pulse factor), so the area a pulse
 *    opened reads clean for its 8 s window. The overlay + shell are tagged
 *    `visionExclude` so SchematicVision never swaps their materials
 *    (SPEC 04 §3 category opt-out).
 *
 * All frame work mutates refs/engine objects — no React state (AGENTS rule
 * 1). Baseline density is captured from `scene.fog` (the manifest drives
 * color/density — nothing hardcoded here).
 */
export function FogDissipator() {
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const shellRef = useRef<Mesh>(null);
  const hatchRef = useRef<Mesh>(null);

  // Baseline manifest density (captured once — the level mounts fog before).
  const baseDensity = useRef<number | null>(null);
  // Pulse window state (seconds elapsed since `pulse:released`, or done).
  const pulse = useRef({ active: false, t: Infinity, origin: new Vector3(), radius: 10 });
  /* eslint-disable react-hooks/immutability -- engine interop: scene fog,
     refs and material uniforms are mutated in place per frame (same pattern
     as StatsSampler / CameraRig). */


  // Dot-hatch texture for the vision representation (SPEC 04 §4, issue #128:
  // fog reads as a dot grid, not diagonal lines — 64px canvas tile).
  const hatchTexture = useMemo(() => {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      const step = FOG_PULSE_CONFIG.vision.dotSpacingPx;
      const radius = FOG_PULSE_CONFIG.vision.dotRadiusPx;
      for (let x = step / 2; x < size; x += step) {
        for (let y = step / 2; y < size; y += step) {
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    const texture = new CanvasTexture(canvas);
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    return texture;
  }, []);

  // The hatch tile is created per mount (not part of the shared asset cache):
  // dispose it on unmount so level switches release its GPU texture.
  useEffect(() => () => hatchTexture.dispose(), [hatchTexture]);

  useEffect(() => {
    const offPulse = gameEvents.on('pulse:released', ({ origin, radius }) => {
      pulse.current.active = true;
      pulse.current.t = 0;
      pulse.current.origin.set(origin.x, origin.y, origin.z);
      pulse.current.radius = radius;
    });
    return () => {
      offPulse();
      // Restore the manifest density on unmount (level switch safety).
      const fog = scene.fog as FogExp2 | null;
      if (fog && baseDensity.current !== null) fog.density = baseDensity.current;
    };
  }, [scene]);

  useFrame(() => {
    const fog = scene.fog as FogExp2 | null;
    if (!fog) return;
    if (baseDensity.current === null) baseDensity.current = fog.density;
    const base = baseDensity.current;
    // Respect pauses / the game clock (same convention as the other systems).
    const delta = getGameDelta();
    const cfg = FOG_PULSE_CONFIG;

    // --- 1. Pulse dissipation window -------------------------------------
    const p = pulse.current;
    let pulseFactor = 1;
    if (p.active) {
      p.t += delta;
      const total = cfg.dissipateS + cfg.releaseS;
      if (p.t >= total) {
        p.active = false;
      } else if (p.t < cfg.attackS) {
        // Attack: quick ramp to the residual density.
        const k = p.t / cfg.attackS;
        pulseFactor = 1 + (cfg.residualDensityFactor - 1) * k;
      } else if (p.t < cfg.dissipateS) {
        pulseFactor = cfg.residualDensityFactor;
      } else {
        // Release: fog rolls back in.
        const k = (p.t - cfg.dissipateS) / cfg.releaseS;
        pulseFactor = cfg.residualDensityFactor + (1 - cfg.residualDensityFactor) * k;
      }
    }

    // --- 2. Vision trama: attenuated real fog + hatch overlay ------------
    const visionActive = useVisionStore.getState().visionActive;
    const visionFactor = visionActive ? cfg.vision.densityFactor : 1;

    fog.density = base * pulseFactor * visionFactor;

    // Local dissolving shell at the pulse origin.
    const shell = shellRef.current;
    if (shell) {
      const mat = shell.material as MeshBasicMaterial;
      mat.color.copy(fog.color);
      if (p.active && p.t < cfg.dissipateS) {
        shell.visible = true;
        shell.position.copy(p.origin);
        const expandK = Math.min(1, p.t / cfg.shell.expandS);
        const eased = 1 - (1 - expandK) * (1 - expandK); // ease-out quad
        shell.scale.setScalar(Math.max(0.15, eased * p.radius));
        mat.opacity = cfg.shell.opacity * Math.max(0, 1 - p.t / cfg.dissipateS) * (visionActive ? 0 : 1);
      } else {
        shell.visible = false;
      }
    }

    // Camera-facing hatch overlay (screen-space via world-sized plane). The
    // opacity consumes the EFFECTIVE density (base x pulse factor), so the
    // area a pulse opened reads clean for its 8 s window (SPEC 04 §4 #128).
    const hatch = hatchRef.current;
    if (hatch) {
      const mat = hatch.material as MeshBasicMaterial;
      const opacity = visionActive
        ? hatchOverlayOpacity(fog.density, cfg.vision.densityToOpacity, cfg.vision.hatchOpacity)
        : 0;
      mat.opacity = opacity;
      hatch.visible = opacity > 0.001;
      if (hatch.visible) {
        const fov = (camera as { fov?: number }).fov ?? 60;
        const distance = 1.5;
        const aspect = (camera as { aspect?: number }).aspect ?? 1;
        const size = planeSizeAtDistance(fov, aspect, distance);
        hatch.position.copy(camera.position);
        hatch.quaternion.copy(camera.quaternion);
        hatch.translateZ(-distance);
        const width = size.width * 1.1;
        const height = size.height * 1.1;
        hatch.scale.set(width, height, 1);
        // Keep the hatch dots at a constant screen-space density.
        hatchTexture.repeat.set(width * 5, height * 5);
      }
    }
  });

  return (
    <>
      {/* Local fog shell (visible from inside, fog-exempt material). */}
      <mesh ref={shellRef} visible={false} renderOrder={900} userData={{ [VISION_CONFIG.excludeCategoryTag]: 'sky' }}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshBasicMaterial side={BackSide} transparent opacity={0} depthWrite={false} fog={false} />
      </mesh>
      {/* Vision hatch overlay (trama de niebla, SPEC RF-024). */}
      <mesh ref={hatchRef} visible={false} renderOrder={901} userData={{ [VISION_CONFIG.excludeCategoryTag]: 'sky' }}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={hatchTexture}
          transparent
          opacity={0}
          depthTest={false}
          depthWrite={false}
          fog={false}
          blending={AdditiveBlending}
        />
      </mesh>
    </>
  );
}
