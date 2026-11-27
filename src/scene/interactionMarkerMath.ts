// ---------------------------------------------------------------------------
// Screen-space projection + edge clamping for interaction markers (issue #91
// phase 1, AC1). Pure math, split out of `scene/InteractionMarkers` so it is
// unit-testable without pulling in three.js / R3F — same precedent as
// `diapasonIndicatorMath`.
//
// The scene writer feeds each interactable's world position plus the camera
// view-projection matrix (three's `Matrix4.elements`, column-major) and the
// viewport size; this module returns pixel coordinates, an on-screen flag and
// an outward rotation for off-screen edge indicators. Distance and "nearest
// N" selection also live here so the writer stays a thin adapter.
// ---------------------------------------------------------------------------

/** Minimal source the selection helper needs (keeps this module leaf-level). */
export interface MarkerSource {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Projection result in CSS pixel coordinates (top-left viewport origin). */
export interface MarkerProjection {
  /** Screen-space position, already clamped to the edge margin when off-screen. */
  readonly screenX: number;
  readonly screenY: number;
  /** Inside the viewport (and in front of the camera). */
  readonly onScreen: boolean;
  /**
   * Outward pointing angle in degrees for the edge diamond (0 = up, positive
   * clockwise, CSS `rotate()` convention). 0 for on-screen markers.
   */
  readonly rotationDeg: number;
  /**
   * Which side of the diamond the text label renders on (issue #190):
   * 'right' by default, 'left' when the label would clip past the right
   * viewport edge or overlap the top-left HUD strip.
   */
  readonly labelSide: 'right' | 'left';
}

/**
 * Optional viewport safe-areas for marker clamping (issue #190). All values
 * default to 0 (pure border-margin behavior); the scene writer passes the
 * `MARKER_CONFIG` values.
 */
export interface MarkerSafeAreas {
  /** Approximate rendered label width in px (name + distance readout). */
  labelWidthPx?: number;
  /** Width of the top-left HUD strip (PAUSA / CONTROLES buttons) in px. */
  topLeftSafeWidthPx?: number;
  /** Height of the top-left HUD strip in px. */
  topLeftSafeHeightPx?: number;
  /** Height of the bottom HUD bar (Diapasón slot bar) in px. */
  bottomSafePx?: number;
}

/** XZ distance in meters between two world points (matches radius semantics). */
export function distanceXZM(
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  return Math.hypot(ax - bx, az - bz);
}

/**
 * Project a world point to pixel coordinates via a view-projection matrix
 * (16 elements, column-major — three's `Matrix4.elements` layout). Points
 * behind the camera are mirrored through the viewport center (standard NDC
 * sign flip) so the edge clamp still points the right way; they always come
 * back `onScreen: false`.
 */
export function projectToScreen(
  worldX: number,
  worldY: number,
  worldZ: number,
  viewProjection: readonly number[],
  viewportW: number,
  viewportH: number,
): { screenX: number; screenY: number; onScreen: boolean } {
  const m = viewProjection;
  const clipW = m[3] * worldX + m[7] * worldY + m[11] * worldZ + m[15];
  const behind = clipW <= 0;
  const sign = behind ? -1 : 1;
  const invW = 1 / Math.max(Math.abs(clipW), Number.EPSILON);
  const ndcX =
    sign * invW * (m[0] * worldX + m[4] * worldY + m[8] * worldZ + m[12]);
  const ndcY =
    sign * invW * (m[1] * worldX + m[5] * worldY + m[9] * worldZ + m[13]);
  const screenX = (ndcX * 0.5 + 0.5) * viewportW;
  // NDC Y is up; CSS pixels are top-left origin.
  const screenY = (0.5 - ndcY * 0.5) * viewportH;
  const onScreen =
    !behind &&
    screenX >= 0 &&
    screenX <= viewportW &&
    screenY >= 0 &&
    screenY <= viewportH;
  return { screenX, screenY, onScreen };
}

/**
 * Clamp a projected point for HUD display (issue #190).
 *
 * Off-screen points are clamped onto the border of the margin-inset
 * viewport rectangle along the ray from the viewport center, with the CSS
 * rotation (0 = up) of that ray for the outward diamond. On top of that:
 * - the point is kept clear of the top-left HUD strip (PAUSA / CONTROLES)
 *   and of the bottom slot bar when safe areas are supplied;
 * - `labelSide` flips to 'left' whenever the text label would extend past
 *   the right viewport edge, so the marker stays fully readable.
 */
export function clampToEdge(
  screenX: number,
  screenY: number,
  onScreen: boolean,
  viewportW: number,
  viewportH: number,
  marginPx: number,
  safe: MarkerSafeAreas = {},
): MarkerProjection {
  const labelWidthPx = safe.labelWidthPx ?? 0;
  let x = screenX;
  let y = screenY;

  if (!onScreen) {
    const centerX = viewportW / 2;
    const centerY = viewportH / 2;
    const dx = screenX - centerX;
    const dy = screenY - centerY;
    // Ray-direction parameter t so the point sits exactly on the inset border.
    const limitX = Math.max(viewportW / 2 - marginPx, 1);
    const limitY = Math.max(viewportH / 2 - marginPx, 1);
    const tX = Math.abs(dx) > Number.EPSILON ? limitX / Math.abs(dx) : Infinity;
    const tY = Math.abs(dy) > Number.EPSILON ? limitY / Math.abs(dy) : Infinity;
    const t = Math.min(tX, tY);
    x = centerX + dx * t;
    y = centerY + dy * t;
    // Bottom slot bar: keep edge-clamped markers above it.
    if (safe.bottomSafePx) y = Math.min(y, viewportH - safe.bottomSafePx);
    // Top-left HUD strip: push markers below it inside the strip's column.
    if (safe.topLeftSafeHeightPx && safe.topLeftSafeWidthPx
      && x < safe.topLeftSafeWidthPx && y < safe.topLeftSafeHeightPx) {
      y = safe.topLeftSafeHeightPx;
    }
  }

  // Issue #190: flip the label to the diamond's LEFT when it would render
  // past the right viewport edge (label extends rightward by default).
  const labelSide: 'right' | 'left' =
    x + labelWidthPx > viewportW - marginPx ? 'left' : 'right';

  if (onScreen) {
    return { screenX, screenY, onScreen: true, rotationDeg: 0, labelSide };
  }
  // CSS rotation where 0 = pointing up, positive clockwise: atan2(dx, -dy).
  const rotationDeg = (Math.atan2(screenX - viewportW / 2, -(screenY - viewportH / 2)) * 180) / Math.PI;
  return {
    screenX: x,
    screenY: y,
    onScreen: false,
    rotationDeg,
    labelSide,
  };
}

/**
 * Nearest-N selection: drops the currently hovered candidate (the bottom
 * prompt covers it), anything beyond `maxDistanceM` (XZ), and keeps only the
 * `maxCount` closest by distance — sorted nearest first.
 */
export function selectNearestMarkers(
  sources: readonly MarkerSource[],
  playerX: number,
  playerZ: number,
  hoveredId: string | null,
  maxDistanceM: number,
  maxCount: number,
): MarkerSource[] {
  const withDistance = sources
    .filter((source) => source.id !== hoveredId)
    .map((source) => ({
      source,
      distanceM: distanceXZM(playerX, playerZ, source.x, source.z),
    }))
    .filter((entry) => entry.distanceM <= maxDistanceM)
    .sort((a, b) => a.distanceM - b.distanceM);
  return withDistance.slice(0, maxCount).map((entry) => entry.source);
}
