import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { MeshStandardMaterial } from 'three';
import { useSaveStore } from '@/core/store';
import { playerRuntime, registerDamageVolume, setDamageVolumeInside, unregisterDamageVolume } from '@/entities';
import { LEVEL_03_ELECTRIFIED_RAIL } from './level-03.data';

/**
 * Electrified rail (E11 part 9, SPEC 07 §2 + SPEC 05 §1.1 / issue #12): the
 * north-quay rail the Sabueso patrols is LIVE — touching it discharges 30
 * with the 1 s re-application cooldown of the shared `electric-discharge`
 * source (the E05 harmony path: the strips only register + write containment;
 * the single `DamageVolumeCoordinator` in `Level03` ticks the store).
 *
 * THE ENERGY FOLLOWS THE HOUND (SPEC 07 §2: it "circula por un tramo de riel
 * electrificado"): the MAIN strip is live while the hound patrols it; the
 * PUZ-03-D diversion moves the hound (and the charge) to the DEAD TRACK —
 * the main strip goes dark (the galpón route becomes crossable) and the spur
 * goes live. The flip reads on the rails themselves (crackle emissive on the
 * live segment only — "todo peligro es visible antes de hacer daño").
 *
 * Strip geometry comes from `LEVEL_03_ELECTRIFIED_RAIL` (thin boxes hugging
 * the track: a fair jump-over at the crossing points, not a wall). Rule 1:
 * no React state in the frame loop — the liveness flip is a rare save-registry
 * event, so a boolean state decided at mount/subscribe is fine.
 */
export function ElectrifiedRail() {
  // Rare liveness state (save registry subscription — never per-frame): a
  // re-render only happens on the PUZ-03-D flip (the frame loop reads the
  // registry directly, the visuals below are the state-driven part).
  const [, setHoundDiverted] = useState(() =>
    useSaveStore.getState().puzzlesSolved.includes('PUZ-03-D'),
  );
  useEffect(() => {
    const sync = () => {
      if (useSaveStore.getState().puzzlesSolved.includes('PUZ-03-D')) setHoundDiverted(true);
    };
    sync();
    return useSaveStore.subscribe(sync);
  }, []);

  // Two registered strips (the registry dedupes sources — both feed the same
  // `electric-discharge` id, so the contact clock is shared and correct).
  useEffect(() => {
    registerDamageVolume('rail.n3.main', 'electric-discharge');
    registerDamageVolume('rail.n3.spur', 'electric-discharge');
    return () => {
      unregisterDamageVolume('rail.n3.main');
      unregisterDamageVolume('rail.n3.spur');
    };
  }, []);

  const mainInsideRef = useRef(false);
  const spurInsideRef = useRef(false);
  const mainMaterialRef = useRef<MeshStandardMaterial>(null);
  const spurMaterialRef = useRef<MeshStandardMaterial>(null);

  useFrame(() => {
    // Liveness follows the hound (read per frame from the refs to avoid a
    // stale closure; the state above only drives the visual re-render).
    const mainLive = !useSaveStore.getState().puzzlesSolved.includes('PUZ-03-D');
    const player = playerRuntime.position;
    const main = LEVEL_03_ELECTRIFIED_RAIL.main;
    const spur = LEVEL_03_ELECTRIFIED_RAIL.spur;
    mainInsideRef.current =
      mainLive &&
      Math.abs(player.x - main.position[0]) <= main.size[0] / 2 &&
      Math.abs(player.z - main.position[2]) <= main.size[2] / 2 &&
      Math.abs(player.y - main.position[1]) <= main.size[1] / 2 + 1;
    spurInsideRef.current =
      !mainLive &&
      Math.abs(player.x - spur.position[0]) <= spur.size[0] / 2 &&
      Math.abs(player.z - spur.position[2]) <= spur.size[2] / 2 &&
      Math.abs(player.y - spur.position[1]) <= spur.size[1] / 2 + 1;
    setDamageVolumeInside('rail.n3.main', mainInsideRef.current);
    setDamageVolumeInside('rail.n3.spur', spurInsideRef.current);

    // Crackle feedback on the LIVE strip only (wall clock is fine for a
    // cosmetic crackle; damage itself runs on the game clock in the store).
    const t = performance.now() / 1000;
    if (mainMaterialRef.current) {
      mainMaterialRef.current.emissiveIntensity = mainLive
        ? 0.8 + 0.5 * Math.abs(Math.sin(t * 9.1))
        : 0;
    }
    if (spurMaterialRef.current) {
      spurMaterialRef.current.emissiveIntensity = mainLive
        ? 0
        : 0.8 + 0.5 * Math.abs(Math.sin(t * 9.1));
    }
  });

  return (
    <>
      {/* Live-charge overlays over the rail tops (visual feedback only). */}
      <mesh position={LEVEL_03_ELECTRIFIED_RAIL.main.position} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[LEVEL_03_ELECTRIFIED_RAIL.main.size[0], LEVEL_03_ELECTRIFIED_RAIL.main.size[2]]} />
        <meshStandardMaterial
          ref={mainMaterialRef}
          color="#ffe97a"
          emissive="#ffe97a"
          emissiveIntensity={0.8}
          transparent
          opacity={0.35}
          depthWrite={false}
        />
      </mesh>
      <mesh
        position={LEVEL_03_ELECTRIFIED_RAIL.spur.position}
        rotation-x={-Math.PI / 2}
        rotation-z={Math.PI / 2}
      >
        <planeGeometry args={[LEVEL_03_ELECTRIFIED_RAIL.spur.size[0], LEVEL_03_ELECTRIFIED_RAIL.spur.size[2]]} />
        <meshStandardMaterial
          ref={spurMaterialRef}
          color="#ffe97a"
          emissive="#ffe97a"
          emissiveIntensity={0}
          transparent
          opacity={0.35}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}
