import { CanvasTexture, RepeatWrapping, type Texture } from 'three';
import { BAND_PATTERN_DESCRIPTORS, bandPattern, type Band } from '@/core/config';

/**
 * Canvas-rasterized colorblind band patterns (SPEC 04 §6, E04 phase 5).
 *
 * Technique: each band's pure pattern descriptor (`BAND_PATTERN_DESCRIPTORS`
 * in `core/config`) is rasterized ONCE into a small repeating tile — white
 * strokes on black — and consumed as a material `alphaMap`: the material
 * keeps the band's palette color (single chromatic source, `bandColor()`),
 * and the alpha map punches the distinguishing pattern (dashed / dotted /
 * double-line) into it. Cheaper and more robust than a custom shader for
 * small in-world indicators, and it composes with `emissive` unchanged.
 *
 * Textures are cached per band and shared by every band-colored indicator
 * (FrequencyNode disc/ring, sandbox receiver mechanisms, and any later
 * band-tinted material). Callers must enable `transparent` on the material
 * and bump `material.needsUpdate` when toggling the map on/off.
 */

/** Tile size in px. Patterns repeat via `RepeatWrapping`. */
const TILE_PX = 64;
/** Vertical spacing between pattern rows inside the tile. */
const ROW_PITCH_PX = 16;
/** Stroke thickness of dashed rows / dot rows. */
const STROKE_THICKNESS_PX = 3;

const cache = new Map<Band, Texture>();

function drawDashedRow(ctx: CanvasRenderingContext2D, y: number): void {
  const { strokePx, gapPx } = BAND_PATTERN_DESCRIPTORS.dashed;
  for (let x = 0; x < TILE_PX; x += strokePx + gapPx) {
    ctx.fillRect(x, y, strokePx, STROKE_THICKNESS_PX);
  }
}

function drawDottedRow(ctx: CanvasRenderingContext2D, y: number): void {
  const { gapPx, dotPxDiameter = 3 } = BAND_PATTERN_DESCRIPTORS.dotted;
  const radius = dotPxDiameter / 2;
  for (let x = gapPx; x < TILE_PX; x += dotPxDiameter + gapPx) {
    ctx.beginPath();
    ctx.arc(x + radius, y + radius, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDoubleRow(ctx: CanvasRenderingContext2D, y: number): void {
  const { strokePx, innerGapPx = 3 } = BAND_PATTERN_DESCRIPTORS.double;
  // One continuous double line per row (the distinguishing trait vs dashed).
  ctx.fillRect(0, y, TILE_PX, strokePx);
  ctx.fillRect(0, y + strokePx + innerGapPx, TILE_PX, strokePx);
}

function rasterize(pattern: 'dashed' | 'dotted' | 'double'): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_PX;
  canvas.height = TILE_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  // Black = alpha 0 (alphaMap reads the green channel): gaps are see-through.
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, TILE_PX, TILE_PX);
  ctx.fillStyle = '#fff';
  for (let y = 0; y + STROKE_THICKNESS_PX * 2 <= TILE_PX; y += ROW_PITCH_PX) {
    if (pattern === 'dashed') drawDashedRow(ctx, y);
    else if (pattern === 'dotted') drawDottedRow(ctx, y);
    else drawDoubleRow(ctx, y);
  }
  return canvas;
}

/**
 * Shared pattern texture for a band (cached). Pure descriptor in, texture
 * out; consumers only pick WHEN to apply it (colorblind mode flag).
 */
export function bandPatternTexture(band: Band): Texture {
  const cached = cache.get(band);
  if (cached) return cached;
  const texture = new CanvasTexture(rasterize(bandPattern(band)));
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(3, 3);
  cache.set(band, texture);
  return texture;
}
