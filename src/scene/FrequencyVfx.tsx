import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, DoubleSide, Vector3 } from 'three';
import type { Mesh, MeshBasicMaterial } from 'three';
import { VISION_CONFIG, bandColor, SPECIAL_SAMPLE_COLOR } from '@/core/config';
import { classifyBand } from '@/core/systems/frequency';
import { gameEvents } from '@/core/events';
import { useToolStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { frequencyNodeRegistry } from '@/entities/frequencyNodeRuntime';
import { playerRuntime } from '@/entities/playerRuntime';
import {
  ringOpacity,
  ringRadiusM,
  tetherRadiusM,
  tetherWavePhase,
  vfxProgress,
} from './frequencyVfxMath';

/**
 * 3D diegetic VFX for the Tuning Fork verbs (issue #195): all the frame
 * systems used to `return null`, so Absorb/Inject/Pulse had NO world-space
 * visuals and the player never saw a spatial link to the machinery.
 *
 * ONE pooled, ref-driven component (no React state, rule 1):
 * - **Tether**: a band-colored glowing beam between Juan and the target
 *   node while `toolStore.capture` (absorb) or `toolStore.injectCast`
 *   (inject) is active — colors from the live target's band;
 * - **Shockwave**: an expanding golden ring on `pulse:released`, scaled to
 *   `payload.radius` so the 8 m Pulse radius finally reads in world space.
 *
 * Everything runs on the simulation clock and carries the Schematic Vision
 * exclusion tag (the vision look owns the screen while it is active).
 */

/** Shockwave ring window (s) — snappy, not lingering. */
const RING_DURATION_S = 0.6;
/** Tether beam base radius (m). */
const TETHER_BASE_RADIUS_M = 0.03;
/** Tether wave speed (turns/s along the beam). */
const TETHER_WAVES_PER_S = 2.5;
/** Shockwave ring color (WORLD_PALETTE.accentGold). */
const RING_COLOR = '#d8a94e';

interface RingState {
  active: boolean;
  originX: number;
  originY: number;
  originZ: number;
  radiusM: number;
  elapsedS: number;
}

export function FrequencyVfx() {
  const tetherRef = useRef<Mesh>(null);
  const tetherMaterialRef = useRef<MeshBasicMaterial>(null);
  const ringRef = useRef<Mesh>(null);
  const ringMaterialRef = useRef<MeshBasicMaterial>(null);
  const ringStateRef = useRef<RingState>({
    active: false,
    originX: 0,
    originY: 0,
    originZ: 0,
    radiusM: 0,
    elapsedS: 0,
  });
  const elapsedRef = useRef(0);

  // Scratch vectors — allocated once, mutated per frame (rule 1).
  const _from = useRef(new Vector3()).current;
  const _to = useRef(new Vector3()).current;
  const _mid = useRef(new Vector3()).current;
  const _dir = useRef(new Vector3()).current;

  // Shockwave: one-shot latch from the event bus.
  useEffect(
    () =>
      gameEvents.on('pulse:released', ({ origin, radius }) => {
        ringStateRef.current = {
          active: true,
          originX: origin.x,
          originY: origin.y,
          originZ: origin.z,
          radiusM: radius,
          elapsedS: 0,
        };
      }),
    [],
  );

  useFrame(() => {
    const delta = getGameDelta(); // simulation clock (issue #187 convention)
    elapsedRef.current += delta;

    // --- Tether (absorb channel OR inject cast) ---------------------------
    const tether = tetherRef.current;
    if (tether) {
      const tool = useToolStore.getState();
      const source = tool.capture.active
        ? { nodeId: tool.capture.sourceId, progress: tool.capture.progress }
        : tool.injectCast.active
          ? { nodeId: tool.injectCast.sourceId, progress: tool.injectCast.progress }
          : null;
      const node = source?.nodeId ? frequencyNodeRegistry.get(source.nodeId) : undefined;
      if (source && node) {
        // Beam from Juan's tool height to the node.
        _from.set(playerRuntime.position.x, playerRuntime.position.y + 1.2, playerRuntime.position.z);
        _to.set(node.position[0], node.position[1], node.position[2]);
        _dir.subVectors(_to, _from);
        const length = _dir.length();
        if (length > 0.01) {
          _mid.copy(_from).addScaledVector(_dir, 0.5);
          tether.visible = true;
          tether.position.copy(_mid);
          // The cylinder's axis is +Y: `lookAt` points +Z at the target, so
          // a +90° X rotation maps +Y onto the previous +Z (beam alignment).
          tether.lookAt(_to);
          tether.rotateX(Math.PI / 2);
          const r = tetherRadiusM(TETHER_BASE_RADIUS_M, source.progress);
          tether.scale.set(r, length, r);
          const material = tetherMaterialRef.current;
          if (material) {
            const band = node.kind === 'emitter' ? classifyBand(node.hz) : (node.bands[0] ?? null);
            material.color.set(band ? bandColor(band) : SPECIAL_SAMPLE_COLOR);
            // Traveling energy wave: opacity pulses along the beam.
            material.opacity =
              0.35 + 0.45 * Math.abs(Math.sin(tetherWavePhase(elapsedRef.current, TETHER_WAVES_PER_S) * Math.PI));
          }
        } else {
          tether.visible = false;
        }
      } else {
        tether.visible = false;
      }
    }

    // --- Shockwave ring -----------------------------------------------------
    const ring = ringRef.current;
    const ringState = ringStateRef.current;
    if (ring) {
      if (ringState.active) {
        ringState.elapsedS += delta;
        const t = vfxProgress(ringState.elapsedS, RING_DURATION_S);
        if (t >= 1) {
          ringState.active = false;
          ring.visible = false;
        } else {
          ring.visible = true;
          ring.position.set(ringState.originX, ringState.originY + 0.05, ringState.originZ);
          ring.rotation.set(-Math.PI / 2, 0, 0);
          const r = ringRadiusM(ringState.elapsedS, RING_DURATION_S, ringState.radiusM);
          ring.scale.set(r, r, 1);
          const material = ringMaterialRef.current;
          if (material) material.opacity = ringOpacity(ringState.elapsedS, RING_DURATION_S) * 0.85;
        }
      } else {
        ring.visible = false;
      }
    }
  });

  return (
    <group
      // Issue #195: VFX carries the vision exclusion tag so Schematic
      // Vision's category swap never turns the beams into opaque fills.
      userData={{ [VISION_CONFIG.excludeCategoryTag]: 'particles' }}
    >
      {/* Absorb/inject tether: unit-height cylinder, scaled to the span. */}
      <mesh ref={tetherRef} visible={false} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 6, 1, true]} />
        <meshBasicMaterial
          ref={tetherMaterialRef}
          transparent
          opacity={0.6}
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      {/* Pulse shockwave: unit ring (r=1) lying on the ground plane. */}
      <mesh ref={ringRef} visible={false} frustumCulled={false}>
        <ringGeometry args={[0.92, 1, 48]} />
        <meshBasicMaterial
          ref={ringMaterialRef}
          color={RING_COLOR}
          transparent
          opacity={0.85}
          side={DoubleSide}
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
