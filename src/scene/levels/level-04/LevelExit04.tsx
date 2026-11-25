import { useEffect } from 'react';
import { LEVEL_04 } from './level-04.data';
import { attachLevelExit } from '../levelExit';

/**
 * LEVEL EXIT (SPEC 09 §N4 "Salida: Válvula #4"): the decision 4
 * confirmation IS the level completion — Válvula #4 (armed by the PUZ-04-B
 * valve-crossing latch) opens the Balance overlay; the confirmed decision
 * emits `balance:decision-confirmed` (index 4), and THIS component
 * translates it into `level:completed { levelId: 'level-04', nextLevelId }`
 * — one-shot per session (issue #66; same contract as N1's funicular /
 * N2's master valve).
 */
export function LevelExit04() {
  useEffect(() => attachLevelExit(LEVEL_04.id, 4), []);
  return null;
}
