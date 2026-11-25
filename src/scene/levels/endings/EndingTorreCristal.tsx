import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { BlenderAsset } from '@/assets-pipeline';
import { EndingSceneShell } from './EndingSceneShell';

/**
 * ENDING "LA TORRE DE CRISTAL" (≥5 Cristal — SPEC 10 §4, E17 part 4, #18).
 *
 * "Las torres brillan y se elevan; los ascensores se cortan; utopía flotante
 * silenciosa; el subsuelo queda en penumbra de vapor frío."
 *
 * Composition (NO new assets): a ring of art-deco facade towers (the kit's
 * city language, scaled tall) with copper-dome crowns starts SUNK below the
 * cloud-sea fog line and RISES past the arena while the camera pulls back
 * and up — the utopia detaching. Rise animation: two groups on staggered
 * eased progress, mutated via refs in useFrame (zero React state per frame,
 * AGENTS rule 1). The palette ramps dark steel → pale silver (config
 * `ending-torre-cristal` rig); the subsuelo dimming is the rig's falling
 * hemisphere/ground colors, not extra geometry.
 */

/** Ring of towers + dome crowns, parked deep below the fog line at mount. */
const TOWER_SUNK_Y = -58;
/** Final hover height (towers clear the arena rim by then). */
const TOWER_RISE_Y = -6;
const RISE_S = 22; // synced to the config ramp (~24 s).
/** Stagger: the second ring starts moving partway into the first's rise. */
const RING_B_DELAY = 0.35;

const RING_A: Array<[number, number, number]> = [
  // [x, z, rotationY] — 4 towers around the arena.
  [30, -8, 0.3],
  [-28, 14, -0.7],
  [12, -32, 1.1],
  [-14, -30, 2.2],
];
const RING_B: Array<[number, number, number]> = [
  // [x, z, rotationY] — 4 towers, farther out.
  [46, 22, -0.2],
  [-46, -18, 0.9],
  [26, 46, -1.4],
  [-30, 44, 0.6],
];

function TowerRing({
  ring,
  domeAfter,
  groupRef,
}: {
  ring: Array<[number, number, number]>;
  /** Place a copper dome crown after every Nth tower. */
  domeAfter: number;
  groupRef: React.RefObject<Group | null>;
}) {
  return (
    <group ref={groupRef}>
      {ring.map(([x, z, rotY], i) => (
        <group key={i} position={[x, 0, z]} rotation-y={rotY}>
          <BlenderAsset
            asset="kit.facade-artdeco"
            position={[0, 0, 0]}
            scale={[2.4, 3.4, 2.4]}
            castShadow={false}
            receiveShadow={false}
          />
          {i % domeAfter === domeAfter - 1 && (
            <BlenderAsset
              asset="kit.dome-copper"
              position={[0, 27.5, 0]}
              scale={[2.2, 2.2, 2.2]}
              castShadow={false}
              receiveShadow={false}
            />
          )}
        </group>
      ))}
    </group>
  );
}

export function EndingTorreCristal() {
  // Rise progress shared by both rings (one accumulator, mutated in frame).
  const elapsed = useRef(0);
  const ringARef = useRef<Group | null>(null);
  const ringBRef = useRef<Group | null>(null);

  useFrame((_, delta) => {
    elapsed.current = Math.min(elapsed.current + delta, RISE_S);
    const t = elapsed.current / RISE_S;
    const rise = (delay: number) => {
      const k = Math.min(Math.max((t - delay) / (1 - delay), 0), 1);
      const e = k * k * (3 - 2 * k);
      return TOWER_SUNK_Y + (TOWER_RISE_Y - TOWER_SUNK_Y) * e;
    };
    if (ringARef.current) ringARef.current.position.y = rise(0);
    if (ringBRef.current) ringBRef.current.position.y = rise(RING_B_DELAY);
  });

  return (
    <EndingSceneShell sceneId="ending-torre-cristal">
      <TowerRing ring={RING_A} domeAfter={2} groupRef={ringARef} />
      <TowerRing ring={RING_B} domeAfter={4} groupRef={ringBRef} />
    </EndingSceneShell>
  );
}
