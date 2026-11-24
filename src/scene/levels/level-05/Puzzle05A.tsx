import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Mesh, MeshStandardMaterial } from 'three';
import { useSaveStore } from '@/core/store';
import { getReflectorFocus } from '@/core/systems/reflectorFocus';
import {
  reflectorIsAligned,
  reflectorYawFromDirection,
} from '@/core/systems/reflectorAlignment';
import {
  LEVEL_05_ALIGN_TOLERANCE_RAD,
  LEVEL_05_OCCLUDERS,
  LEVEL_05_REFLECTORS,
  LEVEL_05_REFLECTOR_SHADOW_YAW,
} from './level-05.data';

/**
 * PUZ-05-A — "girar 3 reflectores para cruzar la avenida" (SPEC 09 §N5, E13
 * part 4 / issue #14).
 *
 * The rotors themselves are GOVERNED by the zone receivers (mounted with the
 * reflectors via ShadowCaster's `frequency` binding — an active injection
 * rotates the rotor at its level-data rate). This component owns only the
 * PUZZLE layer, all per-frame mutations (no React state, AGENTS rule 1):
 *
 * 1. READ: each registered reflector's live aim (`getReflectorFocus`) is
 *    turned back into a yaw (`reflectorYawFromDirection` — the inverse of
 *    the aim-direction math) and checked against the level-data SHADOW yaw
 *    (`reflectorIsAligned`, ±`LEVEL_05_ALIGN_TOLERANCE_RAD`).
 * 2. LEGIBILITY: each zone's kiosk-top alignment ring flips between amber
 *    (unaligned — the reflector sweeps the crossing lane) and teal (aligned
 *    — the lane is dark). The lamp head itself yaws with the rotor, so the
 *    aim angle reads in-scene even without the ring.
 * 3. LATCH (RF-087): when all three sit aligned (ANY order — zones are
 *    independent) the puzzle latches `PUZ-05-A` in the save registry
 *    (persists across death and sessions). The latch also RESTORES the
 *    solved state physically: `Level05` mounts the rotors parked at their
 *    shadow yaw when the flag is present, so a reloaded save keeps the
 *    avenue's shadow corridor open.
 *
 * Dev bridge (DEV only): `__puz05a()` → per-reflector yaw/aligned + latch.
 */

const RING_COLOR_PENDING = '#7a5a2a';
const RING_COLOR_ALIGNED = '#2fa89a';
/** Ring sit: a thin ring on top of each kiosk roof (y = kiosk top + eps). */
const RING_Y_OFFSET = 1.85 + 3.5 / 2 + 0.03;

export function Puzzle05A() {
  const ringRefs = useRef<Array<Mesh | null>>([]);
  // RF-087 restore: a save carrying the latch mounts the puzzle solved
  // (initial values computed OUTSIDE refs — react-hooks/refs discipline).
  const initialLatched = useSaveStore.getState().puzzlesSolved.includes('PUZ-05-A');
  const latchedRef = useRef(initialLatched);
  const debugRef = useRef({
    latched: initialLatched,
    yaw: {} as Record<string, number>,
    aligned: {} as Record<string, boolean>,
  });

  useFrame(() => {
    let allAligned = true;
    for (let i = 0; i < LEVEL_05_REFLECTORS.length; i++) {
      const config = LEVEL_05_REFLECTORS[i];
      const registration = getReflectorFocus(config.id);
      const shadowYaw = LEVEL_05_REFLECTOR_SHADOW_YAW[config.id];
      const yaw = registration
        ? reflectorYawFromDirection(registration.focus.direction)
        : (config.startYawRad ?? 0);
      const aligned = reflectorIsAligned(yaw, shadowYaw, LEVEL_05_ALIGN_TOLERANCE_RAD);
      allAligned = allAligned && aligned;
      debugRef.current.yaw[config.id] = yaw;
      debugRef.current.aligned[config.id] = aligned;
      // Zone indicator ring (material mutation only — never React state).
      const ring = ringRefs.current[i];
      if (ring) {
        const material = ring.material as MeshStandardMaterial;
        if (aligned) {
          material.color.set(RING_COLOR_ALIGNED);
          material.emissive.set(RING_COLOR_ALIGNED);
          material.emissiveIntensity = 1.6;
        } else {
          material.color.set(RING_COLOR_PENDING);
          material.emissive.set(RING_COLOR_PENDING);
          material.emissiveIntensity = 0.8;
        }
      }
    }

    // Latch edge (RF-087): one save write, permanent.
    if (allAligned && !latchedRef.current) {
      latchedRef.current = true;
      useSaveStore.getState().markPuzzleSolved('PUZ-05-A');
      console.info('[puz05a] all 3 reflectors aligned → shadow corridor open (PUZ-05-A latched)');
    }
    debugRef.current.latched = latchedRef.current;
  });

  if (import.meta.env.DEV) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {
      const bridge = globalThis as unknown as Record<string, unknown>;
      bridge.__puz05a = () => ({ ...debugRef.current });
      return () => {
        delete bridge.__puz05a;
      };
    }, []);
  }

  return (
    <>
      {LEVEL_05_OCCLUDERS.map((kiosk, index) => (
        <mesh
          key={kiosk.id}
          ref={(mesh) => {
            ringRefs.current[index] = mesh;
          }}
          position={[kiosk.position[0], RING_Y_OFFSET, kiosk.position[2]]}
        >
          <torusGeometry args={[1, 0.12, 8, 24]} />
          <meshStandardMaterial
            color={RING_COLOR_PENDING}
            emissive={RING_COLOR_PENDING}
            emissiveIntensity={0.8}
            roughness={0.5}
            metalness={0.3}
          />
        </mesh>
      ))}
    </>
  );
}
