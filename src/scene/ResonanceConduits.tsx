import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CatmullRomCurve3, Vector3, type MeshStandardMaterial } from 'three';
import { WORLD_PALETTE, type Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useSaveStore } from '@/core/store';
import {
  conduitGlowLevels,
  createResonanceConduits,
  noteConduitFail,
  noteConduitProgress,
  noteConduitSuccess,
} from '@/core/systems';

/**
 * Resonance conduits (E14 / issue #15 part 3, SPEC 09 §N6) — the spatial
 * ORDER HINT between chain resonators: one glowing arc per consecutive pair
 * in the required echo order. The pure segment mapping lives in
 * `core/systems/resonanceConduits.ts`; this component only renders it:
 *
 * - subscribes to the Part 2 chain bus events (`chain:progress` /
 *   `chain:success` / `chain:failed`, filtered by `chainId`) and updates a
 *   frame-mutable ref — no React state, no per-frame allocations (rule 1);
 * - per-frame: lerps each segment material's emissiveIntensity toward its
 *   glow level (dark ~0.12 subtle PBR shimmer, lit 1.4; a fail flickers the
 *   run dark over the 0.9 s feedback window, matching the door flash);
 * - LATCHES open on `chain:success` (RF-087 family): a solved chain's
 *   conduits stay lit through death/respawn, seeded from the save on mount.
 *
 * VISION LAYER CHOICE (SPEC 04 §3): the arcs are tagged `excludeVision`
 * like every other frequency element, so under the schematic swap they keep
 * their own emissive glow instead of the black ghost wireframe — the order
 * hint stays readable in Visión Esquemática (the reveal-ghost pass would
 * collapse all segments into ONE shared layer material, erasing the
 * per-segment chain state). Subtly visible in PBR too (RF-110 ear-first
 * pairing: the arcs carry the same accent gold as the echo rings).
 */
export interface ResonanceConduitsProps {
  /** Chain id this run of conduits is bound to (event payload filter). */
  chainId: string;
  /**
   * Resonator anchor points IN CHAIN ORDER (world space). Segment i is the
   * arc between points[i] and points[i+1]; length ≥ 2.
   */
  points: readonly Vec3[];
  /** Arc rise above the straight midpoint, meters (visual lift). */
  rise?: number;
  /** Tube radius, meters. */
  radius?: number;
}

/** Emissive intensities (lerp targets). */
const GLOW_DARK = 0.12;
const GLOW_LIT = 1.4;
/** Failed-flash duration, s (matches the door placeholder flash window). */
const FAIL_FLASH_S = 0.9;
/** Issue #195: traveling pulse speed (chain sweeps per second). */
const TRAVEL_TURNS_PER_S = 0.5;
/** Issue #195: emissive boost at the traveling wave crest. */
const TRAVEL_BOOST = 1.2;

export function ResonanceConduits({ chainId, points, rise = 1.6, radius = 0.06 }: ResonanceConduitsProps) {
  if (points.length < 2) {
    throw new Error('ResonanceConduits: at least two points (one segment) are required');
  }

  // Pure conduit state (mount-static: the chain order never changes live).
  const stateRef = useRef(createResonanceConduits(points.length - 1));
  const flashRemainingRef = useRef(0);
  // Issue #195: traveling wave position (wraps in [0, 1)).
  const travelRef = useRef(0);
  // Per-segment materials (each arc owns one — per-segment emissive needs
  // its own material; the RevealLayers ghost shares one per LAYER instead).
  const materialsRef = useRef<Array<MeshStandardMaterial | null>>([]);

  useEffect(() => {
    const state = stateRef.current;
    // Seed the latch from the save: a solved chain mounts with the run lit.
    if (useSaveStore.getState().puzzlesSolved.includes(chainId)) {
      noteConduitSuccess(state);
    }
    const offs = [
      // `chain:progress` carries the 0-based resonator position; the segment
      // INTO that resonator (orderIndex, 1-based count of leading segments)
      // lights up — see resonanceConduits.ts.
      gameEvents.on('chain:progress', ({ chainId: id, orderIndex }) => {
        if (id !== chainId) return;
        noteConduitProgress(state, orderIndex + 1);
      }),
      gameEvents.on('chain:success', ({ chainId: id }) => {
        if (id !== chainId) return;
        noteConduitSuccess(state);
      }),
      gameEvents.on('chain:failed', ({ chainId: id, reason }) => {
        if (id !== chainId) return;
        noteConduitFail(state, reason);
        flashRemainingRef.current = FAIL_FLASH_S;
      }),
    ];
    return () => {
      for (const off of offs) off();
    };
  }, [chainId]);

  // One arc curve per segment (mount-static geometry).
  const curves = useMemo(
    () =>
      points.slice(0, -1).map((start, i) => {
        const end = points[i + 1]!;
        const mid = new Vector3(
          (start[0] + end[0]) / 2,
          (start[1] + end[1]) / 2 + rise,
          (start[2] + end[2]) / 2,
        );
        return new CatmullRomCurve3([
          new Vector3(start[0], start[1], start[2]),
          mid,
          new Vector3(end[0], end[1], end[2]),
        ]);
      }),
    [points, rise],
  );

  useFrame((_, delta) => {
    const state = stateRef.current;
    if (flashRemainingRef.current > 0) {
      flashRemainingRef.current = Math.max(0, flashRemainingRef.current - delta);
    }
    const failing = flashRemainingRef.current > 0;
    const levels = conduitGlowLevels(state);
    // Issue #195: traveling energy pulse along the chain — a brightness
    // wave sweeps segment-to-segment on LIT conduits so the ORDER reads
    // kinetically, not just as static brightness. Failed runs stay dark.
    travelRef.current = (travelRef.current + delta * TRAVEL_TURNS_PER_S) % 1;
    for (let i = 0; i < levels.length; i += 1) {
      const material = materialsRef.current[i];
      if (!material) continue;
      let target: number;
      if (failing) {
        target = GLOW_DARK; // the run collapses dark over the flash window
      } else if (levels[i]) {
        // Segment phase from its index; the wave wraps across the chain.
        const phase = (travelRef.current * levels.length - i) % 1;
        const wave = Math.max(0, Math.sin(phase * Math.PI * 2));
        target = GLOW_LIT + TRAVEL_BOOST * wave;
      } else {
        target = GLOW_DARK;
      }
      material.emissiveIntensity += (target - material.emissiveIntensity) * Math.min(1, delta * 6);
    }
  });

  return (
    <group
      // Frequency element: keeps its emissive under the schematic swap
      // (SPEC 04 §3 — see the header note for the reveal-layer tradeoff).
      userData={{ excludeVision: true }}
    >
      {curves.map((curve, i) => (
        <mesh key={`conduit.${i}`}>
          <tubeGeometry args={[curve, 24, radius, 8, false]} />
          <meshStandardMaterial
            ref={(material) => {
              materialsRef.current[i] = material;
            }}
            color={WORLD_PALETTE.accentGold}
            emissive={WORLD_PALETTE.accentGold}
            emissiveIntensity={GLOW_DARK}
            roughness={0.4}
            metalness={0.2}
          />
        </mesh>
      ))}
    </group>
  );
}
