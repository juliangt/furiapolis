import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useSaveStore } from '@/core/store';
import { gameEvents } from '@/core/events';
import { getGameDelta } from '@/core/time';
import { getFrequencyNode, setReceiverBusy, setReceiverCurrentEffect } from '@/entities';
import { LEVEL_03_GONDOLA } from './level-03.data';

/**
 * PUZ-03-A — the transbordador slowdown latch (SPEC 09 §N3, E11 part 5 /
 * issue #12). Composed by `Level03` in place of the interim
 * `GondolaEffectTimer`; all constants live in `LEVEL_03_GONDOLA`.
 *
 * Rules:
 * - UNSOLVED: the interim contract stays — an injected MEDIA effect on
 *   `rx.n3.barquilla` governs the gondola at 25 % for a 5 s hold window,
 *   then the receiver frees so the injection can be repeated (the crossing
 *   is already fully playable before the puzzle layer exists).
 * - SOLVE: an accepted injection into `rx.n3.barquilla` LATCHES the puzzle
 *   (`markPuzzleSolved('PUZ-03-A')`): the effect stays applied, the receiver
 *   pins busy (powered legibility — the ring latches solid) and the hold
 *   timer stops clearing it.
 * - PERSISTENCE (RF-087): on mount a solved puzzle re-applies the effect
 *   immediately — the gondola rides slow with NO re-injection after death,
 *   respawn or a session reload.
 *
 * Zero React state (rule 1): the solved flag lives in a ref synced from the
 * save store (changes are rare — one solve per session); the hold countdown
 * is a ref on the game clock (RF-137: freezes while paused).
 */

/** Seconds an UNSOLVED injected effect stays active before the timer clears it. */
const EFFECT_HOLD_S = 5;

/** Latched receiver effect (mirrors the node's media effect table entry). */
const LATCHED_EFFECT = { speedScale: 1 };

export function GondolaPuzzle() {
  const { receiverId, puzzleId } = LEVEL_03_GONDOLA;
  // Solved flag (ref, rule 1): synced from the save store on change.
  const solvedRef = useRef(false);
  // Interim hold countdown (game-clock seconds, ref only).
  const holdRef = useRef(0);
  // Ensures the latch write happens once per solved-transition, not per frame.
  const latchedRef = useRef(false);

  // Sync the solved flag + restore a solved latch on mount (RF-087).
  useEffect(() => {
    const sync = () => {
      solvedRef.current = useSaveStore.getState().puzzlesSolved.includes(puzzleId);
      if (solvedRef.current && !latchedRef.current) {
        latchedRef.current = true;
        setReceiverCurrentEffect(receiverId, LATCHED_EFFECT);
        setReceiverBusy(receiverId, true);
      }
    };
    sync();
    return useSaveStore.subscribe(sync);
  }, [receiverId, puzzleId]);

  // Solve path: an accepted injection into the gondola receiver latches the
  // puzzle. Event-driven (event rate, never frame rate); idempotent — the
  // store dedupes and `markPuzzleSolved` emits `puzzle:solved` once.
  useEffect(() => {
    return gameEvents.on('frequency:injected', ({ nodeId, accepted }) => {
      if (nodeId !== receiverId || !accepted) return;
      useSaveStore.getState().markPuzzleSolved(puzzleId);
    });
  }, [receiverId, puzzleId]);

  // Interim hold (UNSOLVED only): clears the injected effect after the hold
  // window so repeat injections are possible. A solved puzzle keeps the
  // effect forever (latchedRef writes once; the frame loop guards the rest).
  useFrame(() => {
    if (solvedRef.current) {
      if (!latchedRef.current) {
        latchedRef.current = true;
        setReceiverCurrentEffect(receiverId, LATCHED_EFFECT);
        setReceiverBusy(receiverId, true);
      }
      return;
    }
    const node = getFrequencyNode(receiverId);
    if (!node) return;
    const delta = getGameDelta();
    if (node.currentEffect) {
      if (holdRef.current === 0) holdRef.current = EFFECT_HOLD_S;
      holdRef.current = Math.max(0, holdRef.current - delta);
      if (holdRef.current === 0) {
        setReceiverCurrentEffect(receiverId, null);
        setReceiverBusy(receiverId, false);
      }
    } else {
      holdRef.current = 0;
    }
  });

  return null;
}
