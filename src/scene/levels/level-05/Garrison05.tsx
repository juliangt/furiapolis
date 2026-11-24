import { useMemo } from 'react';
import { useBalanceStore } from '@/core/store';
import { balanceEffectsForLevel } from '@/core/systems/balance';
import { garrisonTurretCount, garrisonWatcherCount } from '@/core/systems';
import { WatcherAutomaton, SearchlightTurret } from '@/entities';
import { LEVEL_05_PUZZLE_B, LEVEL_05_TURRET_MOUNTS, LEVEL_05_WATCHER_ROUTES } from './level-05.data';

/**
 * N5 GARRISON (SPEC 07 §5/§6, E13 part 6 / issue #14): the base counts are
 * 4 Watchers + 3 Turrets (§5 table — the §6 worked example uses exactly
 * this level). Decision 4 — the Válvula #4 the player took to ENTER N5 —
 * rounds both counts:
 *
 * - watcher-patrols ×0.75 (cristal) / ×1.25 (hierro), applied to the 4
 *   base routes with the §6 rounding: floor with cristal, ceil with
 *   hierro, minimum 1, clamped to the 4 routes the level defines (the §5
 *   counts are "el máximo que el nivel define" — hierro's 5 clamps to 4,
 *   the spec's own worked example notwithstanding).
 * - turrets add −1/+1 (cristal/hierro) over the 3 base: 2 with cristal,
 *   3 with neutral/hierro (hierro's 4 clamps to the 3 mounts). The FIRST
 *   TWO mounts are PUZ-05-B's live puzzle turrets and always mount with
 *   the puzzle (`Puzzle05B`); THIS component mounts the AMBIENT mounts
 *   (the station-approach turret.n5.3) only when the rounded count
 *   reaches past the puzzle pair — so cristal visibly thins the garrison
 *   (3 watchers, 2 turrets) while hierro fills it (4 watchers, 3 turrets).
 *
 * Reflector detection foci are NOT passed here: the E13 reflector registry
 * feeds every watcher's condition 3 live (the avenue's core mechanic).
 *
 * Zero per-frame state: the garrison resolves at mount/decision-change
 * time (decision writes are one-shot events, never frame rate).
 */

/** PUZ-05-B always mounts these two; the garrison adds the ambient rest. */
const PUZZLE_TURRET_COUNT = LEVEL_05_PUZZLE_B.turretIds.length;

export function Garrison05() {
  const decisions = useBalanceStore((state) => state.decisions);
  // N5 is levelIndex 5 (0-based manifest slot 4): decision slot 3 (Válvula
  // #4, taken at the end of N4) shapes it.
  const effects = useMemo(() => balanceEffectsForLevel(decisions, 5), [decisions]);
  const watcherCount = useMemo(
    () => garrisonWatcherCount(LEVEL_05_WATCHER_ROUTES.length, effects['watcher-patrols']),
    [effects],
  );
  const turretCount = useMemo(
    () => garrisonTurretCount(LEVEL_05_TURRET_MOUNTS.length, effects.turrets, LEVEL_05_TURRET_MOUNTS.length),
    [effects],
  );
  // Ambient mounts the Balanza leaves alive, after the always-on puzzle pair.
  const ambientMounts = useMemo(
    () =>
      LEVEL_05_TURRET_MOUNTS.filter((def) => !LEVEL_05_PUZZLE_B.turretIds.includes(def.id)).slice(
        0,
        Math.max(0, turretCount - PUZZLE_TURRET_COUNT),
      ),
    [turretCount],
  );

  return (
    <>
      {/* Avenue Watchers, trimmed by the Balanza round-down (3–4 of 4). */}
      {LEVEL_05_WATCHER_ROUTES.slice(0, watcherCount).map((route) => (
        <WatcherAutomaton key={route.id} id={route.id} route={route} />
      ))}
      {/* Ambient turret mounts (E13): the station-approach unit(s) the
          rounded turret count keeps — cristal retires them entirely. */}
      {ambientMounts.map((def) => (
        <group key={def.id}>
          {/* Bracket stub under the façade mount (fixed stand-in). */}
          <mesh position={[def.position[0], def.position[1] - 0.4, def.position[2]]} castShadow>
            <boxGeometry args={[1.2, 0.3, 1.2]} />
            <meshStandardMaterial color="#3a3f47" roughness={0.6} metalness={0.5} />
          </mesh>
          <SearchlightTurret id={def.id} def={def} />
        </group>
      ))}
    </>
  );
}
