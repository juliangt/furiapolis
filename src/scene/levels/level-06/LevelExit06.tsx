import { useEffect, useRef } from 'react';
import { getNextLevelId } from '@/core/config';
import { gameEvents } from '@/core/events';
import { LEVEL_06 } from './level-06.data';

/**
 * LEVEL EXIT (SPEC 09 §N6 "Salida: Válvula #6", E14 part 5): the decision
 * 6 confirmation IS the level completion — Válvula #6 (armed by the
 * PUZ-06-C dual-gate latch) opens the Balance overlay; the confirmed
 * decision emits `balance:decision-confirmed` (index 6), and THIS
 * component translates it into `level:completed { levelId: 'level-06',
 * nextLevelId }` — one-shot per session (same contract as N1's funicular /
 * N2's master valve). `nextLevelId` is null while level-06 is the last
 * manifest level (N7 Barolo-Rotwang pending): CampaignScene stays put and
 * the end-of-demo overlay waits for the decision.
 */
export function LevelExit06() {
  const emittedRef = useRef(false);
  useEffect(() => {
    return gameEvents.on('balance:decision-confirmed', ({ index }) => {
      if (index !== 6 || emittedRef.current) return;
      emittedRef.current = true;
      gameEvents.emit('level:completed', {
        levelId: LEVEL_06.id,
        nextLevelId: getNextLevelId(LEVEL_06.id),
      });
      console.info('[level-06] decision 6 confirmed — level:completed emitted');
    });
  }, []);
  return null;
}
