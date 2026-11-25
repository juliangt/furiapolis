import { getNextLevelId } from '@/core/config';
import { gameEvents } from '@/core/events';

/**
 * LEVEL EXIT seam (SPEC 09 §N3–N7 "Salida: Válvula #n"): for levels whose
 * exit IS the Balance valve, the confirmed decision IS the level completion.
 * The `BalanceValve` console opens the 2-step overlay; `confirmDecision`
 * emits `balance:decision-confirmed` (1-based index n), and this seam
 * translates it into `level:completed { levelId, nextLevelId }` — one-shot
 * per session (same contract as N1's funicular ride / N2's master valve
 * disarm).
 *
 * `nextLevelId` is null while the level is the last manifest level:
 * CampaignScene stays put and the end-of-demo overlay waits on the same
 * event.
 *
 * Headless-testable: callers attach exactly like the other core seams
 * (`attachSavePersistence` & co) and drive the real bus events; the
 * per-level `LevelExitNN` components mount/unmount the returned
 * unsubscribe in a `useEffect`.
 */
export function attachLevelExit(levelId: string, decisionNumber: number): () => void {
  let emitted = false;
  return gameEvents.on('balance:decision-confirmed', ({ index }) => {
    if (index !== decisionNumber || emitted) return;
    emitted = true;
    gameEvents.emit('level:completed', {
      levelId,
      nextLevelId: getNextLevelId(levelId),
    });
    console.info(
      `[${levelId}] decision ${decisionNumber} confirmed — level:completed emitted`,
    );
  });
}
