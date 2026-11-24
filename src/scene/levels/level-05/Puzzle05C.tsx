import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BlenderAsset } from '@/assets-pipeline';
import { gameEvents } from '@/core/events';
import { FrequencyNode, TriggerVolume } from '@/entities';
import { getFrequencyNode, setReceiverBusy, setReceiverCurrentEffect } from '@/entities';
import { useSaveStore } from '@/core/store';
import { MovingPlatform } from '@/scene/MovingPlatform';
import { LEVEL_05_NODES, LEVEL_05_TRAM, LEVEL_05_TRAM_ARRIVAL } from './level-05.data';

/**
 * PUZ-05-C — "sincronizar el desembarco del tranvía aéreo" (SPEC 09 §N5, E13
 * part 6 / issue #14). The aerial tram is the avenue's ALTERNATIVE route: a
 * ride carrier (N1 funicular convention, `KinematicCarrier` via the reusable
 * `MovingPlatform`) crossing 102 m of rail at deck height 4.1 from the west
 * boarding dock to the PROP-N5-04 station platform — over every watcher cone
 * and reflector beam. All constants live in `LEVEL_05_TRAM`.
 *
 * - SYNC (RF-016, PUZ-03-A convention): the cycle runs at full speed until an
 *   accepted MEDIA injection into `rx.n5.tranvia` (the dock receiver) LATCHES
 *   the puzzle — the effect stays applied, the receiver pins busy and the
 *   cycle runs synchronized (60 %) forever: the slow ride and the long dwell
 *   make stepping off the cabin REAR onto the station platform stable.
 * - RIDE SOLVE: arriving on the station deck by tram (`tv.n5.desembarco`
 *   trigger) latches too — the ride itself is honored (PUZ-03-C convention).
 * - PERSISTENCE (RF-087): on mount a solved puzzle re-applies the effect
 *   immediately — the tram rides slow with NO re-injection after death or a
 *   session reload.
 *
 * The PROP-N5-03 cabin mesh mounts INSIDE the carrier (children forwarding —
 * walk-through visual; the carrier deck is the only collision, RF-131).
 *
 * Zero React state (rule 1): refs synced from the save store (rare changes).
 * Dev bridge (DEV only): `__puz05c()` → latched / receiver effect present /
 * carrier telemetry mirror.
 */

/** Latched receiver effect (presence alone drives the governance factor). */
const LATCHED_EFFECT = { speedScale: 1 };

export function Puzzle05C() {
  const { receiverId, puzzleId, carrierId, emitterId } = LEVEL_05_TRAM;
  // RF-087 restore computed OUTSIDE refs (react-hooks/refs discipline).
  const initialSolved = useSaveStore.getState().puzzlesSolved.includes(puzzleId);
  // Ensures the latch write happens once per solved-transition, not per frame.
  const latchedRef = useRef(initialSolved);
  // Dev telemetry mirror (mutated in place, read via __puz05c).
  const debugRef = useRef({ latched: initialSolved, governed: false });

  // Sync + restore a solved latch on mount (RF-087).
  useEffect(() => {
    if (initialSolved && !latchedRef.current) {
      latchedRef.current = true;
      setReceiverCurrentEffect(receiverId, LATCHED_EFFECT);
      setReceiverBusy(receiverId, true);
    }
  }, [initialSolved, receiverId]);

  // Solve path 1: an accepted injection into the tram receiver latches.
  useEffect(() => {
    return gameEvents.on('frequency:injected', ({ nodeId, accepted }) => {
      if (nodeId !== receiverId || !accepted) return;
      useSaveStore.getState().markPuzzleSolved(puzzleId);
    });
  }, [receiverId, puzzleId]);

  // Solve path 2: stepping onto the station deck (the disembark) latches.
  useEffect(() => {
    return gameEvents.on('trigger:entered', ({ id }) => {
      if (id !== LEVEL_05_TRAM_ARRIVAL.id) return;
      useSaveStore.getState().markPuzzleSolved(puzzleId);
    });
  }, [puzzleId]);

  // Latched state keeps the effect + busy pin alive (frame guard, GondolaPuzzle pattern).
  useFrame(() => {
    const solved = useSaveStore.getState().puzzlesSolved.includes(puzzleId);
    if (solved && !latchedRef.current) {
      latchedRef.current = true;
      setReceiverCurrentEffect(receiverId, LATCHED_EFFECT);
      setReceiverBusy(receiverId, true);
    }
    debugRef.current.latched = solved;
    debugRef.current.governed =
      solved || !!getFrequencyNode(receiverId)?.currentEffect;
  });

  if (import.meta.env.DEV) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {
      const bridge = globalThis as unknown as Record<string, unknown>;
      bridge.__puz05c = () => ({ ...debugRef.current, carrierId, emitterId });
      return () => {
        delete bridge.__puz05c;
      };
    }, [carrierId, emitterId]);
  }

  return (
    <>
      {/* The tram itself: linear X carrier, west dock ↔ station, decks flush;
          the PROP-N5-03 cabin rides inside (visual only, RF-131). The rear of
          the cabin (west face) opens over the station deck at extreme B. */}
      <MovingPlatform
        config={{
          id: carrierId,
          mode: 'linear',
          axis: 'x',
          origin: LEVEL_05_TRAM.origin,
          target: LEVEL_05_TRAM.target,
          size: LEVEL_05_TRAM.size,
          cruiseSpeed: LEVEL_05_TRAM.cruiseSpeed,
          accel: LEVEL_05_TRAM.accel,
          dwellS: LEVEL_05_TRAM.dwellS,
          initialDirection: LEVEL_05_TRAM.initialDirection,
        }}
        frequency={{ receiverId, slowSpeedScale: LEVEL_05_TRAM.slowSpeedScale }}
      >
        <group position={[0, LEVEL_05_TRAM.size[1] / 2, 0]}>
          <BlenderAsset asset="prop.n5.tram" />
        </group>
      </MovingPlatform>

      {/* Governance pair, mounted ON the west boarding dock (deck top 4.1).
          Filtered out of the validator mirror list — the reflector receivers
          mount through the ShadowCasters, this puzzle mounts its own pair. */}
      {LEVEL_05_NODES.filter(
        (node) => node.id === emitterId || node.id === receiverId,
      ).map((props) => (
        <FrequencyNode key={props.id} {...props} />
      ))}

      {/* Disembark trigger over the station deck surface. */}
      <TriggerVolume {...LEVEL_05_TRAM_ARRIVAL} />
    </>
  );
}
