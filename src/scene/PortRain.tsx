import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Matrix4, Vector3 } from 'three';
import type { InstancedMesh } from 'three';
import { getGameDelta } from '@/core/time';
import { playerRuntime } from '@/entities';
import { PORT_RAIN_CONFIG } from '@/core/config';

/**
 * Port rain (E11 part 10, SPEC 09 §N3 "lluvia fina" / issue #12): ONE
 * InstancedMesh of thin vertical streaks falling inside a box that follows
 * the player. CHEAP + CAPPED by design:
 * - a single instanced draw call (`instancedmesh`, RF-123 family), no
 *   per-drop objects, no particles library;
 * - drops recycle INSIDE the follower box (respawn at the top when they
 *   fall through the bottom) — the buffer never grows;
 * - the box re-centers on the player every frame (write-only matrix math,
 *   no allocations: one scratch Matrix4/Vector3, rule 1);
 * - the fall runs on the GAME delta (RF-137: rain freezes with the pause —
 *   cosmetic but coherent with every other scene motion).
 *
 * Count comes from `PORT_RAIN_CONFIG` (core/config, capped at 420 streaks —
 * one 420-instance draw of 2 tris each is well under budget; verified in the
 * DebugPanel draw-call counter).
 */

/** Rain budget + box constants (capped — see docstring). */
interface RainDrop {
  x: number;
  y: number;
  z: number;
  len: number;
}

/** Randomized phase table, built lazily on the FIRST FRAME (never during
    render — the lint purity rules and rule 1 agree here). */
function createDrops(count: number, hx: number, hy: number, hz: number): RainDrop[] {
  return Array.from({ length: count }, () => ({
    x: (Math.random() * 2 - 1) * hx,
    y: Math.random() * 2 * hy,
    z: (Math.random() * 2 - 1) * hz,
    len: 0.35 + Math.random() * 0.3,
  }));
}

const RAIN_COLOR = '#9fb4c8';

export function PortRain() {
  const meshRef = useRef<InstancedMesh>(null);
  const count = PORT_RAIN_CONFIG.count;
  const [hx, hy, hz] = PORT_RAIN_CONFIG.boxHalf;

  // Per-drop phase data (lazy, frame-side init — never during render).
  const dropsRef = useRef<RainDrop[] | null>(null);
  const _m = useRef(new Matrix4()).current;
  const _pos = useRef(new Vector3()).current;

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (!dropsRef.current) dropsRef.current = createDrops(count, hx, hy, hz);
    const drops = dropsRef.current;
    const delta = getGameDelta();
    const px = playerRuntime.position.x;
    const py = playerRuntime.position.y;
    const pz = playerRuntime.position.z;
    for (let i = 0; i < count; i++) {
      const drop = drops[i];
      drop.y -= PORT_RAIN_CONFIG.fallSpeedMps * delta;
      drop.x += PORT_RAIN_CONFIG.driftX * delta;
      if (drop.y < -hy) {
        drop.y = hy; // recycle at the box top (buffer never grows)
        drop.x = (Math.random() * 2 - 1) * hx;
        drop.z = (Math.random() * 2 - 1) * hz;
      }
      if (drop.x > hx) drop.x -= 2 * hx;
      _pos.set(px + drop.x, py + hy - drop.y, pz + drop.z);
      _m.makeScale(0.02, drop.len, 0.02);
      _m.setPosition(_pos);
      mesh.setMatrixAt(i, _m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color={RAIN_COLOR} transparent opacity={0.32} depthWrite={false} />
    </instancedMesh>
  );
}
