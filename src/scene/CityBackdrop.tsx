import { useLayoutEffect, useMemo, useRef } from 'react';
import type { InstancedMesh } from 'three';
import {
  BackSide,
  BoxGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import { BlenderAsset } from '@/assets-pipeline';
import type { ModelAssetId } from '@/assets-pipeline/registry';
import { t } from '@/core/i18n';
import type { BackdropConfig, BackdropMural, BackdropSky, BackdropWallRing } from '@/core/config';
import { buildSkylineRing, buildWallSegments, composeBoxMatrix, MURAL_WALL_OFFSET, projectMuralOnWall } from './backdropMath';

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
 * Frozen perimeter wall ring (interior enclosures): one InstancedMesh of
 * unit boxes laid tangentially around the ring by `buildWallSegments`
 * (mount-time matrices + per-instance colors, zero per-frame work).
 */
function WallRing({ walls }: { walls: BackdropWallRing }) {
  const ref = useRef<InstancedMesh>(null);

  const segments = useMemo(() => buildWallSegments(walls), [walls]);
  const geometry = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const material = useMemo(() => new MeshLambertMaterial(), []);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    segments.forEach((segment, index) => {
      _matrix.fromArray(
        composeBoxMatrix(segment.position, segment.yaw, segment.width, segment.height, segment.depth),
      );
      mesh.setMatrixAt(index, _matrix);
      _color.set(walls.palette[segment.colorIndex]);
      mesh.setColorAt(index, _color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [segments, walls]);

  if (segments.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[geometry, material, segments.length]} frustumCulled={false} />
  );
}

/**
 * Mural panel canvas: painted Metropolis-style graphic (plaster base, gold
 * frame band, catalog text via `t()` — player-facing Spanish lives in
 * core/i18n, AGENTS rule 4). Returns null outside a browser (node test
 * renders mount the fallback flat material instead).
 */
function createMuralTexture(text: string, inkColor: string, baseColor: string): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Frame band (Art Déco double rule).
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);
  // Text (wrapped, centered).
  ctx.fillStyle = inkColor;
  ctx.font = 'bold 44px "Georgia", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > canvas.width - 80 && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  const lineHeight = 56;
  const startY = canvas.height / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((l, index) => ctx.fillText(l, canvas.width / 2, startY + index * lineHeight));
  return new CanvasTexture(canvas);
}

/** One mural panel projected onto the wall ring, facing the play volume. */
function MuralPanel({
  walls,
  mural,
}: {
  walls: BackdropWallRing;
  mural: BackdropMural;
}) {
  const texture = useMemo(
    () => createMuralTexture(t(mural.textKey), mural.inkColor, mural.baseColor),
    [mural],
  );
  const geometry = useMemo(() => new PlaneGeometry(mural.width, mural.height), [mural]);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        map: texture ?? undefined,
        color: texture ? undefined : mural.baseColor,
        side: DoubleSide,
      }),
    [texture, mural],
  );
  // On the ring, pulled `MURAL_WALL_OFFSET` inward so it never z-fights.
  const { position, yaw } = useMemo(() => projectMuralOnWall(walls, mural), [walls, mural]);
  const inward = [Math.sin(yaw), Math.cos(yaw)] as const;
  return (
    <mesh
      geometry={geometry}
      material={material}
      position={[
        position[0] + inward[0] * MURAL_WALL_OFFSET,
        position[1],
        position[2] + inward[1] * MURAL_WALL_OFFSET,
      ]}
      rotation-y={yaw}
    />
  );
}

/** Config-driven hero landmark silhouette (registry id from the manifest). */
function LandmarkSilhouettes({ backdrop }: { backdrop: BackdropConfig }) {
  if (!backdrop.landmarks?.length) return null;
  return (
    <>
      {backdrop.landmarks.map((landmark, index) => (
        <BlenderAsset
          key={index}
          asset={landmark.asset as ModelAssetId}
          position={landmark.position}
          rotation-y={landmark.rotationY}
          scale={landmark.scale}
          castShadow={false}
          receiveShadow={false}
        />
      ))}
    </>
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
      {backdrop.walls && (
        <>
          <WallRing walls={backdrop.walls} />
          {backdrop.murals?.map((mural, index) => (
            <MuralPanel key={index} walls={backdrop.walls!} mural={mural} />
          ))}
        </>
      )}
      <LandmarkSilhouettes backdrop={backdrop} />
    </>
  );
}
