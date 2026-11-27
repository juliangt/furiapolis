import type { BackdropSky } from '@/core/config';
import type { SkylineInstance } from './backdropMath';

/**
 * City backdrop upgrade math (issue #198). PURE and deterministic helpers
 * backing the visual rewrite of `CityBackdrop.tsx`:
 *
 * - 4-stop sky gradient stops (zenith / upper sky / horizon haze / horizon),
 *   derived from the config colors when the optional mid/haze stops are not
 *   set (AGENTS rule 5: testable math extracted, component stays thin).
 * - Stepped Art Déco tower tiers (3 setbacks + optional spire) expanded from
 *   one `SkylineInstance`, so the skyline ring stays ONE instanced draw call.
 * - Procedural window-grid and Art Déco sunburst/chevron framing parameters
 *   for the canvas textures.
 * - Safe GPU resource disposal (textures/geometries/materials) used by the
 *   component's cleanup `useEffect`s — fixes the issue #198 leak.
 */

// ---------------------------------------------------------------------------
// Sky gradient
// ---------------------------------------------------------------------------

/** One normalized gradient stop: offset 0 (horizon) → 1 (zenith) + hex color. */
export interface SkyGradientStop {
  /** Offset along the dome gradient (0 = bottom/horizon, 1 = top/zenith). */
  offset: number;
  color: string;
}

/** Parse `#rrggbb` (or `#rgb`) into linear RGB channels 0..1. */
export function parseHexColor(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const n = Number.parseInt(h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Format RGB channels (0..1) back to a `#rrggbb` string (rounded). */
export function formatHexColor(rgb: [number, number, number]): string {
  const to255 = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  const [r, g, b] = rgb.map(to255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** Linear interpolation between two hex colors (`t` clamped to 0..1). */
export function mixHexColors(a: string, b: string, t: number): string {
  const clamped = Math.min(1, Math.max(0, t));
  const ca = parseHexColor(a);
  const cb = parseHexColor(b);
  return formatHexColor([
    ca[0] + (cb[0] - ca[0]) * clamped,
    ca[1] + (cb[1] - ca[1]) * clamped,
    ca[2] + (cb[2] - ca[2]) * clamped,
  ]);
}

/**
 * The 4-stop sky gradient (issue #198): horizon → haze band → mid sky →
 * zenith. `midColor`/`hazeColor` come from config when present; otherwise
 * they are derived by mixing `horizonColor` toward `topColor`, so existing
 * 2-stop configs keep a sensible sky with no data migration.
 */
export function buildSkyGradientStops(sky: BackdropSky): SkyGradientStop[] {
  const mid = sky.midColor ?? mixHexColors(sky.horizonColor, sky.topColor, 0.55);
  const haze = sky.hazeColor ?? mixHexColors(sky.horizonColor, sky.topColor, 0.22);
  return [
    { offset: 0, color: sky.horizonColor },
    { offset: 0.18, color: haze },
    { offset: 0.55, color: mid },
    { offset: 1, color: sky.topColor },
  ];
}

/** Celeste storm-cloud band descriptor (drawn as horizontal haze bands). */
export interface StormCloudBand {
  /** Vertical center of the band, in gradient offset space (0..1). */
  offset: number;
  /** Band half-height in gradient offset space. */
  halfHeight: number;
  /** Fill opacity (0..1). */
  opacity: number;
  /** Band color. */
  color: string;
}

/**
 * Deterministic storm cloud bands for Celeste strata skies (issue #198:
 * "subtle storm cloud bands", Metropolis stormy horizon). Bands cluster in
 * the lower half of the dome (around the haze band) — pure trig of the band
 * index, no RNG.
 */
export function buildStormCloudBands(count: number, color: string): StormCloudBand[] {
  const bands: StormCloudBand[] = [];
  for (let i = 0; i < count; i++) {
    const j = Math.sin(i * 12.9898 + 4.1) * 0.5 + 0.5; // deterministic 0..1
    const j2 = Math.sin(i * 78.233 + 1.7) * 0.5 + 0.5;
    bands.push({
      // Cluster between offset 0.08 (just above horizon) and 0.42.
      offset: 0.08 + j * 0.34,
      halfHeight: 0.015 + j2 * 0.03,
      opacity: 0.12 + j * 0.14,
      color,
    });
  }
  return bands;
}

// ---------------------------------------------------------------------------
// Stepped Art Déco towers
// ---------------------------------------------------------------------------

/** One stepped setback tier of an Art Déco tower. */
export interface TowerTier {
  /** Tier footprint scale relative to the tower base footprint (0..1]. */
  footprintScale: number;
  /** Tier height (world m). */
  height: number;
  /** Tier base Y offset above the tower base (world m). */
  baseY: number;
}

/**
 * Expand one skyline instance into its 3 Art Déco setback tiers (issue #198:
 * Metropolis stepped skyscrapers). Tier heights are fixed fractions of the
 * instance height and sum EXACTLY to it, so the skyline silhouette band from
 * `buildSkylineRing` is preserved. Very tall towers (>= `spireMinHeight`)
 * trade their top tier for a needle spire crown — the classic Déco crown.
 */
export function buildTowerTiers(
  instance: Pick<SkylineInstance, 'height'>,
  options?: { spireMinHeight?: number },
): TowerTier[] {
  const spireMinHeight = options?.spireMinHeight ?? 55;
  const h = instance.height;
  const base = [
    { footprintScale: 1, height: h * 0.55 },
    { footprintScale: 0.72, height: h * 0.3 },
    { footprintScale: 0.48, height: h * 0.15 },
  ];
  if (h < spireMinHeight) {
    let baseY = 0;
    return base.map((tier) => {
      const out = { ...tier, baseY };
      baseY += tier.height;
      return out;
    });
  }
  // Tall towers: shrink the two upper setbacks and crown with a needle.
  const spireHeight = h * 0.14;
  const upper = h - base[0].height - spireHeight;
  return [
    { footprintScale: 1, height: base[0].height, baseY: 0 },
    { footprintScale: 0.72, height: upper * 0.65, baseY: base[0].height },
    {
      footprintScale: 0.48,
      height: upper * 0.35,
      baseY: base[0].height + upper * 0.65,
    },
    {
      footprintScale: 0.1,
      height: spireHeight,
      baseY: h - spireHeight,
    },
  ];
}

// ---------------------------------------------------------------------------
// Procedural texture parameters
// ---------------------------------------------------------------------------

/** Emissive window grid dimensions for a canvas texture. */
export interface WindowGrid {
  /** Window columns across the canvas width. */
  cols: number;
  /** Window rows down the canvas height. */
  rows: number;
  /** Horizontal pixel pitch between window left edges. */
  pitchX: number;
  /** Vertical pixel pitch between window top edges. */
  pitchY: number;
  /** Window pixel size. */
  windowWidth: number;
  windowHeight: number;
}

/**
 * Compute the emissive window grid for a facade texture: windows fill
 * `windowFill` of each cell pitch; at least 1 column/row is always produced.
 */
export function computeWindowGrid(
  canvasWidth: number,
  canvasHeight: number,
  cellWidth: number,
  cellHeight: number,
  windowFill = 0.5,
): WindowGrid {
  const cols = Math.max(1, Math.floor(canvasWidth / cellWidth));
  const rows = Math.max(1, Math.floor(canvasHeight / cellHeight));
  return {
    cols,
    rows,
    pitchX: canvasWidth / cols,
    pitchY: canvasHeight / rows,
    windowWidth: (canvasWidth / cols) * windowFill,
    windowHeight: (canvasHeight / rows) * windowFill,
  };
}

/**
 * Which windows of the grid are lit: deterministic per (col,row) trig hash —
 * a stable pseudo-random pattern (~55% lit) with no RNG.
 */
export function isWindowLit(col: number, row: number): boolean {
  const j = Math.sin(col * 12.9898 + row * 78.233) * 0.5 + 0.5;
  return j > 0.45;
}

/** Art Déco sunburst ray descriptor (for the mural framing canvas). */
export interface SunburstRay {
  /** Ray angle (rad, 0 = up, clockwise). */
  angle: number;
  /** Ray inner radius (px). */
  innerRadius: number;
  /** Ray outer radius (px). */
  outerRadius: number;
}

/**
 * Build a centered half-sunburst of `count` rays spanning
 * `[-span/2, span/2]` around straight up — the classic Déco door/panel
 * crown. Deterministic; angles evenly spaced.
 */
export function buildSunburstRays(count: number, innerRadius: number, outerRadius: number, span = Math.PI): SunburstRay[] {
  const rays: SunburstRay[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    rays.push({
      angle: -span / 2 + t * span,
      innerRadius,
      outerRadius,
    });
  }
  return rays;
}

/** Chevron band row descriptor for the mural frame. */
export interface ChevronRow {
  /** Row center Y (px). */
  y: number;
  /** Chevron zig-zag half amplitude (px). */
  amplitude: number;
  /** Horizontal zig-zag period (px). */
  period: number;
}

/**
 * Stack `count` chevron rows between `topY` and `bottomY` (band framing the
 * mural). Rows are evenly spaced with a Déco-scaled amplitude/period.
 */
export function buildChevronRows(count: number, topY: number, bottomY: number): ChevronRow[] {
  if (count <= 0) return [];
  const rows: ChevronRow[] = [];
  const step = count === 1 ? 0 : (bottomY - topY) / (count - 1);
  for (let i = 0; i < count; i++) {
    rows.push({
      y: topY + i * step,
      amplitude: 10,
      period: 32,
    });
  }
  return rows;
}

/** Chevron polyline X points across `width` for one row (zig-zag pattern). */
export function chevronXPoints(width: number, period: number): number[] {
  const points: number[] = [];
  for (let x = 0; x <= width; x += period / 2) points.push(x);
  if (points[points.length - 1] !== width) points.push(width);
  return points;
}

// ---------------------------------------------------------------------------
// GPU resource disposal
// ---------------------------------------------------------------------------

/** Anything three.js-like with a `dispose()` (Texture, BufferGeometry, Material). */
export interface Disposable {
  dispose: () => void;
}

/**
 * Dispose a list of possibly-null GPU resources exactly once each. Calling
 * `dispose()` twice on three.js resources is harmless, but tracking keeps
 * the cleanup effect idempotent if React StrictMode double-invokes effects.
 * Returns how many resources were actually disposed (test seam).
 */
export function disposeAll(resources: ReadonlyArray<Disposable | null | undefined>): number {
  let disposed = 0;
  for (const resource of resources) {
    if (resource && !isDisposed(resource)) {
      resource.dispose();
      markDisposed(resource);
      disposed++;
    }
  }
  return disposed;
}

/** WeakSet tracking already-disposed resources (StrictMode-safe). */
const disposedResources = new WeakSet<Disposable>();

function isDisposed(resource: Disposable): boolean {
  return disposedResources.has(resource);
}

function markDisposed(resource: Disposable): void {
  disposedResources.add(resource);
}
