import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { BlenderAsset } from '@/assets-pipeline';
import { EndingSceneShell } from './EndingSceneShell';

/**
 * ENDING "EL SUBSUELO DE HIERRO" (≥5 Hierro — SPEC 10 §4, E17 part 4, #18).
 *
 * "La energía va a fábricas y puerto; las torres se apagan una a una; la
 * élite desciende; las chimeneas del Riachuelo rugen bajo un cielo de humo."
 *
 * Composition (NO new assets): the Usina — N2 machine hall language (boiler,
 * turbine, pistons) + N4 iron tanks + foundry columns and pipework — built
 * into the pit under the arena (inside the dome ring, off the plaza), with
 * gear pairs TURNING (refs in useFrame, zero React state — AGENTS rule 1).
 * "Windows going dark": the rig's furnace accents ramp to 0 one after
 * another (staggered intensities in the config `ending-subsuelo-hierro`
 * table) while the fog thickens to smoke. Backdrop-only (RF-131 — the player
 * never walks this; no colliders declared).
 */

/** The Usina cluster sits in the pit between the plaza and the shaft. */
const PIT_Y = -36;
const PIT = { x: 12, z: 26 };

/** Static machine-hall backdrop (boiler hall + tanks + columns + pipes). */
function UsinaBackdrop() {
  return (
    <>
      {/* Boiler hall: three monumental boilers on a foundry-column colonnade. */}
      {[-6, 0, 6].map((dz) => (
        <BlenderAsset
          key={`boiler-${dz}`}
          asset="prop.n2.boiler"
          position={[PIT.x - 8, PIT_Y, PIT.z + dz]}
          castShadow={false}
          receiveShadow={false}
        />
      ))}
      {[-8, -4, 0, 4].map((dz) => (
        <BlenderAsset
          key={`col-${dz}`}
          asset="kit.column-foundry"
          position={[PIT.x - 13, PIT_Y, PIT.z + dz]}
          scale={[1.6, 1.6, 1.6]}
          castShadow={false}
          receiveShadow={false}
        />
      ))}
      {/* The great turbine wheel against the boiler wall. */}
      <BlenderAsset
        asset="prop.n2.turbine"
        position={[PIT.x - 12.5, PIT_Y + 10.5, PIT.z - 2]}
        rotation-y={Math.PI / 2}
        castShadow={false}
        receiveShadow={false}
      />
      {/* Piston battery + iron tanks + pipework (the "puerto" side). */}
      {[-3, 1, 5].map((dz) => (
        <BlenderAsset
          key={`piston-${dz}`}
          asset="prop.n2.piston"
          position={[PIT.x + 6, PIT_Y + 0.25, PIT.z + dz]}
          castShadow={false}
          receiveShadow={false}
        />
      ))}
      <BlenderAsset
        asset="prop.n4.iron-tank"
        position={[PIT.x + 10, PIT_Y, PIT.z - 4]}
        castShadow={false}
        receiveShadow={false}
      />
      <BlenderAsset
        asset="prop.n4.iron-tank"
        position={[PIT.x + 10, PIT_Y + 6, PIT.z - 4]}
        castShadow={false}
        receiveShadow={false}
      />
      <BlenderAsset
        asset="kit.pipe-straight"
        position={[PIT.x + 8, PIT_Y + 3.2, PIT.z + 2]}
        rotation-z={Math.PI / 2}
        scale={[4, 1.6, 1.6]}
        castShadow={false}
        receiveShadow={false}
      />
      <BlenderAsset
        asset="kit.pipe-straight"
        position={[PIT.x + 2, PIT_Y + 5.4, PIT.z - 6]}
        scale={[3, 1.4, 1.4]}
        castShadow={false}
        receiveShadow={false}
      />
    </>
  );
}

/** Turning gear pairs — the Usina roaring (rotation mutated via refs). */
function TurningGears() {
  const gears: Array<{
    asset: 'kit.gear-large' | 'kit.gear-medium' | 'kit.gear-small';
    position: [number, number, number];
    speed: number;
    axis: 'x' | 'z';
  }> = [
    { asset: 'kit.gear-large', position: [PIT.x - 2, PIT_Y + 3.4, PIT.z + 8], speed: 0.5, axis: 'x' },
    { asset: 'kit.gear-medium', position: [PIT.x + 1.4, PIT_Y + 2.4, PIT.z + 8], speed: -0.9, axis: 'x' },
    { asset: 'kit.gear-medium', position: [PIT.x - 6, PIT_Y + 2.2, PIT.z - 5], speed: 0.7, axis: 'z' },
    { asset: 'kit.gear-small', position: [PIT.x - 3.6, PIT_Y + 1.6, PIT.z - 5], speed: -1.4, axis: 'z' },
  ];
  const refs = useRef<Array<Group | null>>([]);

  useFrame((_, delta) => {
    gears.forEach((gear, i) => {
      const group = refs.current[i];
      if (group) group.rotation[gear.axis] += delta * gear.speed;
    });
  });

  return (
    <>
      {gears.map((gear, i) => (
        <group
          key={i}
          ref={(g) => {
            refs.current[i] = g;
          }}
          position={gear.position}
        >
          <BlenderAsset asset={gear.asset} castShadow={false} receiveShadow={false} />
        </group>
      ))}
    </>
  );
}

/** Chimney row (the Riachuelo roar): giant valves on foundry columns reading
    as smokestacks against the thickening fog. */
function Chimneys() {
  const stacks: Array<[number, number]> = [
    [PIT.x + 4, PIT.z + 12],
    [PIT.x + 9, PIT.z + 11],
    [PIT.x + 14, PIT.z + 12],
  ];
  return (
    <>
      {stacks.map(([x, z], i) => (
        <group key={i} position={[x, PIT_Y, z]}>
          <BlenderAsset
            asset="kit.column-foundry"
            scale={[2, 3, 2]}
            castShadow={false}
            receiveShadow={false}
          />
          <BlenderAsset
            asset="kit.valve-giant"
            position={[0, 15, 0]}
            castShadow={false}
            receiveShadow={false}
          />
        </group>
      ))}
    </>
  );
}

export function EndingSubsueloHierro() {
  return (
    <EndingSceneShell sceneId="ending-subsuelo-hierro">
      <UsinaBackdrop />
      <TurningGears />
      <Chimneys />
    </EndingSceneShell>
  );
}
