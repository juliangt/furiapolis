import type { ModelAssetId } from '@/assets-pipeline/registry';
import type { Vec3 } from '@/core/config';

/**
 * PURE placement data for the dev KitShowcase sandbox (issue #47 grid + the
 * three assembly demos). Kept out of the component file so the
 * `kitColliderCoverage.test.ts` regression guard can import it without
 * executing React code (and without tripping react-refresh export rules).
 *
 * NOTE: the showcase renders through raw `BlenderAsset` — NO collider path
 * (nothing here is walkable gameplay). The coverage test checks the ids
 * against the registry and exempts the scene as a whole.
 */
/** Grid cell pitch (m): largest piece footprint is the 6×6 dome. */
const CELL = 8;
/** Grid column X positions (5 columns, centered on origin). */
const COLS = [-2, -1, 0, 1, 2].map((i) => i * CELL);
/** Grid row Z positions (4 rows, centered on origin). */
const ROWS = [-1.5, -0.5, 0.5, 1.5].map((i) => i * CELL);

export interface KitPiece {
  asset: ModelAssetId;
  position: Vec3;
  /** Y rotation (rad), only where orientation matters. */
  rotationY?: number;
}

/** KIT-01..KIT-20 in row-major order. Y offsets: rotational/centered pieces
 * (beam, gears, pipe) have center origins per their KIT docs. */
export const GRID_PIECES: KitPiece[] = [
  // Row 1 — masonry (KIT-01..03) + structure (KIT-04/05)
  { asset: 'kit.wall-brick-straight', position: [COLS[0], 0, ROWS[0]] },
  { asset: 'kit.wall-brick-arch', position: [COLS[1], 0, ROWS[0]] },
  { asset: 'kit.vault-tunnel', position: [COLS[2], 0, ROWS[0]] },
  { asset: 'kit.beam-riveted', position: [COLS[3], 2, ROWS[0]] },
  { asset: 'kit.column-artdeco', position: [COLS[4], 0, ROWS[0]] },
  // Row 2 — foundry casting (KIT-06/07) + urban (KIT-08/09) + gear S
  { asset: 'kit.column-foundry', position: [COLS[0], 0, ROWS[1]] },
  { asset: 'kit.dome-copper', position: [COLS[1], 0, ROWS[1]] },
  { asset: 'kit.railing-straight', position: [COLS[2], 0, ROWS[1]] },
  { asset: 'kit.railing-curve', position: [COLS[3], 0, ROWS[1]] },
  { asset: 'kit.gear-small', position: [COLS[4], 0.4, ROWS[1]] },
  // Row 3 — gears M/L + piping (KIT-13/14) + lamp
  { asset: 'kit.gear-medium', position: [COLS[0], 1, ROWS[2]] },
  { asset: 'kit.gear-large', position: [COLS[1], 2.5, ROWS[2]] },
  { asset: 'kit.pipe-straight', position: [COLS[2], 0.5, ROWS[2]] },
  { asset: 'kit.pipe-elbow', position: [COLS[3], 0, ROWS[2]] },
  { asset: 'kit.lamp-monumental', position: [COLS[4], 0, ROWS[2]] },
  // Row 4 — valve + floor/stairs + art-deco crown (KIT-19/20)
  { asset: 'kit.valve-giant', position: [COLS[0], 0, ROWS[3]] },
  { asset: 'kit.plate-floor', position: [COLS[1], 0, ROWS[3]] },
  { asset: 'kit.walkway-stairs', position: [COLS[2], 0, ROWS[3]] },
  { asset: 'kit.facade-artdeco', position: [COLS[3], 0, ROWS[3]] },
  { asset: 'kit.mansard-roof', position: [COLS[4], 0, ROWS[3]] },
];

// --- Assembly demo (a): gapless tunnel -------------------------------------
// 4 m bay along X: wall pair (thickness 0.5 → centers ±2.25, inner faces at
// ±2 = the vault's 4 m interior light), vault on top (base at wall height 4),
// both ends capped with rotated walls — arched doorway exits at +X.
const TUNNEL_X = 32;
const TUNNEL_Z = 4;
export const TUNNEL_WALLS: KitPiece[] = [
  { asset: 'kit.wall-brick-straight', position: [TUNNEL_X, 0, TUNNEL_Z - 2.25] },
  { asset: 'kit.wall-brick-straight', position: [TUNNEL_X, 0, TUNNEL_Z + 2.25] },
  // Vault rotated 90°: its arch spans Z natively along X, the bay needs the
  // span across the wall pair (interior light = 4 m between inner faces).
  { asset: 'kit.vault-tunnel', position: [TUNNEL_X, 4, TUNNEL_Z], rotationY: Math.PI / 2 },
  // End caps: rotated 90° so their 4 m length spans the bay width.
  { asset: 'kit.wall-brick-straight', position: [TUNNEL_X - 2, 0, TUNNEL_Z], rotationY: Math.PI / 2 },
  { asset: 'kit.wall-brick-arch', position: [TUNNEL_X + 2, 0, TUNNEL_Z], rotationY: Math.PI / 2 },
];

// --- Assembly demo (b): floor tiling + stair run ----------------------------
const FLOOR_BASE_X = 28;
const FLOOR_BASE_Z = 11;
export const FLOOR_TILES: KitPiece[] = [
  { asset: 'kit.plate-floor', position: [FLOOR_BASE_X, 0, FLOOR_BASE_Z] },
  { asset: 'kit.plate-floor', position: [FLOOR_BASE_X + 2, 0, FLOOR_BASE_Z] },
  { asset: 'kit.plate-floor', position: [FLOOR_BASE_X, 0, FLOOR_BASE_Z + 2] },
  { asset: 'kit.plate-floor', position: [FLOOR_BASE_X + 2, 0, FLOOR_BASE_Z + 2] },
  // Stair run: each module rises 1.5 m along +X (origin at the low end).
  { asset: 'kit.walkway-stairs', position: [FLOOR_BASE_X + 5, 0, FLOOR_BASE_Z + 1] },
  { asset: 'kit.walkway-stairs', position: [FLOOR_BASE_X + 7, 1.5, FLOOR_BASE_Z + 1] },
];

// --- Assembly demo (c): railing corner run ----------------------------------
// straight (2 m) → 90° curve (R = 1.5, origin at the center of curvature)
// → straight. Curve enters along +X, exits toward −Z (glTF Y-up mapping of
// the doc's Blender +X/+Y arc).
const CORNER_X = 30;
const CORNER_Z = -6;
export const RAILING_RUN: KitPiece[] = [
  { asset: 'kit.railing-straight', position: [CORNER_X + 1, 0, CORNER_Z] },
  { asset: 'kit.railing-curve', position: [CORNER_X - 0.5, 0, CORNER_Z] },
  { asset: 'kit.railing-straight', position: [CORNER_X - 0.5, 0, CORNER_Z + 2], rotationY: Math.PI / 2 },
];

