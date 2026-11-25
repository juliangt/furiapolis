import { useMemo } from 'react';
import { balanceEffectsForLevel } from '@/core/systems/balance';
import { garrisonTurretCount, garrisonWatcherCount } from '@/core/systems';
import { DetectionOccluder, SearchlightTurret, WatcherAutomaton } from '@/entities';
import { useBalanceStore } from '@/core/store';
import {
  LEVEL_06_FOCI,
  LEVEL_06_OCCLUDERS,
  LEVEL_06_TURRET,
  LEVEL_06_WATCHER_ROUTES,
} from './level-06.data';

/**
 * N6 GARRISON (SPEC 07 §5/§9, SPEC 09 §N6 "Vigía ×2, Torreta ×1"; E14 part
 * 5 / issue #15): the gentle pacing garrison. Decision 5 — the Válvula #5
 * the player took to ENTER N6 — rounds both counts (Garrison05 convention):
 * watcher-patrols ×0.75/×1.25 with the §5 rounding (floor/ceil, min 1,
 * clamped to the 2 routes) and turrets −1/+1 clamped to the single mount.
 * Cristal thins the garrison to 2 watchers + no turret; hierro keeps the
 * full 2+1 (the spec counts ARE the level's maxima).
 *
 * The two static lane foci (`LEVEL_06_FOCI`) feed detection condition 3 —
 * the patrol lanes are lit, the puzzle areas stay dark (see the level-data
 * header: enemies are PACING, not the challenge).
 */
export function Garrison06() {
  const decisions = useBalanceStore((state) => state.decisions);
  // N6 is levelIndex 6 (0-based manifest slot 5): the decision taken at the
  // end of N5 — Válvula #5, `decisionIndex: 4` (1-based decision 5) — shapes
  // it (`balanceEffectsForLevel` slot = levelIndex − 2).
  const effects = useMemo(() => balanceEffectsForLevel(decisions, 6), [decisions]);
  const watcherCount = useMemo(
    () => garrisonWatcherCount(LEVEL_06_WATCHER_ROUTES.length, effects['watcher-patrols']),
    [effects],
  );
  const turretCount = useMemo(
    () => garrisonTurretCount(1, effects.turrets, 1),
    [effects],
  );

  return (
    <>
      {/* Patrol lanes: cristal floor(2·0.75)=1, neutral/hierro 2 (the §5
          rounding; the base counts are the level's maxima). */}
      {LEVEL_06_WATCHER_ROUTES.slice(0, watcherCount).map((route) => (
        <WatcherAutomaton key={route.id} id={route.id} route={route} foci={LEVEL_06_FOCI} />
      ))}
      {/* The single turret mount (retired under cristal). */}
      {turretCount > 0 && (
        <group>
          {/* Wall-bracket stub under the mount (fixed stand-in). */}
          <mesh
            position={[
              LEVEL_06_TURRET.position[0],
              LEVEL_06_TURRET.position[1] - 0.4,
              LEVEL_06_TURRET.position[2],
            ]}
            castShadow
          >
            <boxGeometry args={[1.2, 0.3, 1.2]} />
            <meshStandardMaterial color="#3a3f47" roughness={0.6} metalness={0.5} />
          </mesh>
          <SearchlightTurret id={LEVEL_06_TURRET.id} def={LEVEL_06_TURRET} />
        </group>
      )}
      {/* Static detection occluders (safe pockets on both lanes). */}
      {LEVEL_06_OCCLUDERS.map((def) => (
        <DetectionOccluder key={def.id} {...def} />
      ))}
    </>
  );
}
