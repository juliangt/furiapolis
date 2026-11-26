import { BlenderAsset } from '@/assets-pipeline';
import { ClockSign } from '../ClockSign';
import { EndingSceneShell } from './EndingSceneShell';

/**
 * ENDING "EL MEDIADOR" (4/4 — SPEC 10 §4, E17 part 4, issue #18).
 *
 * "El Reloj recalibra; los puentes entre estratos se abren; la luz de las
 * torres ilumina el subsuelo; amanecer sobre el estuario desde el Obelisco."
 *
 * Composition (NO new assets — plan risk rule): the scene leans on what N8
 * already keeps mounted (the `landmark.obelisco` portal + `landmark.babel-dome`
 * platform ring from the access scene) and dresses the plaza for dawn —
 * monumental lamps lit along the plaza edge, skyline silhouettes (art-deco
 * facades + copper domes) out over the cloud sea, and three plate "bridges"
 * opening outward. The palette does the storytelling: the shell ramps
 * pre-dawn steel blue → warm gold (config `ending-mediador` rig) while the
 * dolly glides up along the obelisk to the crown.
 *
 * All placements are backdrop-only (BlenderAsset never collides, RF-131 —
 * the plaza's own solids stay from the access scene; the player is parked at
 * the arena above and never walks this).
 */

/** Plaza floor level (access-scene plaza top). */
const PLAZA_Y = -40;

/** Monumental lamps lit along the plaza's south edge (the dawn face). */
function PlazaLamps() {
  const xs = [-9, -3, 3, 9];
  return (
    <>
      {xs.map((x) => (
        <BlenderAsset
          key={x}
          asset="kit.lamp-monumental"
          position={[x, PLAZA_Y, 47]}
          rotation-y={Math.PI}
          castShadow={false}
          receiveShadow={false}
        />
      ))}
    </>
  );
}

/** Skyline silhouettes over the cloud sea — facades + copper domes, sunk
    below the plaza rim so only the crowns break the fog line. */
function DawnSkyline() {
  const facades: Array<[number, number, number, number]> = [
    // [x, y, z, rotationY]
    [-34, -52, 44, 0.4],
    [30, -55, 38, -0.5],
    [-42, -58, 68, 1.2],
    [46, -56, 70, -1.0],
    [-20, -60, 88, 0.2],
    [24, -62, 90, -0.3],
  ];
  const domes: Array<[number, number, number]> = [
    [-52, -50, 56],
    [56, -52, 52],
    [4, -64, 104],
  ];
  return (
    <>
      {facades.map(([x, y, z, rotY], i) => (
        <BlenderAsset
          key={`facade-${i}`}
          asset="kit.facade-artdeco"
          position={[x, y, z]}
          rotation-y={rotY}
          scale={[3, 4, 3]}
          castShadow={false}
          receiveShadow={false}
        />
      ))}
      {domes.map(([x, y, z], i) => (
        <BlenderAsset
          key={`dome-${i}`}
          asset="kit.dome-copper"
          position={[x, y, z]}
          scale={[3, 3, 3]}
          castShadow={false}
          receiveShadow={false}
        />
      ))}
    </>
  );
}

/** Three plate-slab "bridges" opening outward from the plaza over the sea
    (the recalibration's open-straits beat — graybox slabs, no new assets). */
function OpenBridges() {
  const bridges: Array<[number, number, number, number]> = [
    // [x, y, z, rotationY] — one due south, two angled.
    [0, PLAZA_Y - 0.6, 70, 0],
    [-16, PLAZA_Y - 0.6, 66, 0.5],
    [16, PLAZA_Y - 0.6, 66, -0.5],
  ];
  return (
    <>
      {bridges.map(([x, y, z, rotY], i) => (
        <BlenderAsset
          key={i}
          asset="kit.plate-floor"
          position={[x, y, z]}
          rotation-y={rotY}
          scale={[3, 1, 6]}
          castShadow={false}
          receiveShadow={false}
        />
      ))}
    </>
  );
}

export function EndingMediador() {
  return (
    <EndingSceneShell sceneId="ending-mediador">
      <PlazaLamps />
      <DawnSkyline />
      <OpenBridges />
      {/* Ten-Hour Clock RECALIBRATED (GDD §9, issue #134 decision A): the
          Mediador ending recalibrates the cycle — the Obelisco Cronométrico
          face (same plaza coordinates as the access scene's obelisk base)
          reads hora 0, "ciclo nuevo", facing the dawn side. */}
      <ClockSign recalibrated hour={0} position={[0, PLAZA_Y + 1.1, 49.4]} rotationY={Math.PI} />
    </EndingSceneShell>
  );
}
