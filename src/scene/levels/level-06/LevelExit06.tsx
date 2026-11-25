import { useEffect } from 'react';
import { LEVEL_06 } from './level-06.data';
import { attachLevelExit } from '../levelExit';

/**
 * LEVEL EXIT (SPEC 09 §N6 "Salida: Válvula #6", E14 part 5): the decision
 * 6 confirmation IS the level completion — Válvula #6 (armed by the
 * PUZ-06-C dual-gate latch) opens the Balance overlay; the confirmed
 * decision emits `balance:decision-confirmed` (index 6), and THIS
 * component translates it into `level:completed { levelId: 'level-06',
 * nextLevelId }` — one-shot per session (same contract as N1–N5; the
 * translation itself lives in the shared `attachLevelExit` seam).
 * `nextLevelId` is null while level-06 is the last manifest level (N7
 * pending): CampaignScene stays put and the end-of-demo overlay waits for
 * the decision.
 */
export function LevelExit06() {
  useEffect(() => attachLevelExit(LEVEL_06.id, 6), []);
  return null;
}
