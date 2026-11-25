import { useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { BlenderAsset } from '@/assets-pipeline';
import type { ModelAssetId } from '@/assets-pipeline/registry';
import type { Vec3 } from '@/core/config';
import { BaseActor } from './BaseActor';

/**
 * BOSS MOLOCH (ENM-05, SPEC 08 §1) — E16 part 1 GRAYBOX composition.
 *
 * Composes the 5 registered assets into the armillary boss:
 * - the CORE (`boss.moloch.core`, Ø12 armillary sphere) suspended over the
 *   arena's central platform — VISUAL only, never walkable (its erratic
 *   rotation ramps land in Part 2; here it spins slowly as a placeholder);
 * - the 4 RING-WALKWAYS (`boss.moloch.ring-a..d`, concentric pasarelas),
 *   each wrapped in its own rotating group so they are INDIVIDUALLY
 *   addressable and spin independently at ≤ 0.12 rad/s (SPEC 08 §6 speed
 *   cap). Walkable angular-carry collision (KinematicCarrier per Part 3)
 *   lands later — the graybox rotates the visuals only.
 *
 * Frame rule (AGENTS.md #1): no React state — rotation mutates group refs
 * inside `useFrame`. The BaseActor mounts a fixed body (children provided,
 * so no placeholder visual / auto collider): the ring walkability colliders
 * are carrier machinery (Part 3) and the core floats above the arena.
 */

/** Per-ring spin config: mid radius (m) + signed speed ≤ 0.12 rad/s cap. */
const RINGS: ReadonlyArray<{ asset: ModelAssetId; speed: number; y: number }> = [
  // Alternating directions, slower outside (same edge-speed family):
  // a Ø18 @0.12 · b Ø32 @-0.08 · c Ø46 @0.06 · d Ø60 @-0.05 rad/s.
  { asset: 'boss.moloch.ring-a', speed: 0.12, y: 0 },
  { asset: 'boss.moloch.ring-b', speed: -0.08, y: 0 },
  { asset: 'boss.moloch.ring-c', speed: 0.06, y: 0 },
  { asset: 'boss.moloch.ring-d', speed: -0.05, y: 0 },
];

/** Core visual placeholder spin (rad/s) — erratic ramps are Part 2. */
const CORE_SPIN = 0.04;

export interface BossMolochProps {
  /** Arena center (ring plane origin; the core hangs above it). */
  position?: Vec3;
  /** Core suspension height above `position` (m, default 7 — center of the Ø12 sphere). */
  coreHeight?: number;
  /** false → rings hold still (F3 Armonía Cero alignment / tests). */
  spinning?: boolean;
  /** Extra dressing INSIDE the fixed body (none for the graybox). */
  children?: ReactNode;
}

export function BossMoloch({
  position = [0, 0, 0],
  coreHeight = 7,
  spinning = true,
  children,
}: BossMolochProps) {
  const coreRef = useRef<Group>(null);
  const ringRefs = useRef<Array<Group | null>>([]);

  useFrame((_, rawDelta) => {
    if (!spinning) return;
    const dt = Math.min(rawDelta, 0.1); // clamp tab-refocus spikes
    if (coreRef.current) coreRef.current.rotation.y += CORE_SPIN * dt;
    for (let i = 0; i < RINGS.length; i++) {
      const ring = ringRefs.current[i];
      if (ring) ring.rotation.y += RINGS[i].speed * dt;
    }
  });

  return (
    // Fixed body (RF-131): the boss visuals never collide — walkable ring
    // collision arrives with the KinematicCarrier work (Part 3).
    <BaseActor id="boss.moloch" kind="scenery" dynamic={false} position={position}>
      {/* Core — suspended armillary sphere (Ø12, local origin at center). */}
      <group position={[0, coreHeight, 0]}>
        <group ref={coreRef}>
          <BlenderAsset asset="boss.moloch.core" />
        </group>
      </group>
      {/* Ring walkways — concentric, each its own rotation node. */}
      {RINGS.map((ring, index) => (
        <group key={ring.asset} position={[0, ring.y, 0]}>
          <group
            ref={(node) => {
              ringRefs.current[index] = node;
            }}
            rotation-y={index * (Math.PI / 2)}
          >
            <BlenderAsset asset={ring.asset} />
          </group>
        </group>
      ))}
      {children}
    </BaseActor>
  );
}
