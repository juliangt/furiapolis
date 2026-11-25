import { useEffect, useRef } from 'react';
import { getNextLevelId } from '@/core/config';
import { gameEvents } from '@/core/events';
import { LEVEL_07 } from './level-07.data';

/**
 * LEVEL EXIT (SPEC 09 §N7 "Salida: Válvula #7", E15 part 6): the decision 7
 * confirmation IS the level completion — Válvula #7 (armed by the PUZ-07-D
 * 3-step disconnection latch) opens the Balance overlay; the confirmed
 * decision emits `balance:decision-confirmed` (index 7), and THIS component
 * translates it into `level:completed { levelId: 'level-07', nextLevelId }`
 * — one-shot per session (same contract as N1–N6). `nextLevelId` is null
 * while level-07 is the last manifest level (N8 Babel pending):
 * CampaignScene stays put and the end-of-demo overlay waits for the
 * decision.
 */
export function LevelExit07() {
  const emittedRef = useRef(false);
  useEffect(() => {
    return gameEvents.on('balance:decision-confirmed', ({ index }) => {
      if (index !== 7 || emittedRef.current) return;
      emittedRef.current = true;
      gameEvents.emit('level:completed', {
        levelId: LEVEL_07.id,
        nextLevelId: getNextLevelId(LEVEL_07.id),
      });
      console.info('[level-07] decision 7 confirmed — level:completed emitted');
    });
  }, []);
  return null;
}
