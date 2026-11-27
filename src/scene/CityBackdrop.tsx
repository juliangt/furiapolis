import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { InstancedMesh } from 'three';
import {
  BackSide,
  BoxGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Matrix4,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import { BlenderAsset } from '@/assets-pipeline';
import type { ModelAssetId } from '@/assets-pipeline/registry';
import { t } from '@/core/i18n';
import type { BackdropConfig, BackdropMural, BackdropSky, BackdropWallRing } from '@/core/config';
import { buildSkylineRing, buildWallSegments, composeBoxMatrix, MURAL_WALL_OFFSET, projectMuralOnWall } from './backdropMath';
import {
  buildChevronRows,
  buildSkyGradientStops,
  buildStormCloudBands,
  buildSunburstRays,
  buildTowerTiers,
  chevronXPoints,
  computeWindowGrid,
  disposeAll,
  isWindowLit,
} from './cityBackdropMath';
import type { SkylineInstance } from './backdropMath';

/**
 * CityBackdrop (issues #170 and #198): the per-level enclosure layer so no
 * play space reads as floating in the void. Composes ONLY from a
 * `BackdropConfig` (core/config/backdrops.config.ts) — placement rules live
 * in `backdropMath.ts` and `cityBackdropMath.ts` (unit-tested); this file is
 * thin visual wiring (AGENTS rule 5 exemption: instanced meshes, canvas
 * painting and a suspended GLTF mount; the testable math is extracted and
 * covered).
 *
 * Perf contract: frozen InstancedMeshes (matrices written once at mount),
 * cheap Lambert/Standard materials, NO shadows, NO colliders (outside the
 * physics world), fog applies so silhouettes read hazy through FogExp2.
 *
 * Issue #198 upgrades over #170:
 * - Skyline towers expand into 3-tier Art Déco stepped setbacks (plus a
 *   needle spire crown on tall towers) with a procedural emissive window
 *   grid — still ONE instanced draw call per ring.
 * - Murals render with `MeshStandardMaterial` (lighting/fog aware) framed by
 *   painted Art Déco sunburst + chevron bands.
 * - The sky dome paints a 4-stop gradient (horizon haze band + mid sky) and
 *   optional Celeste storm cloud bands.
 * - Every `useMemo`-created texture/geometry/material is disposed on unmount
 *   (GPU leak fix), via the `disposeAll` helper.
 */

/** Dome radius — must clear the farthest skyline ring. */
const SKY_DOME_RADIUS = 1200;

/** Canvas resolution of the sky gradient (2 px wide: pure vertical ramp). */
const SKY_CANVAS_WIDTH = 2;
const SKY_CANVAS_HEIGHT = 256;

/** Storm cloud band count for Celeste skies (`sky.stormClouds`). */
const STORM_BAND_COUNT = 5;
/** Storm band tint (desaturated slate, drawn over the gradient). */
const STORM_BAND_COLOR = '#1e2430';

/** Facade window-grid texture resolution (one texture shared by the ring). */
const FACADE_CANVAS_SIZE = 256;
/** Facade window cell size in px (windows ≈ half cell). */
const FACADE_CELL = 32;
/** Emissive warm tint multiplied into lit windows. */
const WINDOW_EMISSIVE_COLOR = '#ffd9a0';

/** Mural canvas resolution. */
const MURAL_CANVAS_WIDTH = 512;
const MURAL_CANVAS_HEIGHT = 256;
/** Art Déco mural framing parameters. */
const MURAL_SUNBURST_RAYS = 11;
const MURAL_SUNBURST_INNER = 26;
const MURAL_SUNBURST_OUTER = 96;
const MURAL_CHEVRON_ROWS = 3;
const MURAL_CHEVRON_TOP = 24;
const MURAL_CHEVRON_BOTTOM = 52;

/** Mount-time scratch matrix (static writes only — zero per-frame work). */
const _matrix = new Matrix4();
const _color = new Color();

/**
 * 4-stop gradient canvas for the sky dome (issue #198): horizon → haze band
 * → mid sky → zenith, plus optional Celeste storm cloud bands. Created once
 * per config; `fog: false` keeps the dome itself from being fogged flat.
 * Returns null outside a browser (SSR/node test renders) — the dome then
 * falls back to a flat horizon-colored Basic material.
 */
function createSkyTexture(sky: BackdropSky): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = SKY_CANVAS_WIDTH;
  canvas.height = SKY_CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  // Vertical gradient, bottom (horizon) → top (zenith).
  const gradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
  for (const stop of buildSkyGradientStops(sky)) {
    gradient.addColorStop(stop.offset, stop.color);
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Subtle storm cloud bands (Celeste strata): horizontal darker smears
  // clustered around the haze band, drawn over the gradient.
  if (sky.stormClouds) {
    for (const band of buildStormCloudBands(STORM_BAND_COUNT, STORM_BAND_COLOR)) {
      const center = canvas.height * (1 - band.offset); // offset 0 = bottom
      const half = canvas.height * band.halfHeight;
      ctx.globalAlpha = band.opacity;
      ctx.fillStyle = band.color;
      ctx.fillRect(0, center - half, canvas.width, half * 2);
    }
    ctx.globalAlpha = 1;
  }
  return new CanvasTexture(canvas);
}

/** Gradient sky dome (inverted sphere, unlit, unfogged, behind everything). */
function SkyDome({ sky }: { sky: BackdropSky }) {
  const texture = useMemo(() => createSkyTexture(sky), [sky]);
  const geometry = useMemo(() => new SphereGeometry(SKY_DOME_RADIUS, 24, 12), []);
  const material = useMemo(
    () =>
      new MeshLambertMaterial({
        map: texture ?? undefined,
        color: texture ? undefined : sky.horizonColor,
        side: BackSide,
        fog: false,
        depthWrite: false,
        emissive: texture ? '#ffffff' : undefined,
        emissiveMap: texture ?? undefined,
      }),
    [texture, sky],
  );

  // Issue #198 GPU leak fix: dispose the memoized resources on unmount.
  useEffect(() => () => void disposeAll([texture, geometry, material]), [texture, geometry, material]);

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
  useEffect(() => () => void disposeAll([geometry, material]), [geometry, material]);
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
 * Procedural emissive window-grid facade texture (issue #198). Lit windows
 * are bright on a dark facade; used as both `map` (multiplied by per-instance
 * colors) and `emissiveMap` so the grid reads at night through the fog.
 * Returns null outside a browser (node tests fall back to the flat material).
 */
function createFacadeTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = FACADE_CANVAS_SIZE;
  canvas.height = FACADE_CANVAS_SIZE;
  const ctx = canvas.getContext('2d')!;
  // Dark facade base.
  ctx.fillStyle = '#ffffff'; // tinted per instance by instanceColor
  ctx.globalAlpha = 0.18;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 1;
  const grid = computeWindowGrid(canvas.width, canvas.height, FACADE_CELL, FACADE_CELL, 0.5);
  for (let col = 0; col < grid.cols; col++) {
    for (let row = 0; row < grid.rows; row++) {
      if (!isWindowLit(col, row)) continue;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(
        col * grid.pitchX + (grid.pitchX - grid.windowWidth) / 2,
        row * grid.pitchY + (grid.pitchY - grid.windowHeight) / 2,
        grid.windowWidth,
        grid.windowHeight,
      );
    }
  }
  return new CanvasTexture(canvas);
}

/**
 * Frozen Art Déco skyline ring (issue #198): one InstancedMesh of unit
 * boxes, where each ring tower expands into its 3 stepped setback tiers
 * (plus a needle spire for tall towers) via `buildTowerTiers` — still ONE
 * draw call. Matrices + colors written ONCE at mount (zero per-frame work).
 * `frustumCulled={false}` — the ring always surrounds the camera, so
 * per-instance culling saves nothing at this instance count.
 */
function SkylineRing({ backdrop }: { backdrop: BackdropConfig }) {
  const skyline = backdrop.skyline;
  const ref = useRef<InstancedMesh>(null);

  const towers = useMemo(() => (skyline ? buildSkylineRing(skyline) : []), [skyline]);
  const { boxes, palette } = useMemo(() => {
    const expanded: Array<{
      instance: SkylineInstance;
      tier: ReturnType<typeof buildTowerTiers>[number];
    }> = [];
    for (const instance of towers) {
      for (const tier of buildTowerTiers(instance)) expanded.push({ instance, tier });
    }
    return { boxes: expanded, palette: skyline?.palette ?? [] };
  }, [towers, skyline]);

  const geometry = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const facade = useMemo(() => createFacadeTexture(), []);
  const material = useMemo(
    () =>
      new MeshLambertMaterial({
        map: facade ?? undefined,
        // Emissive windows: the facade texture doubles as the emissive map so
        // lit windows glow warm through the fog (issue #198 "lit window grids").
        emissive: facade ? new Color(WINDOW_EMISSIVE_COLOR) : undefined,
        emissiveMap: facade ?? undefined,
        emissiveIntensity: 0.55,
      }),
    [facade],
  );

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh || !skyline) return;
    boxes.forEach((box, index) => {
      const { instance, tier } = box;
      _matrix.fromArray(
        composeBoxMatrix(
          instance.position,
          instance.yaw,
          instance.width * tier.footprintScale,
          tier.height,
          instance.depth * tier.footprintScale,
        ),
      );
      // composeBoxMatrix is base-anchored (base + height/2) relative to the
      // instance base: raise it by the tier's stacked base offset.
      _matrix.elements[13] = instance.position[1] + tier.baseY + tier.height / 2;
      mesh.setMatrixAt(index, _matrix);
      _color.set(palette[instance.colorIndex]);
      mesh.setColorAt(index, _color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [boxes, palette, skyline]);

  useEffect(() => () => void disposeAll([facade, geometry, material]), [facade, geometry, material]);

  if (!skyline || boxes.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[geometry, material, boxes.length]} frustumCulled={false} />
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

  useEffect(() => () => void disposeAll([geometry, material]), [geometry, material]);

  if (segments.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[geometry, material, segments.length]} frustumCulled={false} />
  );
}

/**
 * Paint the Art Déco mural framing (issue #198): sunburst crown over the
 * text block plus chevron rule bands, on top of the existing double-rule
 * frame. Canvas work only — parameters come from the pure helpers in
 * `cityBackdropMath.ts`.
 */
function paintMuralFraming(
  ctx: CanvasRenderingContext2D,
  width: number,
  inkColor: string,
): void {
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 2;
  // Sunburst crown (centered half-fan above the text block).
  ctx.save();
  ctx.beginPath();
  const cx = width / 2;
  const cy = MURAL_SUNBURST_OUTER + MURAL_CHEVRON_BOTTOM;
  for (const ray of buildSunburstRays(MURAL_SUNBURST_RAYS, MURAL_SUNBURST_INNER, MURAL_SUNBURST_OUTER)) {
    // Ray 0 points straight up (−Y on canvas); angles spread symmetrically.
    const cos = Math.cos(ray.angle - Math.PI / 2);
    const sin = Math.sin(ray.angle - Math.PI / 2);
    ctx.moveTo(cx + cos * ray.innerRadius, cy + sin * ray.innerRadius);
    ctx.lineTo(cx + cos * ray.outerRadius, cy + sin * ray.outerRadius);
  }
  ctx.stroke();
  ctx.restore();
  // Chevron bands (double zig-zag rules below the sunburst).
  ctx.lineWidth = 3;
  for (const row of buildChevronRows(MURAL_CHEVRON_ROWS, MURAL_CHEVRON_TOP, MURAL_CHEVRON_BOTTOM)) {
    const points = chevronXPoints(width, row.period);
    ctx.beginPath();
    points.forEach((x, i) => {
      // Alternate up/down each half-period for the zig-zag.
      const y = row.y + (i % 2 === 0 ? -row.amplitude : row.amplitude);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
}

/**
 * Mural panel canvas (issue #198): painted Metropolis-style graphic with
 * Art Déco sunburst + chevron framing and catalog text via `t()` —
 * player-facing Spanish lives in core/i18n, AGENTS rule 4. Returns null
 * outside a browser (node test renders mount the fallback flat material).
 */
function createMuralTexture(text: string, inkColor: string, baseColor: string): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = MURAL_CANVAS_WIDTH;
  canvas.height = MURAL_CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Frame band (Art Déco double rule).
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);
  // Déco framing: sunburst crown + chevron rules.
  paintMuralFraming(ctx, canvas.width, inkColor);
  // Text (wrapped, centered under the framing).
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
  const startY = canvas.height / 2 - ((lines.length - 1) * lineHeight) / 2 + 24;
  lines.forEach((l, index) => ctx.fillText(l, canvas.width / 2, startY + index * lineHeight));
  return new CanvasTexture(canvas);
}

/**
 * One mural panel projected onto the wall ring, facing the play volume.
 * Issue #198: `MeshStandardMaterial` (lighting/fog aware instead of the old
 * unlit Basic) with the painted texture doubled as emissive map, so murals
 * read as monumental lit façades.
 */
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
      new MeshStandardMaterial({
        map: texture ?? undefined,
        color: texture ? '#ffffff' : mural.baseColor,
        side: DoubleSide,
        roughness: 0.85,
        metalness: 0,
        // Lit mural: emissive doubles the painted ink so the panel glows.
        emissive: texture ? new Color(mural.inkColor) : undefined,
        emissiveMap: texture ?? undefined,
        emissiveIntensity: 0.35,
      }),
    [texture, mural],
  );
  useEffect(() => () => void disposeAll([texture, geometry, material]), [texture, geometry, material]);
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
