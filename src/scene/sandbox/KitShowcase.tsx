import { useEffect } from 'react';
import { BlenderAsset } from '@/assets-pipeline';
import { WORLD_PALETTE, type Vec3 } from '@/core/config';
import { useSettingsStore } from '@/core/store';
import type { ModelAssetId } from '@/assets-pipeline/registry';

/**
 * Dev-only modular-kit showcase (E06 part 6 / issue #7).
 *
 * Entered via `?scene=kit` (see Experience.tsx), dev-gated like the E02/E03
 * sandboxes. Pure visual scene (no physics bodies, no player): one instance
 * of each of the 20 `kit.*` pieces (KIT-01..KIT-20) in a 5×4 grid, spaced
 * per module dims (8 m cells fit the largest footprint: dome 6×6, gear Ø5),
 * plus 3 assembly demos east of the grid proving the kit snaps together:
 * (a) gapless tunnel: 2 straight walls + rotated end caps (arch far end)
 *     + vault-tunnel on top,
 * (b) plate-floor 2×2 tiling + a 2-piece walkway-stairs run,
 * (c) railing corner: straight → curve → straight (R = 1.5 m).
 *
 * Everything instantiates through <BlenderAsset asset="kit.*" /> — no loose
 * paths. Grid positions are plain data below; orientations follow each
 * piece's KIT doc (docs/blender/kit/) after Blender→glTF Y-up conversion
 * (Blender +Y front → engine −Z, height on Y).
 */

const COLOR_GROUND = '#1c2135';

/** Grid cell pitch (m): largest piece footprint is the 6×6 dome. */
const CELL = 8;
/** Grid column X positions (5 columns, centered on origin). */
const COLS = [-2, -1, 0, 1, 2].map((i) => i * CELL);
/** Grid row Z positions (4 rows, centered on origin). */
const ROWS = [-1.5, -0.5, 0.5, 1.5].map((i) => i * CELL);

interface KitPiece {
  asset: ModelAssetId;
  position: Vec3;
  /** Y rotation (rad), only where orientation matters. */
  rotationY?: number;
}

/**
 * KIT-01..KIT-20 in row-major order. Y offsets: rotational/centered pieces
 * (beam, gears, pipe) have center origins per their KIT docs.
 */
const GRID_PIECES: KitPiece[] = [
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
const TUNNEL_WALLS: KitPiece[] = [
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
const FLOOR_TILES: KitPiece[] = [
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
const RAILING_RUN: KitPiece[] = [
  { asset: 'kit.railing-straight', position: [CORNER_X + 1, 0, CORNER_Z] },
  { asset: 'kit.railing-curve', position: [CORNER_X - 0.5, 0, CORNER_Z] },
  { asset: 'kit.railing-straight', position: [CORNER_X - 0.5, 0, CORNER_Z + 2], rotationY: Math.PI / 2 },
];

/** Visual-only ground plane under grid + demos. */
function ShowcaseFloor() {
  return (
    <mesh position={[8, -0.05, 0]} rotation-x={-Math.PI / 2} receiveShadow>
      <planeGeometry args={[72, 36]} />
      <meshStandardMaterial color={COLOR_GROUND} roughness={0.8} metalness={0.05} />
    </mesh>
  );
}

export function KitShowcase() {
  // Static showcase: free orbit camera on a tripod (no player).
  const setCameraModeId = useSettingsStore((state) => state.setCameraModeId);
  useEffect(() => {
    setCameraModeId('orbit');
  }, [setCameraModeId]);

  return (
    <>
      <ShowcaseFloor />
      {/* 5×4 grid: one instance of each kit piece. */}
      {GRID_PIECES.map((piece) => (
        <BlenderAsset
          key={`${piece.asset}-${piece.position[0]}-${piece.position[2]}`}
          asset={piece.asset}
          position={piece.position}
          rotation-y={piece.rotationY ?? 0}
        />
      ))}
      {/* Assembly demos (beside the grid, east). */}
      {[...TUNNEL_WALLS, ...FLOOR_TILES, ...RAILING_RUN].map((piece) => (
        <BlenderAsset
          key={`${piece.asset}-${piece.position[0]}-${piece.position[1]}-${piece.position[2]}`}
          asset={piece.asset}
          position={piece.position}
          rotation-y={piece.rotationY ?? 0}
        />
      ))}
      {/* Gold marker strip framing the demo area (WORLD_PALETTE, no new strings). */}
      <mesh position={[23, 0.01, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.3, 30]} />
        <meshBasicMaterial color={WORLD_PALETTE.accentGold} />
      </mesh>
    </>
  );
}
