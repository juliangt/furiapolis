import { useEffect } from 'react';
import { gameEvents } from '@/core/events';

/**
 * Desynchronization death flow (SPEC 05 §1.3, issue #6 part 7).
 *
 * On `harmony:desynced` (fired ONCE by `harmonyStore` on the 0-crossing —
 * the `desynced` latch blocks re-emission until the restore clears it) the
 * system emits `player:died`, routing death through the SAME respawn
 * pipeline a kill volume uses (RF-004): the `Player` respawn state machine
 * pins the controller `dead` for the disarm window (`HARMONY_CONFIG.
 * deathEffectS` = 1.2 s for the desync cause, `RESPAWN_CONFIG.deadDuration`
 * for falls), then teleports to the last checkpoint snapshot (station
 * position + configured offset) and `checkpointStore.applyForRespawn`
 * restores Stability to 100, tool slots and puzzle flags from the snapshot.
 * Balance decisions are NOT part of the snapshot (RF-044: irreversible).
 *
 * The "desarme armónico" effect still runs for the disarm window through its
 * independent subscribers: the visual spike (vignette + aberration) lives in
 * `PostFX`'s harmony driver and the audio sting + heartbeat stop live in
 * `core/audio` hooks — decoupled layers, no cross-imports.
 *
 * Enemy re-init hook (E09): when enemies exist, reset their FSMs/agro here —
 * right before emitting `player:died` — so the room state matches the
 * checkpoint the player respawns at. Nothing to reset yet.
 */
export function HarmonyDeathSystem() {
  useEffect(
    () =>
      gameEvents.on('harmony:desynced', () => {
        gameEvents.emit('player:died', { sourceId: 'harmony-desync' });
      }),
    [],
  );

  return null;
}
