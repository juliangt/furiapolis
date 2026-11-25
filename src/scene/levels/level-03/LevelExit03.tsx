import { useEffect } from 'react';
import { LEVEL_03 } from './level-03.data';
import { attachLevelExit } from '../levelExit';

/**
 * LEVEL EXIT (SPEC 09 §N3 "Salida: Válvula #3"): the decision 3
 * confirmation IS the level completion — Válvula #3 (armed by the PUZ-03-D
 * hound-diversion latch) opens the Balance overlay; the confirmed decision
 * emits `balance:decision-confirmed` (index 3), and THIS component
 * translates it into `level:completed { levelId: 'level-03', nextLevelId }`
 * — one-shot per session (issue #66; same contract as N1's funicular /
 * N2's master valve).
 */
export function LevelExit03() {
  useEffect(() => attachLevelExit(LEVEL_03.id, 3), []);
  return null;
}
