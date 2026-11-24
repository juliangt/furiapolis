import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { bandColor } from '@/core/config';
import { useSaveStore } from '@/core/store';
import { gameEvents } from '@/core/events';
import { audioEngine } from '@/core/audio';
import {
  getFrequencyNode,
  setReceiverBusy,
  setReceiverCurrentEffect,
} from '@/entities';
import { KinematicCarrier } from '@/entities/KinematicCarrier';
import { LEVEL_02_PISTONS } from './level-02.data';
import { useBalanceScaledParams } from '../balanceParams';

/**
 * PUZ-02-A — alternating piston climb, the schoolhouse of Invert Phase (SPEC 09
 * N2, E10 part 2). Composed by `Level02.tsx`; all constants live in
 * `LEVEL_02_PISTONS` (level-02.data.ts). Same puzzle-layer-over-carriers shape
 * as PUZ-01-B's `RotatingPitPlatforms` (no private platform system): each
 * piston is a vertical `KinematicCarrier` (`axis: 'y'`, ping-pong with dwell);
 * this component only owns the puzzle layer:
 *
 * - PHASE GATING: both carriers mount parked (`active={false}`) at their rest
 *   extremes — piston 1 at LOW (deck top 1.0, boardable from the west ground
 *   band) and piston 2 at MID (deck top 3.55, the hand-off height). Each frame
 *   the receiver's runtime effect is read: direction +1 (NORMAL injection) opens
 *   piston 1's gate; direction −1 (INVERTED injection — RF-013 negates the
 *   tabled direction) opens BOTH gates and marks the puzzle solved. The
 *   receiver frees after every accepted injection, so a mis-phased start is
 *   self-correcting (re-inject the other phase from where you stand) and no
 *   phase reaches the summit except the inverted one (see the data-file math).
 * - CARRY/JUMP: entirely the generic system (`offerCarrierRide`, SPEC 13 §5
 *   band + inherited velocity on jump).
 * - READABLE RHYTHM: live pistons cycle LOW↔MID / MID↔HIGH with a visible
 *   ease and a procedural mechanical tick on EVERY extreme arrival (rising
 *   clank vs falling clank, Web Audio mechanics bus — catalog-free per SPEC
 *   12's declarative ToneSpec path), so the rhythm reads in-scene before the
 *   first injection.
 * - RESET (RF-087): on `player:fell` / `harmony:desynced` with the puzzle
 *   UNSOLVED, carriers remount (key bump) at their rest extremes with the
 *   gates closed and the receiver cleared — a fall never corrupts state, it
 *   just resets the climb. A SOLVED puzzle ignores resets (latch persists in
 *   the save) and restores both gates open on mount.
 *
 * No per-frame React state: gate latches are one-shot mirrors, all motion
 * lives inside the carriers / ref mutations in `useFrame` (rule 1).
 */

interface PistonDressingProps {
  size: readonly number[];
  shaftLength: number;
  live: boolean;
  receiverId: string;
}

/** Deck dressing riding INSIDE the carrier body (deck + accent + shaft). */
function PistonDressing({ size, shaftLength, live, receiverId }: PistonDressingProps) {
  const accent = bandColor('media');
  const ringRef = useRef<Group>(null);

  // Injection-in-flight ring (render-clock ambient, same exclusion as PUZ-01-B).
  useFrame(() => {
    const ring = ringRef.current;
    if (!ring) return;
    const active = !!getFrequencyNode(receiverId)?.currentEffect;
    ring.visible = active;
    if (active) ring.scale.setScalar(1 + 0.18 * Math.sin(performance.now() * 0.008));
  });

  return (
    <group>
      {/* Deck (KinematicCarrier's CuboidCollider comes from `size`). */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[size[0], size[1], size[2]]} />
        <meshStandardMaterial color="#4a5568" roughness={0.6} metalness={0.4} />
      </mesh>
      {/* MEDIA accent strips on the ±x faces (bright while this piston is the
          live one, dim while parked — which piston answers reads at a glance). */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (size[0] / 2 + 0.02), 0, 0]} rotation-y={side * Math.PI / 2}>
          <planeGeometry args={[size[2] * 0.8, 0.22]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={live ? 1.1 : 0.3}
          />
        </mesh>
      ))}
      {/* Piston shaft hanging under the deck (visual only, no collider). */}
      <mesh position={[0, -size[1] / 2 - shaftLength / 2, 0]} castShadow>
        <cylinderGeometry args={[0.45, 0.45, shaftLength, 12]} />
        <meshStandardMaterial color="#5a4632" roughness={0.7} metalness={0.5} />
      </mesh>
      {/* Pulsing band ring while an injection is in flight. */}
      <group ref={ringRef} visible={false} rotation-x={Math.PI / 2} position={[0, size[1] / 2 + 0.03, 0]}>
        <mesh>
          <torusGeometry args={[size[0] * 0.425, 0.05, 8, 32]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.4} />
        </mesh>
      </group>
    </group>
  );
}

// --- Procedural mechanical ticks (catalog-free ToneSpecs, SPEC 12 path) -----

/** Rising arrival: two metallic partials with an upward glide (clank up). */
const PISTON_TICK_UP = {
  voices: [
    { type: 'square' as const, freqHz: 210, glideToHz: 280, gain: 0.5 },
    { type: 'sine' as const, freqHz: 520, gain: 0.3 },
  ],
  durationS: 0.16,
  attackS: 0.005,
  releaseS: 0.1,
  filterHz: 1400,
  gain: 0.5,
};

/** Falling arrival: darker, downward glide (clank down). */
const PISTON_TICK_DOWN = {
  voices: [
    { type: 'square' as const, freqHz: 260, glideToHz: 170, gain: 0.5 },
    { type: 'sine' as const, freqHz: 420, gain: 0.3 },
  ],
  durationS: 0.18,
  attackS: 0.005,
  releaseS: 0.12,
  filterHz: 1100,
  gain: 0.5,
};

/** Clutch engage when a gate latches (short bright double-partial). */
const PISTON_CLUTCH = {
  voices: [
    { type: 'sawtooth' as const, freqHz: 330, gain: 0.4 },
    { type: 'sine' as const, freqHz: 660, gain: 0.35 },
  ],
  durationS: 0.24,
  attackS: 0.004,
  releaseS: 0.16,
  filterHz: 2200,
  gain: 0.55,
};

export function PistonClimb() {
  const { puzzleId, receiverId, size, cruiseSpeed, accel, dwellS, shaftLength, pistons } =
    LEVEL_02_PISTONS;
  // La Balanza scales (SPEC 05 §4.2): speed × carrier-cycle, dwell × window.
  const scales = useBalanceScaledParams(2);
  const scaledSpeed = cruiseSpeed * scales.carrierSpeed;
  const scaledDwellS = dwellS * scales.timedWindow;
  // One-shot gate mirrors (render mirror of the latches below).
  const [gateFlags, setGateFlags] = useState<boolean[]>(() => pistons.map(() => false));
  // Reset epoch: bumping the key remounts the carriers at their rest extremes
  // with fresh cycles (death reset of an unsolved puzzle).
  const [resetEpoch, setResetEpoch] = useState(0);
  const solvedRef = useRef(false);
  // Ref mirror of the gates so the frame loop reads/writes without stale
  // closures (the state array above is only for the render).
  const gatesRef = useRef<boolean[]>(pistons.map(() => false));
  // Deck Y mirror per piston (dev telemetry bridge).
  const yRefs = useRef<number[]>(pistons.map((p) => p.origin[1]));

  const pushGates = useCallback(() => setGateFlags([...gatesRef.current]), []);

  // Restore the persistent latch on mount: a solved PUZ-02-A comes back with
  // both pistons cycling (the climb stays repeatable after the summit).
  useEffect(() => {
    if (useSaveStore.getState().puzzlesSolved.includes(puzzleId)) {
      solvedRef.current = true;
      gatesRef.current = pistons.map(() => true);
      pushGates();
    }
  }, [puzzleId, pistons, pushGates]);

  // Death/respawn reset (RF-087): an UNSOLVED puzzle closes the gates, clears
  // the receiver and remounts the carriers at rest; a SOLVED one ignores
  // resets (the latch lives in the save store, never corrupted by falls).
  useEffect(() => {
    const resetUnsolved = () => {
      if (useSaveStore.getState().puzzlesSolved.includes(puzzleId)) return;
      solvedRef.current = false;
      gatesRef.current = pistons.map(() => false);
      setReceiverCurrentEffect(receiverId, null);
      setReceiverBusy(receiverId, false);
      setResetEpoch((epoch) => epoch + 1);
      pushGates();
    };
    const offFall = gameEvents.on('player:fell', resetUnsolved);
    const offDesync = gameEvents.on('harmony:desynced', resetUnsolved);
    return () => {
      offFall();
      offDesync();
    };
  }, [pistons, puzzleId, pushGates, receiverId]);

  useFrame(() => {
    // Receiver read: latch gates off the delivered effect's direction. The
    // effect is consumed immediately (receiver freed) so the player can
    // re-inject the other phase from wherever they stand.
    const effect = getFrequencyNode(receiverId)?.currentEffect ?? null;
    if (!effect) return;
    if (!solvedRef.current) {
      const direction = effect.direction ?? 1;
      if (direction === 1) {
        // NORMAL phase: the LOWER piston answers (LOW↔MID shuttle).
        if (!gatesRef.current[0]) {
          gatesRef.current[0] = true;
          audioEngine.playTone(PISTON_CLUTCH, 'mechanics');
        }
      } else {
        // INVERTED phase: the upper piston answers — the schoolhouse lesson.
        // Both gates open and the puzzle latches as solved (RF-087).
        if (!gatesRef.current[1]) {
          gatesRef.current[0] = true;
          gatesRef.current[1] = true;
          solvedRef.current = true;
          useSaveStore.getState().markPuzzleSolved(puzzleId);
          audioEngine.playTone(PISTON_CLUTCH, 'mechanics');
          console.info(`[level-02] ${puzzleId}: inverted phase accepted — pistons aligned to the summit`);
        }
      }
      pushGates();
    }
    setReceiverCurrentEffect(receiverId, null);
    setReceiverBusy(receiverId, false);
  });

  return (
    <>
      {pistons.map((piston, i) => (
        <KinematicCarrier
          key={`${piston.key}-${resetEpoch}`}
          id={piston.carrierId}
          axis="y"
          origin={piston.origin}
          target={piston.target}
          size={size}
          cruiseSpeed={scaledSpeed}
          accel={accel}
          dwellS={scaledDwellS}
          initialDirection={1}
          active={gateFlags[i]}
          onArrive={(extreme) => {
            // Readable + audible rhythm: every extreme snap plays its clank
            // (rising vs falling) — the cycle reads before the first ride.
            audioEngine.playTone(extreme === 'target' ? PISTON_TICK_UP : PISTON_TICK_DOWN, 'mechanics');
          }}
          onCycleTick={(state) => {
            yRefs.current[i] = state.position;
          }}
        >
          <PistonDressing
            size={size}
            shaftLength={shaftLength}
            live={gateFlags[i]}
            receiverId={receiverId}
          />
        </KinematicCarrier>
      ))}

      {/* Dev-only telemetry for headless verification: piston deck heights. */}
      <DevTelemetry puzzleId={puzzleId} pistons={pistons} gates={gateFlags} yRefs={yRefs} />
    </>
  );
}

/**
 * DEV-only telemetry component (stripped in production builds): mirrors the
 * piston gates/deck heights into `window.__pistonClimb` once per frame.
 * Renders null; the frame work is gated by `import.meta.env.DEV`.
 */
function DevTelemetry({
  puzzleId,
  pistons,
  gates,
  yRefs,
}: {
  puzzleId: string;
  pistons: typeof LEVEL_02_PISTONS.pistons;
  gates: boolean[];
  yRefs: RefObject<number[]>;
}) {
  useFrame(() => {
    if (!import.meta.env.DEV) return;
    const bridge = window as unknown as Record<string, unknown>;
    bridge.__pistonClimb = {
      puzzleId,
      solved: useSaveStore.getState().puzzlesSolved.includes(puzzleId),
      pistons: pistons.map((piston, i) => ({
        key: piston.key,
        y: +(yRefs.current?.[i] ?? piston.origin[1]).toFixed(3),
        active: gates[i],
      })),
    };
  });
  return null;
}
