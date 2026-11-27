import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { InstancedMesh } from 'three';
import { getGameDelta } from '@/core/time';
import { playerRuntime } from '@/entities';
import { PORT_RAIN_CONFIG, VISION_CONFIG } from '@/core/config';
import { crossedStripSpec, rainTiltRad, rainWorldY } from './portRainMath';

/**
 * Port rain (E11 part 10, SPEC 09 §N3 "lluvia fina" / issue #12): ONE
 * InstancedMesh of thin streaks falling inside a box that follows the
 * player. CHEAP + CAPPED by design:
 * - a single instanced draw call (`instancedmesh`, RF-123 family), no
 *   per-drop objects, no particles library;
 * - drops recycle INSIDE the follower box (respawn at the top when they
 *   fall through the bottom) — the buffer never grows;
 * - the box re-centers on the player every frame (write-only matrix math,
 *   no allocations: one scratch Matrix4/Vector3, rule 1);
 * - the fall runs on the GAME delta (RF-137: rain freezes with the pause —
 *   cosmetic but coherent with every other scene motion).
 *
 * Issue #193 fixes:
 * - rain FALLS: `drop.y` spans [-hy, hy] above the player anchor and the
 *   world Y is `rainWorldY(py, drop.y)` (the old `py + hy - drop.y` on a
 *   decreasing `drop.y` moved the rain upward);
 * - each streak tilts around Z by `rainTiltRad(driftX, fallSpeedMps)` to
 *   align with the wind velocity;
 * - the per-drop geometry is a 2-quad crossed strip (4 tris vs the old
 *   12-tri box: 5,040 → 1,680 tris at 420 streaks, still one draw);
 * - the mesh carries the Schematic Vision exclusion tag (`particles`), so
 *   rain no longer swaps to opaque bone-white Lambert bars.
 *
 * Count comes from `PORT_RAIN_CONFIG` (core/config, capped at 420 streaks).
 */

/** Rain budget + box constants (capped — see docstring). */
interface RainDrop {
  x: number;
  y: number;
  z: number;
  len: number;
}

/** Randomized phase table, built lazily on the FIRST FRAME (never during
    render — the lint purity rules and rule 1 agree here). `y` starts
    uniformly inside [-hy, hy] (box-relative, falls downward). */
function createDrops(count: number, hx: number, hy: number, hz: number): RainDrop[] {
  return Array.from({ length: count }, () => ({
    x: (Math.random() * 2 - 1) * hx,
    y: (Math.random() * 2 - 1) * hy,
    z: (Math.random() * 2 - 1) * hz,
    len: 0.35 + Math.random() * 0.3,
  }));
}

const RAIN_COLOR = '#9fb4c8';

/** Crossed-strip streak geometry (see `portRainMath.crossedStripSpec`). */
function createRainStreakGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  const { positions, indices } = crossedStripSpec();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  return geometry;
}

const RAIN_TILT = new Euler();

export function PortRain() {
  const meshRef = useRef<InstancedMesh>(null);
  const count = PORT_RAIN_CONFIG.count;
  const [hx, hy, hz] = PORT_RAIN_CONFIG.boxHalf;
  // Issue #193: constant streak tilt from the wind velocity (drift is
  // constant, so the angle never changes per frame).
  const tiltZ = rainTiltRad(PORT_RAIN_CONFIG.driftX, PORT_RAIN_CONFIG.fallSpeedMps);
  const geometry = useMemo(() => createRainStreakGeometry(), []);

  // Per-drop phase data (lazy, frame-side init — never during render).
  const dropsRef = useRef<RainDrop[] | null>(null);
  const _m = useRef(new Matrix4()).current;
  const _pos = useRef(new Vector3()).current;
  const _scale = useRef(new Vector3()).current;
  const _quat = useRef(new Quaternion()).current;

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (!dropsRef.current) dropsRef.current = createDrops(count, hx, hy, hz);
    const drops = dropsRef.current;
    const delta = getGameDelta();
    const px = playerRuntime.position.x;
    const py = playerRuntime.position.y;
    const pz = playerRuntime.position.z;
    RAIN_TILT.set(0, 0, tiltZ);
    _quat.setFromEuler(RAIN_TILT);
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
      _pos.set(px + drop.x, rainWorldY(py, drop.y), pz + drop.z);
      _scale.set(0.02, drop.len, 0.02);
      _m.compose(_pos, _quat, _scale);
      mesh.setMatrixAt(i, _m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, undefined, count]}
      frustumCulled={false}
      // Issue #193: exclude the rain from Schematic Vision category swaps —
      // it rendered as opaque bone-white bars inside the vision overlay.
      userData={{ [VISION_CONFIG.excludeCategoryTag]: 'particles' }}
    >
      <meshBasicMaterial color={RAIN_COLOR} transparent opacity={0.32} depthWrite={false} />
    </instancedMesh>
  );
}
