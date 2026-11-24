import { useEffect, useRef, useState } from 'react';
import { audioEngine } from '@/core/audio';
import { gameEvents } from '@/core/events';
import { useSaveStore } from '@/core/store';
import { KinematicCarrier } from '@/entities';
import { useBalanceScaledParams } from '../balanceParams';
import { LEVEL_03_HOPS, type HopShuttleConfig } from './level-03.data';

/**
 * PUZ-03-C — the timing-hop lane over the north river (SPEC 09 §N3, E11 part
 * 7 / issue #12). Composed by `Level03`; all constants live in `LEVEL_03_HOPS`
 * and the fairness math in `core/systems/timingJumps.ts` (tested).
 *
 * - GATE: the shuttles run only once `PUZ-03-B` is solved (its released
 *   container 2 is the lane's takeoff). Unsolved → parked at the near extreme
 *   (`active` false, mount pose frozen). The gate re-reads the save registry
 *   (RF-087: a save with PUZ-03-B solved starts the lane immediately; a live
 *   crane latch flips it mid-session — a rare event, so React state is fine
 *   here; the frame loop never touches it, rule 1).
 * - BALANCE (SPEC 05 §4.2): shuttle cruise × `useBalanceScaledParams(3)
 *   .carrierSpeed` — the `platform-cycle` matrix entry (cristal 1.15× /
 *   hierro 0.85×) demonstrably re-times the rhythm; the `timingJumps` tests
 *   prove every window stays ≥ 0.25 s at both extremes.
 * - LEGIBILITY: each extreme snap plays a mechanical tick (rising toward the
 *   quay, falling back — the rhythm reads before the first hop, same school
 *   as PUZ-02-A's pistons) and the carrier's gold strip marks the rideable
 *   deck. The dwell (0.6 s) pads every window.
 * - SOLVE: `tv.n3.salto` (mounted by `Level03`) fires `trigger:entered` on
 *   the north quay landing window → `markPuzzleSolved('PUZ-03-C')` (RF-087,
 *   store dedupes). Falls mid-lane hit the river kill volume → checkpoint
 *   respawn; the lane is stateless, so a retry is identical (no soft-lock).
 */
export function TimingHops() {
  // One-shot mount decision + rare gate flips (never per-frame, rule 1).
  const [gateOpen, setGateOpen] = useState(() =>
    useSaveStore.getState().puzzlesSolved.includes(LEVEL_03_HOPS.gateFlag),
  );
  // Balanza `platform-cycle` consumer scale (the only matrix entry the spec
  // binds to this puzzle: "la Balanza modifica la velocidad").
  const scales = useBalanceScaledParams(3);

  useEffect(() => {
    const sync = () => {
      if (useSaveStore.getState().puzzlesSolved.includes(LEVEL_03_HOPS.gateFlag)) {
        setGateOpen(true);
      }
    };
    sync();
    return useSaveStore.subscribe(sync);
  }, []);

  // Solve latch: landing-window trigger → puzzle solved (store dedupes).
  const solvedRef = useRef(false);
  useEffect(() => {
    const off = gameEvents.on('trigger:entered', ({ id }) => {
      if (id !== LEVEL_03_HOPS.solveTrigger.id) return;
      if (solvedRef.current) return;
      solvedRef.current = true;
      useSaveStore.getState().markPuzzleSolved(LEVEL_03_HOPS.puzzleId);
      audioEngine.playTone(HOP_LAND, 'mechanics');
      console.info(`[level-03] ${LEVEL_03_HOPS.puzzleId}: landing window reached — north route open`);
    });
    return off;
  }, []);

  return (
    <>
      {LEVEL_03_HOPS.shuttles.map((shuttle: HopShuttleConfig) => (
        <KinematicCarrier
          key={shuttle.carrierId}
          id={shuttle.carrierId}
          axis="z"
          origin={shuttle.nearCenter}
          target={shuttle.farCenter}
          size={shuttle.size}
          cruiseSpeed={shuttle.cruiseSpeed * scales.carrierSpeed}
          accel={shuttle.accel}
          dwellS={shuttle.dwellS}
          initialDirection={shuttle.initialDirection}
          active={gateOpen}
          rideMarginXZ={[0.4, 0.4]}
          color="#8a94a8"
          onArrive={(extreme) => {
            // Audible rhythm: rising clank toward the quay, falling back.
            audioEngine.playTone(extreme === 'target' ? HOP_TICK_UP : HOP_TICK_DOWN, 'mechanics');
          }}
        />
      ))}
    </>
  );
}

// --- Procedural rhythm ticks (catalog-free ToneSpecs, SPEC 12 path) ---------

/** Rising arrival: bright two-partial clank (toward the quay). */
const HOP_TICK_UP = {
  voices: [
    { type: 'square' as const, freqHz: 230, glideToHz: 310, gain: 0.45 },
    { type: 'sine' as const, freqHz: 560, gain: 0.25 },
  ],
  durationS: 0.14,
  attackS: 0.005,
  releaseS: 0.09,
  filterHz: 1500,
  gain: 0.45,
};

/** Falling arrival: darker downward clank (back toward the island). */
const HOP_TICK_DOWN = {
  voices: [
    { type: 'square' as const, freqHz: 280, glideToHz: 180, gain: 0.45 },
    { type: 'sine' as const, freqHz: 440, gain: 0.25 },
  ],
  durationS: 0.16,
  attackS: 0.005,
  releaseS: 0.1,
  filterHz: 1100,
  gain: 0.45,
};

/** Landing-window stinger (PUZ-03-C solve). */
const HOP_LAND = {
  voices: [
    { type: 'sawtooth' as const, freqHz: 330, gain: 0.4 },
    { type: 'sine' as const, freqHz: 660, gain: 0.2 },
  ],
  durationS: 0.3,
  attackS: 0.01,
  releaseS: 0.2,
  filterHz: 1800,
  gain: 0.5,
};
