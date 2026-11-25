import { BlenderAsset } from '@/assets-pipeline/BlenderAsset';
import { STACK1, STACK2, LEVEL_07_BEACONS, LEVEL_07_COILS, LEVEL_07_FLOOR_FOG, LEVEL_07_FOG, LEVEL_07_WALKWAYS } from './level-07.data';

/**
 * BAROLO SPINE visuals (E15 part 6, issue #16): the vertigo art of the
 * helicoidal stair + crystal walkway ascent, assembled from the part-5
 * building blocks —
 *
 * - HELICAL STAIRS: `prop.n7.spiral-stairs` modules STACKED (each level =
 *   8 m rise + 270° turn, pure `baroloStairs` math the floors consume);
 * - CRYSTAL WALKWAYS: `prop.n7.glass-walkway` modules chained with 3 m hop
 *   gaps inside 0.3× gravity zones (real transparent glTF glass — the void
 *   below reads);
 * - VERTIGO LEGIBILITY (no camera tricks): layered floor-fog sheets below
 *   the course, cota plates (LevelSign, i18n) at the checkpoints, emissive
 *   core beacons. Up stays +Y.
 *
 * Instancing (issue #47 budgets): every repeated module mounts with
 * `<BlenderAsset mergeStaticExcept={[]}>` — static merge collapses each
 * module to one mesh per material, so 4 stair + 6 walkway + 3 coil
 * instances stay cheap.
 */
export function TowerSpine07() {
  return (
    <group>
      {/* Layered fog sheets under the course (cheap height fog). */}
      {LEVEL_07_FLOOR_FOG.map((sheet, i) => (
        <mesh key={`fog-${i}`} position={[27, sheet.y, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={sheet.size} />
          <meshBasicMaterial color={LEVEL_07_FOG.color} transparent opacity={sheet.opacity} depthWrite={false} fog={false} />
        </mesh>
      ))}

      {/* Helical stair modules (visual) — treads collide via LEVEL_07_FLOORS. */}
      {[...STACK1.modules, ...STACK2.modules].map((module, k) => (
        <BlenderAsset
          key={`stair-${k}`}
          asset="prop.n7.spiral-stairs"
          position={[module.core[0], module.baseY, module.core[1]]}
          rotation-y={module.yaw0}
          mergeStaticExcept={[]}
        />
      ))}

      {/* Crystal walkway modules (visual) — decks collide via LEVEL_07_FLOORS. */}
      {LEVEL_07_WALKWAYS.map((w, i) => (
        <BlenderAsset
          key={`walk-${i}`}
          asset="prop.n7.glass-walkway"
          position={w.position}
          rotation-y={w.rotY}
          mergeStaticExcept={[]}
        />
      ))}

      {/* Core beacon strips (altitude legibility at range). */}
      {LEVEL_07_BEACONS.map((b, i) => (
        <mesh key={`beacon-${i}`} position={b.position}>
          <boxGeometry args={[0.08, b.height, 0.08]} />
          <meshStandardMaterial color="#7fd8e8" emissive="#3fb8af" emissiveIntensity={1.4} />
        </mesh>
      ))}

      {/* Tesla coils glimpsed through the glass (gravity-field dressing). */}
      {LEVEL_07_COILS.map((coil, i) => (
        <BlenderAsset
          key={`coil-${i}`}
          asset="prop.n7.tesla-coil"
          position={coil.position}
          rotation-y={coil.rotY}
          mergeStaticExcept={[]}
        />
      ))}
    </group>
  );
}
