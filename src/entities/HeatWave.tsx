import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Mesh, ShaderMaterial } from 'three';
import { gameEvents } from '@/core/events';
import { BOSS_CONFIG, VISION_CONFIG } from '@/core/config';
import { getGameDelta } from '@/core/time';
import {
  createHeatWave,
  heatWaveBandHalfWidth,
  isHeatWaveHit,
  tickHeatWave,
  type HeatWaveState,
} from '@/core/systems/heatWave';
import { registerDamageVolume, setDamageVolumeInside, unregisterDamageVolume } from './damageVolumeRuntime';
import { playerRuntime } from './playerRuntime';
import { InteractiveNode } from './InteractiveNode';
import { makeHeatWaveMaterial } from './heatWaveMaterial';

/**
 * Boss Phase-1 heat-wave attack (RF-070, SPEC 08 §2 + §6 rule 5 — E16 part
 * 3, issue #17).
 *
 * Subscribes to `boss:attack-fired` (timerId `heat-wave`, phase-1) and
 * spawns an expanding ground-level ring per firing from a fixed pool
 * (`BOSS_CONFIG.phase1.heatWavePoolSize` — the 6 s period never needs more
 * than 2 live waves; the pool caps worst cases). All wave math is the pure
 * system `core/systems/heatWave.ts`; this entity only advances instances on
 * the GAME clock (RF-137), renders the annulus (torus scaled to the band
 * width), and reports contact through the shared damage-volume registry
 * (source `heat-wave` — 30 per contact with its own cooldown, resolved by
 * the scene's single `DamageVolumeCoordinator` like every other hazard).
 *
 * Fairness (§6 rule 5): the band width is ≥ speed × `jumpWindowS`, so the
 * wave takes at least the window seconds to sweep any radius — a jump
 * whose feet clear `heightM` for the whole transit is safe. Unit-tested in
 * `core/systems/heatWave.test.ts`.
 *
 * Frame rules (AGENTS.md #1): wave radii live in refs; meshes/materials are
 * mutated per frame — no React state in the loop.
 */

const CFG = BOSS_CONFIG.phase1.heatWave;

/** Wave plane height (the ring deck top the wave rides on). */
const DECK_TOP_Y = 0.3;

export function HeatWave() {
  const poolSize = BOSS_CONFIG.phase1.heatWavePoolSize;
  const meshRefs = useRef<Array<Mesh | null>>([]);
  // Additive radial-gradient shader surfaces (issue #197): white-hot leading
  // rim over an amber-red trailing wake. One per pooled slot (per-slot life
  // fade + flicker seed); disposed on unmount.
  const materials = useMemo(
    () =>
      Array.from({ length: poolSize }, (_, i) =>
        makeHeatWaveMaterial('#fff3d6', '#ff5a26', (i * Math.PI) / 3),
      ),
    [poolSize],
  );
  useEffect(
    () => () => {
      for (const mat of materials) mat.dispose();
    },
    [materials],
  );
  const wavesRef = useRef<HeatWaveState[]>(
    Array.from({ length: poolSize }, () => createHeatWave(CFG)),
  );
  /** Accumulated GAME seconds driving the shader shimmer (RF-137). */
  const gameTimeRef = useRef(0);

  useEffect(() => {
    registerDamageVolume('boss.heat-wave', 'heat-wave');
    return () => unregisterDamageVolume('boss.heat-wave');
  }, []);

  useEffect(() => {
    return gameEvents.on('boss:attack-fired', ({ timerId }) => {
      if (timerId !== 'heat-wave') return;
      // Spawn into the first free slot (all busy → the oldest wave is at
      // maxRadius and finishes next tick anyway; skip is the safe move).
      const waves = wavesRef.current;
      const slot = waves.findIndex((w) => w.finished);
      if (slot === -1) return;
      waves[slot] = createHeatWave(CFG);
    });
  }, []);

  useFrame(() => {
    const delta = getGameDelta();
    const waves = wavesRef.current;
    const half = heatWaveBandHalfWidth(CFG);
    let anyHit = false;

    // Shader clock: game time (RF-137 — the shimmer freezes while paused);
    // written through the mesh's material per slot below (rule 1).
    gameTimeRef.current += delta;

    for (let i = 0; i < waves.length; i++) {
      const wave = waves[i];
      tickHeatWave(wave, CFG, delta);

      const mesh = meshRefs.current[i];
      if (mesh) {
        const visible = !wave.finished && wave.radiusM > CFG.startRadiusM;
        mesh.visible = visible;
        if (visible) {
          // Non-uniform scale on the unit torus (major radius 1, tube 1):
          // X/Y scale = the wave radius, Z (tube axis) = the band half
          // width — plan-view band width matches the hit test exactly.
          mesh.scale.set(wave.radiusM, wave.radiusM, half);
          // Shader uniforms through the mesh's material (rule-1 frame
          // mutation): shimmer clock + life fade near the end of the run.
          const mat = mesh.material as ShaderMaterial | undefined;
          if (mat) {
            mat.uniforms.uTime.value = gameTimeRef.current;
            mat.uniforms.uLifeFade.value = Math.min(
              1,
              (CFG.maxRadiusM - wave.radiusM) / 4 + 0.25,
            );
          }
        }
      }

      if (!anyHit) {
        const p = playerRuntime.position;
        const radius = Math.hypot(p.x, p.z);
        // The arena deck top is the wave plane (feet at player.y - capsule
        // base ~0.9 m); graybox: feet height proxy = p.y − deck, available
        // via the runtime position vs the deck top the wave rides on.
        anyHit = isHeatWaveHit(wave, CFG, radius, p.y - DECK_TOP_Y);
      }
    }
    setDamageVolumeInside('boss.heat-wave', anyHit);
  });

  return (
    <InteractiveNode id="boss.heat-wave" position={[0, DECK_TOP_Y, 0]}>
      {/* Pooled wave rings. Unit torus (major 1 / tube 1) scaled per frame:
          X/Y = wave radius, Z = band half width (plan-view width matches the
          hit test; §2 height ≈ 2 × half). */}
      {Array.from({ length: poolSize }, (_, i) => (
        <mesh
          key={i}
          ref={(node) => {
            meshRefs.current[i] = node;
          }}
          rotation-x={-Math.PI / 2}
          visible={false}
          userData={{ [VISION_CONFIG.excludeTag]: true }}
        >
          <torusGeometry args={[1, 1, 8, 96]} />
          <primitive
            object={materials[i]}
            attach="material"
          />
        </mesh>
      ))}
    </InteractiveNode>
  );
}
