import { useLayoutEffect, useMemo, useRef } from 'react';
import type { InstancedMesh } from 'three';
import {
  BackSide,
  BoxGeometry,
  CanvasTexture,
  Color,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import type { BackdropConfig, BackdropSky } from '@/core/config';
import { buildSkylineRing, composeBoxMatrix } from './backdropMath';

/**
 * CityBackdrop (issue #170): the per-level enclosure layer so no play space
 * reads as floating in the void. Composes ONLY from a `BackdropConfig`
 * (core/config/backdrops.config.ts) — placement rules live in
 * `backdropMath.ts` (unit-tested); this file is thin visual wiring (AGENTS
 * rule 5 exemption: instanced meshes, canvas gradient and a suspended GLTF
 * mount; the testable math is extracted and covered).
 *
 * Perf contract: frozen InstancedMeshes (matrices written once at mount),
 * cheap Lambert/Basic materials, NO shadows, NO colliders (outside the
 * physics world), fog applies so silhouettes read hazy through FogExp2.
 */

/** Dome radius — must clear the farthest skyline ring. */
const SKY_DOME_RADIUS = 1200;

/** Mount-time scratch matrix (static writes only — zero per-frame work). */
const _matrix = new Matrix4();
const _color = new Color();

/**
 * Vertical gradient canvas for the sky dome (horizon → zenith). Created once
 * per config; `fog: false` keeps the dome itself from being fogged flat.
 * Returns null outside a browser (SSR/node test renders) — the dome then
 * falls back to a flat horizon-colored Basic material.
 */
function createSkyTexture(sky: BackdropSky): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
  gradient.addColorStop(0, sky.horizonColor);
  gradient.addColorStop(1, sky.topColor);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return new CanvasTexture(canvas);
}

/** Gradient sky dome (inverted sphere, unlit, unfogged, behind everything). */
function SkyDome({ sky }: { sky: BackdropSky }) {
  const texture = useMemo(() => createSkyTexture(sky), [sky]);
  const geometry = useMemo(() => new SphereGeometry(SKY_DOME_RADIUS, 24, 12), []);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        map: texture ?? undefined,
        color: texture ? undefined : sky.horizonColor,
        side: BackSide,
        fog: false,
        depthWrite: false,
      }),
    [texture, sky],
  );
  return <mesh geometry={geometry} material={material} renderOrder={-10} />;
}

/** Distant ground plane or cloud/abyss dressing under the play volume. */
function GroundDressing({ backdrop }: { backdrop: BackdropConfig }) {
  const { ground } = backdrop;
  const geometry = useMemo(() => new PlaneGeometry(ground.extent * 2, ground.extent * 2), [ground]);
  const material = useMemo(
    () => new MeshLambertMaterial({ color: new Color(ground.color) }),
    [ground],
  );
  if (ground.kind === 'none') return null;
  return (
    <mesh
      geometry={geometry}
      material={material}
      position={[0, ground.y, 0]}
      rotation-x={-Math.PI / 2}
    />
  );
}

/**
 * Frozen skyline ring: one InstancedMesh of unit boxes, matrices + colors
 * written ONCE at mount (zero per-frame work). `frustumCulled={false}` —
 * the ring always surrounds the camera, so per-instance culling saves
 * nothing at this instance count and the whole ring is one draw call.
 */
function SkylineRing({ backdrop }: { backdrop: BackdropConfig }) {
  const skyline = backdrop.skyline;
  const ref = useRef<InstancedMesh>(null);

  const instances = useMemo(() => (skyline ? buildSkylineRing(skyline) : []), [skyline]);
  const geometry = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const material = useMemo(() => new MeshLambertMaterial(), []);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh || !skyline) return;
    instances.forEach((instance, index) => {
      _matrix.fromArray(
        composeBoxMatrix(
          instance.position,
          instance.yaw,
          instance.width,
          instance.height,
          instance.depth,
        ),
      );
      mesh.setMatrixAt(index, _matrix);
      _color.set(skyline.palette[instance.colorIndex]);
      mesh.setColorAt(index, _color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [instances, skyline]);

  if (!skyline || instances.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[geometry, material, instances.length]} frustumCulled={false} />
  );
}

/**
 * Backdrop root: mount inside each level (thin composition — one line next
 * to `<LevelAmbience>`). Sub-parts no-op when their config block is absent.
 */
export function CityBackdrop({ backdrop }: { backdrop: BackdropConfig }) {
  return (
    <>
      <SkyDome sky={backdrop.sky} />
      <GroundDressing backdrop={backdrop} />
      <SkylineRing backdrop={backdrop} />
    </>
  );
}
