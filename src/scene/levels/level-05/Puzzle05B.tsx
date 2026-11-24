import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Mesh, MeshStandardMaterial } from 'three';
import { gameEvents } from '@/core/events';
import { useSaveStore } from '@/core/store';
import { SearchlightTurret } from '@/entities';
import { TURRET_FSM_CONFIG } from '@/core/config';
import { LEVEL_05_PUZZLE_B, LEVEL_05_TURRET_MOUNTS } from './level-05.data';

/**
 * PUZ-05-B — "absorber el motor de 2 torretas en el momento seguro" (SPEC 09
 * §N5, E13 part 5 / issue #14).
 *
 * The puzzle turrets (`LEVEL_05_PUZZLE_B.turretIds`, the first two
 * `LEVEL_05_TURRET_MOUNTS`) mount LIVE via the E13 part 1 entity: the rotor
 * sweeps, the amber beam drains 25/s on touch, and the MOTOR HOUSING is an
 * absorbable ~48 Hz media emitter. The "safe moment" is the sweep window —
 * while the beam rakes the other side of its arc, the approach lane under
 * the mount is clear and the player can target + absorb the motor. The
 * absorb freezes the turret at its current angle FOREVER (RF-063) and the
 * entity latches `turret.frozen.<id>` in the save registry; this component
 * only adds the PUZZLE layer:
 *
 * 1. LATCH (RF-087): both frozen flags present (ANY order) → `PUZ-05-B`
 *    latches in the save registry; a reloaded save keeps both turrets
 *    frozen (the turret entity restores from its own flags).
 * 2. LEGIBILITY: a status ring above each mount flips amber → teal when its
 *    motor is absorbed (the beam itself is the other read: a frozen turret
 *    has no beam).
 *
 * Dev bridge (DEV only): `__puz05b()` → per-turret frozen state; and
 * `__absorb05b(n)` emits the SAME bus event the AbsorbSystem emits on a
 * real Diapasón absorb of `turret.motor.turret.n5.<n>` (headless solve
 * probe, TurretTestRoom convention — the event path is production code).
 */

const RING_COLOR_PENDING = '#7a5a2a';
const RING_COLOR_FROZEN = '#2fa89a';

function frozenFlag(turretId: string): string {
  return `${TURRET_FSM_CONFIG.frozenFlagPrefix}${turretId}`;
}

export function Puzzle05B() {
  const ringRefs = useRef<Array<Mesh | null>>([]);
  // RF-087 restore computed OUTSIDE refs (react-hooks/refs discipline).
  const initialSolved = useSaveStore.getState().puzzlesSolved;
  const debugRef = useRef({
    latched: LEVEL_05_PUZZLE_B.turretIds.every((id) =>
      initialSolved.includes(frozenFlag(id)),
    ),
    frozen: {} as Record<string, boolean>,
  });

  useFrame(() => {
    const solved = useSaveStore.getState().puzzlesSolved;
    let allFrozen = true;
    LEVEL_05_PUZZLE_B.turretIds.forEach((turretId, index) => {
      const frozen = solved.includes(frozenFlag(turretId));
      allFrozen = allFrozen && frozen;
      debugRef.current.frozen[turretId] = frozen;
      // Status ring over the mount (material mutation only — no React state).
      const ring = ringRefs.current[index];
      if (ring) {
        const material = ring.material as MeshStandardMaterial;
        const color = frozen ? RING_COLOR_FROZEN : RING_COLOR_PENDING;
        material.color.set(color);
        material.emissive.set(color);
        material.emissiveIntensity = frozen ? 1.6 : 0.8;
      }
    });

    if (allFrozen && !debugRef.current.latched) {
      useSaveStore.getState().markPuzzleSolved('PUZ-05-B');
      console.info('[puz05b] both turret motors absorbed → PUZ-05-B latched');
    }
    debugRef.current.latched = useSaveStore
      .getState()
      .puzzlesSolved.includes('PUZ-05-B');
  });

  if (import.meta.env.DEV) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {
      const bridge = globalThis as unknown as Record<string, unknown>;
      bridge.__puz05b = () => ({ ...debugRef.current });
      // Headless absorb probe: the SAME bus event the AbsorbSystem emits on
      // a real channel absorb of the motor emitter (dev tool only).
      bridge.__absorb05b = (n: number) => {
        gameEvents.emit('frequency:absorbed', {
          slot: 0,
          hz: 48,
          phase: 1,
          band: 'media',
          sourceId: `turret.motor.turret.n5.${n}`,
        });
        return { ok: true, turret: `turret.n5.${n}` };
      };
      return () => {
        delete bridge.__puz05b;
        delete bridge.__absorb05b;
      };
    }, []);
  }

  return (
    <>
      {/* The two LIVE puzzle turrets (sweep FSM / beam drain / absorbable
          motor / RF-063 frozen latch — all inside the entity). */}
      {LEVEL_05_TURRET_MOUNTS.filter((def) => LEVEL_05_PUZZLE_B.turretIds.includes(def.id)).map(
        (def) => (
          <SearchlightTurret key={def.id} id={def.id} def={def} />
        ),
      )}
      {/* Status ring over each puzzle mount. */}
      {LEVEL_05_TURRET_MOUNTS.filter((def) => LEVEL_05_PUZZLE_B.turretIds.includes(def.id)).map(
        (def, index) => (
          <mesh
            key={`ring-${def.id}`}
            ref={(mesh) => {
              ringRefs.current[index] = mesh;
            }}
            position={[def.position[0], def.position[1] + 1.6, def.position[2]]}
          >
            <torusGeometry args={[0.7, 0.1, 8, 24]} />
            <meshStandardMaterial
              color={RING_COLOR_PENDING}
              emissive={RING_COLOR_PENDING}
              emissiveIntensity={0.8}
              roughness={0.5}
              metalness={0.3}
            />
          </mesh>
        ),
      )}
    </>
  );
}
