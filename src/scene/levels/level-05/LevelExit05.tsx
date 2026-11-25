import { useEffect } from 'react';
import { LEVEL_05 } from './level-05.data';
import { attachLevelExit } from '../levelExit';

/**
 * LEVEL EXIT (SPEC 09 §N5 "Salida: Válvula #5"): the decision 5
 * confirmation IS the level completion — Válvula #5 (armed by the PUZ-05-C
 * tram-ride latch) opens the Balance overlay; the confirmed decision emits
 * `balance:decision-confirmed` (index 5), and THIS component translates it
 * into `level:completed { levelId: 'level-05', nextLevelId }` — one-shot
 * per session (issue #66; same contract as N1's funicular / N2's master
 * valve).
 */
export function LevelExit05() {
  useEffect(() => attachLevelExit(LEVEL_05.id, 5), []);
  return null;
}
