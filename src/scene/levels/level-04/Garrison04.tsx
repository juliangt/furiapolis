import { useMemo } from 'react';
import { useBalanceStore } from '@/core/store';
import { balanceEffectsForLevel } from '@/core/systems/balance';
import { garrisonTurretCount, garrisonWatcherCount } from '@/core/systems';
import { WatcherAutomaton } from '@/entities';
import { LEVEL_04_FOCI, LEVEL_04_TURRET_MOUNTS, LEVEL_04_WATCHER_ROUTES } from './level-04.data';

/**
 * N4 GARRISON (SPEC 07 §5/§6, E12 part 8 / issue #13): the base counts are
 * 2 Watchers + 0 Turrets (§5 table); La Balanza's decision 3 — the Válvula
 * #3 the player took to ENTER N4 — rounds the WATCHER count and gates the
 * single turret mount:
 *
 * - watcher-patrols ×0.75 (cristal) / ×1.25 (hierro), applied to the 2
 *   base routes with the §6 rounding: floor with cristal, ceil with
 *   hierro, minimum 1, clamped to the 2 routes the level defines (the §5
 *   counts are "el máximo que el nivel define").
 * - turrets add −1/+1 (cristal/hierro) over the 0 base: 0 with cristal,
 *   1 with hierro — clamped to the 1 mount in `LEVEL_04_TURRET_MOUNTS`.
 *   The mount renders the SUPPORT ONLY (pedestal + inert graybox
 *   placeholder); the turret's behavior is E13 scope (SPEC 09 §N4: avoid
 *   building it twice). No detection, no damage, no collider yet.
 *
 * The HOUND is deliberately NOT balance-gated: its service rail is the
 * 0 Hz consolidation set piece (part 7).
 *
 * Zero per-frame state: the garrison resolves at mount/decision-change
 * time (decision writes are one-shot events, never frame rate).
 */

export function Garrison04() {
  const decisions = useBalanceStore((state) => state.decisions);
  // N4 is levelIndex 3 (0-based): decision slot 2 (Válvula #3) shapes it.
  const effects = useMemo(() => balanceEffectsForLevel(decisions, 3), [decisions]);
  const watcherCount = useMemo(
    () => garrisonWatcherCount(LEVEL_04_WATCHER_ROUTES.length, effects['watcher-patrols']),
    [effects],
  );
  const turretCount = useMemo(
    () => garrisonTurretCount(0, effects.turrets, LEVEL_04_TURRET_MOUNTS.length),
    [effects],
  );

  return (
    <>
      {/* Intro Watchers, trimmed by the Balanza round-down (1–2 of 2). */}
      {LEVEL_04_WATCHER_ROUTES.slice(0, watcherCount).map((route) => (
        <WatcherAutomaton key={route.id} id={route.id} route={route} foci={LEVEL_04_FOCI} />
      ))}
      {/* Turret SUPPORT ONLY (behavior = E13): pedestal + inert placeholder. */}
      {LEVEL_04_TURRET_MOUNTS.slice(0, turretCount).map((mount) => (
        <group key={mount.id} position={mount.position} rotation-y={mount.yaw}>
          {/* Pedestal (fixed stand-in — the collider arrives with E13). */}
          <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.6, 0.7, 1, 12]} />
            <meshStandardMaterial color="#3a3f47" roughness={0.6} metalness={0.5} />
          </mesh>
          {/* Inert turret placeholder: body + barrel, no behavior. */}
          <mesh position={[0, 1.25, 0]} castShadow>
            <boxGeometry args={[0.7, 0.5, 0.7]} />
            <meshStandardMaterial color="#4a5560" roughness={0.5} metalness={0.6} />
          </mesh>
          <mesh position={[0, 1.25, 0.55]} castShadow>
            <boxGeometry args={[0.16, 0.16, 0.9]} />
            <meshStandardMaterial color="#2e343b" roughness={0.4} metalness={0.7} />
          </mesh>
        </group>
      ))}
    </>
  );
}
