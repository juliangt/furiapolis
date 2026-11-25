import { useEffect } from 'react';
import { BlenderAsset } from '@/assets-pipeline';
import { WORLD_PALETTE } from '@/core/config';
import { useSettingsStore } from '@/core/store';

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

// All placement data (grid + 3 assembly demos) lives in `kitShowcase.data.ts`
// (pure module, no React) so the collider-coverage regression test can import
// it without executing a component file.
import { GRID_PIECES, RAILING_RUN, TUNNEL_WALLS, FLOOR_TILES } from './kitShowcase.data';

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
