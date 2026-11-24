import { useEffect, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, MeshStandardMaterial } from 'three';
import { bandColor, getNextLevelId } from '@/core/config';
import { useSaveStore } from '@/core/store';
import { gameEvents } from '@/core/events';
import { getGameDelta } from '@/core/time';
import { audioEngine } from '@/core/audio';
import {
  getFrequencyNode,
  setReceiverBusy,
  setReceiverCurrentEffect,
} from '@/entities';
import { LEVEL_02, LEVEL_02_VALVE } from './level-02.data';
import { MasterValveRuntime } from './masterValveRuntime';
import { useBalanceScaledParams } from '../balanceParams';

/**
 * PUZ-02-C — master valve with a 90 s in-scene timer (SPEC 09 §N2, E10 part
 * 4). Composed by `Level02.tsx`; all constants live in `LEVEL_02_VALVE`
 * (level-02.data.ts); the PURE model lives in `core/systems/timer.ts` and the
 * state machine in `masterValveRuntime.ts` (both unit-tested). Flow: PUZ-02-B
 * solved arms the valve → stepping on the engagement PAD (west band, at the
 * climb's base) starts the 90 s cycle on the GAME CLOCK (RF-137 — pause-safe,
 * no real timers) → the player climbs and injects MEDIA 40 Hz into
 * `rx.n2.valvula` over the valve before expiry.
 *
 * - TIMER, NEVER HUD: the valve carries a mechanical governor — a flywheel
 *   that winds DOWN as the cycle drains (its spin rate maps the remaining
 *   time) plus an alarm lamp that blinks faster toward the end. All legible
 *   from the climb, the spiral's D ring and the summit; every per-frame
 *   mutation is a ref write (rule 1 — no per-frame React state).
 * - GATING: the receiver is busy-locked (SPEC 03 §7 case 2 rejection) while
 *   no cycle runs, so the puzzle cannot be solved "before engaging"; the
 *   engage happens only with the PUZ-02-B latch (the part-3 gate decision).
 * - FAILURE (legible, fair, recoverable): expiry fires an alarm chord + red
 *   flash, then resets to the checkpoint via the same `player:fell` channel
 *   the kill volumes use. The pad re-arms; the cycle state never persists
 *   (a remount or death always resets to idle — no half-run resumes, no
 *   soft-lock).
 * - BALANZA (SPEC 05 §4.2): the `timer-window` consumer scales the cycle
 *   duration (cristal ×0.9 / hierro ×1.1), read once at engage time.
 */

/** Flywheel spin rate at cycle start, rad/s (winds down to 0 at expiry). */
const FLYWHEEL_OMEGA = 3.2;

/** Pad engagement: rising pressure-whistle (the cycle starting). */
const VALVE_ENGAGE = {
  voices: [
    { type: 'sawtooth' as const, freqHz: 180, glideToHz: 420, gain: 0.4 },
    { type: 'sine' as const, freqHz: 90, gain: 0.35 },
  ],
  durationS: 0.5,
  attackS: 0.02,
  releaseS: 0.35,
  filterHz: 1200,
  gain: 0.55,
};

/** Expiry: dissonant alarm burst (the estallido siren, mechanics bus). */
const VALVE_ALARM = {
  voices: [
    { type: 'square' as const, freqHz: 392, gain: 0.35 },
    { type: 'square' as const, freqHz: 466, gain: 0.3 },
    { type: 'sawtooth' as const, freqHz: 98, gain: 0.4 },
  ],
  durationS: 0.9,
  attackS: 0.01,
  releaseS: 0.6,
  filterHz: 1800,
  gain: 0.6,
};

/** Disarm solve chord (bright resolution, mechanics bus). */
const VALVE_SOLVE = {
  voices: [
    { type: 'sine' as const, freqHz: 330, gain: 0.4 },
    { type: 'sine' as const, freqHz: 440, gain: 0.35 },
    { type: 'sine' as const, freqHz: 660, gain: 0.3 },
  ],
  durationS: 0.7,
  attackS: 0.01,
  releaseS: 0.55,
  filterHz: 2600,
  gain: 0.55,
};

/** Per-frame lamp state (kept across frames to avoid material churn). */
const LAMP_IDLE = { color: '#7a1414', emissive: '#ff4444', intensity: 0.15 };

/**
 * Procedural valve assembly (pure dressing, no collider): dark body on the
 * summit's north edge, MEDIA accent ring, top hand-wheel and the governor —
 * flywheel + alarm lamp on the south face. Ref callbacks let the parent's
 * frame loop mutate the flywheel rotation and lamp material.
 */
function ValveDressing({
  base,
  rotationY,
  flywheelRef,
  lampRef,
  accent,
}: {
  base: readonly [number, number, number];
  rotationY: number;
  flywheelRef: (node: Group | null) => void;
  lampRef: (node: MeshStandardMaterial | null) => void;
  accent: string;
}) {
  const fx = Math.sin(rotationY);
  const fz = Math.cos(rotationY);
  // Governor anchor: on the facing face, at reading height.
  const govX = base[0] + fx * 0.72;
  const govZ = base[2] + fz * 0.72;

  return (
    <group>
      {/* Body: dark valve column + MEDIA accent ring + top flange. */}
      <mesh position={[base[0], base[1] + 0.9, base[2]]} castShadow>
        <cylinderGeometry args={[0.55, 0.7, 1.8, 12]} />
        <meshStandardMaterial color="#241812" roughness={0.85} metalness={0.4} />
      </mesh>
      <mesh position={[base[0], base[1] + 0.35, base[2]]}>
        <torusGeometry args={[0.72, 0.05, 8, 20]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.5} />
      </mesh>
      {/* Hand-wheel on top (dressing; spins with the governor while armed). */}
      <mesh position={[base[0], base[1] + 1.95, base[2]]} rotation-x={Math.PI / 2} castShadow>
        <torusGeometry args={[0.4, 0.06, 8, 24]} />
        <meshStandardMaterial color="#5a4632" roughness={0.7} metalness={0.5} />
      </mesh>

      {/* Governor: flywheel (rotation driven per frame) + alarm lamp. */}
      <group position={[govX, base[1] + 1.1, govZ]} rotation-y={rotationY}>
        <group ref={flywheelRef}>
          {/* Spoked flywheel disc, facing the player (its local +z). */}
          <mesh>
            <torusGeometry args={[0.5, 0.05, 8, 28]} />
            <meshStandardMaterial color="#8a6a3a" roughness={0.55} metalness={0.6} />
          </mesh>
          {[0, 1, 2].map((i) => (
            <mesh key={i} rotation-z={(i * Math.PI) / 3}>
              <boxGeometry args={[0.95, 0.04, 0.03]} />
              <meshStandardMaterial color="#6a5028" roughness={0.6} metalness={0.5} />
            </mesh>
          ))}
          {/* Hub pin marking the rotation (legibility while winding down). */}
          <mesh position={[0, 0.38, 0.03]}>
            <sphereGeometry args={[0.05, 8, 8]} />
            <meshStandardMaterial color="#e8d8b0" emissive="#e8d8b0" emissiveIntensity={0.4} />
          </mesh>
        </group>
        {/* Alarm lamp above the flywheel (material mutated per frame). */}
        <mesh position={[0, 0.72, 0]}>
          <sphereGeometry args={[0.1, 12, 12]} />
          <meshStandardMaterial ref={lampRef} color={LAMP_IDLE.color} emissive={LAMP_IDLE.emissive} emissiveIntensity={LAMP_IDLE.intensity} />
        </mesh>
      </group>
    </group>
  );
}

export function MasterValve() {
  const { puzzleId, gatePuzzleId, receiverId, triggerId, cycleDurationS, valveBase, rotationY } =
    LEVEL_02_VALVE;
  // La Balanza scales (SPEC 05 §4.2): the cycle duration × timer-window —
  // read at engage time, never mid-cycle.
  const scales = useBalanceScaledParams(2);
  // Ref mirror so the engage handler (registered once) reads the live scales
  // without re-subscribing; updated in an effect, never during render.
  const scalesRef = useRef(scales);
  useEffect(() => {
    scalesRef.current = scales;
  }, [scales]);

  // Puzzle-layer state machine (framework-free, unit-tested).
  const runtimeRef = useRef<MasterValveRuntime | null>(null);
  if (runtimeRef.current === null) {
    runtimeRef.current = new MasterValveRuntime();
  }
  // Visual nodes (flywheel group, lamp material) — ref-held registry the
  // frame loop mutates (rule 1: never per-frame state).
  const nodesRef = useRef<{
    flywheel: Group | null;
    lamp: MeshStandardMaterial | null;
  }>({ flywheel: null, lamp: null });
  // Accumulated flywheel angle (spins down as the cycle drains).
  const wheelAngleRef = useRef(0);

  const isGateSolved = () =>
    useSaveStore.getState().puzzlesSolved.includes(gatePuzzleId);
  const isSolved = () =>
    useSaveStore.getState().puzzlesSolved.includes(puzzleId);

  // Persistence (RF-087): a solved PUZ-02-C remounts disarmed (idle runtime).
  useEffect(() => {
    if (isSolved()) runtimeRef.current?.restoreSolved();
    // Declarative constants — run once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pad engagement + death reset. The cycle starts ONLY when the player
  // steps on the pad with the PUZ-02-B latch armed (fair start); any death
  // (player:fell / harmony:desynced) aborts an unsolved cycle — and the
  // expiry path itself funnels through the same `player:fell` emission as
  // the kill volumes (checkpoint reset, pad re-arms, no soft-lock).
  useEffect(() => {
    const onTriggerEntered = ({ id }: { id: string }) => {
      if (id !== triggerId) return;
      const rt = runtimeRef.current;
      if (!rt || !rt.canEngage(isGateSolved())) return;
      rt.startCycle(cycleDurationS * scalesRef.current.timedWindow);
      audioEngine.playTone(VALVE_ENGAGE, 'mechanics');
      console.info(
        `[level-02] ${puzzleId}: cycle engaged — ${(cycleDurationS * scalesRef.current.timedWindow).toFixed(1)} s on the game clock`,
      );
    };
    const resetUnsolved = () => {
      if (isSolved()) return;
      runtimeRef.current?.reset();
      setReceiverCurrentEffect(receiverId, null);
    };
    const offTrigger = gameEvents.on('trigger:entered', onTriggerEntered);
    const offFall = gameEvents.on('player:fell', resetUnsolved);
    const offDesync = gameEvents.on('harmony:desynced', resetUnsolved);
    return () => {
      offTrigger();
      offFall();
      offDesync();
    };
    // Declarative constants — run once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((state) => {
    const rt = runtimeRef.current;
    if (!rt) return;
    const dt = getGameDelta();
    const clock = state.clock.elapsedTime;

    // Receiver busy gate (§7 case 2): injectable ONLY while a cycle runs.
    const node = getFrequencyNode(receiverId);
    const shouldLock = !rt.isRunning() || isSolved();
    if (node && node.busy !== shouldLock) setReceiverBusy(receiverId, shouldLock);

    // 1) Cycle advance on the game clock (RF-137). Expiry: legible failure —
    //    alarm chord + checkpoint reset via `player:fell` (the kill-volume
    //    channel). The latched-expiry check sits OUTSIDE the tick guard so an
    //    expiry that landed between frames (pause edge, throttled rAF) still
    //    fires; the reset handler above aborts the cycle and the pad re-arms:
    //    retryable, never a soft-lock.
    if (rt.isRunning()) rt.tick(dt);
    if (rt.isExpired()) {
      audioEngine.playTone(VALVE_ALARM, 'mechanics');
      console.info(`[level-02] ${puzzleId}: cycle expired — estallido, checkpoint reset`);
      gameEvents.emit('player:fell', { sourceId: `${puzzleId}.estallido` });
      rt.reset();
    }

    // 2) Consume the disarming injection (only meaningful mid-cycle).
    if (node?.currentEffect) {
      setReceiverCurrentEffect(receiverId, null);
      if (rt.deliverInjection()) {
        useSaveStore.getState().markPuzzleSolved(puzzleId);
        audioEngine.playTone(VALVE_SOLVE, 'mechanics');
        // Level exit (SPEC 09 N2 "Salida: Válvula #2", E10 part 5): the
        // disarm IS the level completion — one-shot per session (a restored
        // latch does NOT re-emit; the Balance Valve re-arms from the save
        // via `armOnPuzzle`). `nextLevelId` is null while level-02 is the
        // last manifest level: CampaignScene stays put and the end-of-demo
        // overlay waits for the decision (same contract as N1's funicular).
        gameEvents.emit('level:completed', {
          levelId: LEVEL_02.id,
          nextLevelId: getNextLevelId(LEVEL_02.id),
        });
        console.info(`[level-02] ${puzzleId}: master valve disarmed before the estallido`);
      }
    }

    // 3) Governor mechanics (ref mutations only — never per-frame state):
    //    the flywheel spins at a rate proportional to the REMAINING time
    //    (winds down toward the silent stop of expiry), the lamp blinks
    //    faster as the cycle drains, steady band-color once solved.
    const progress = rt.progress();
    const omega = rt.isRunning() ? FLYWHEEL_OMEGA * (1 - progress) : 0;
    wheelAngleRef.current += omega * dt;
    const flywheel = nodesRef.current.flywheel;
    if (flywheel) flywheel.rotation.z = -wheelAngleRef.current;
    const lamp = nodesRef.current.lamp;
    if (lamp) {
      const solved = isSolved();
      if (solved) {
        const hex = bandColor('media');
        if (lamp.emissive.getHexString() !== hex.slice(1)) {
          lamp.emissive.set(hex);
          lamp.color.set(hex);
        }
        lamp.emissiveIntensity = 1.2;
      } else if (rt.isRunning()) {
        // Blink rate ramps from ~1.5 Hz to ~5 Hz as the cycle drains.
        const rate = 1.5 + progress * 3.5;
        const wave = 0.5 + 0.5 * Math.sin(clock * rate * Math.PI * 2);
        lamp.emissiveIntensity = 0.3 + wave * 1.7;
      } else {
        if (lamp.color.getHexString() !== LAMP_IDLE.color.slice(1)) {
          lamp.emissive.set(LAMP_IDLE.emissive);
          lamp.color.set(LAMP_IDLE.color);
        }
        lamp.emissiveIntensity = LAMP_IDLE.intensity;
      }
    }
  });

  return (
    <>
      <ValveDressing
        base={valveBase}
        rotationY={rotationY}
        accent={bandColor('media')}
        flywheelRef={(node) => {
          nodesRef.current.flywheel = node;
        }}
        lampRef={(node) => {
          nodesRef.current.lamp = node;
        }}
      />

      {/* DEV-only telemetry for headless verification: cycle state + dev
          bridges (arm PUZ-02-B, force-start a cycle). Stripped in prod. */}
      <DevTelemetry puzzleId={puzzleId} gatePuzzleId={gatePuzzleId} runtimeRef={runtimeRef} />
    </>
  );
}

/**
 * DEV-only telemetry (stripped in production): mirrors the cycle state into
 * `window.__masterValve` once per frame and exposes `window.__devSolvePuzzle`
 * (arm the PUZ-02-B gate without playing PUZ-02-B) plus
 * `window.__devStartValveCycle` (skip the pad for timer-behavior checks).
 */
function DevTelemetry({
  puzzleId,
  gatePuzzleId,
  runtimeRef,
}: {
  puzzleId: string;
  gatePuzzleId: string;
  runtimeRef: RefObject<MasterValveRuntime | null>;
}) {
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const bridge = window as unknown as Record<string, unknown>;
    bridge.__devSolvePuzzle = (id: string) => useSaveStore.getState().markPuzzleSolved(id);
    bridge.__devStartValveCycle = () => {
      const rt = runtimeRef.current;
      const gate = useSaveStore.getState().puzzlesSolved.includes(gatePuzzleId);
      if (rt && rt.canEngage(gate)) {
        rt.startCycle(LEVEL_02_VALVE.cycleDurationS);
        console.info('[level-02] DEV: master-valve cycle force-started');
      }
    };
    // Fast-forward the running cycle (game-clock dt is a pure parameter, so
    // feeding the remaining time IS expiry — same path a throttled rAF would
    // take, just compressed).
    bridge.__devExpireValveCycle = () => {
      const rt = runtimeRef.current;
      if (rt && rt.isRunning()) rt.tick(rt.remainingS() + 1);
    };
    // Declarative constants — run once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame(() => {
    if (!import.meta.env.DEV) return;
    const rt = runtimeRef.current;
    if (!rt) return;
    const bridge = window as unknown as Record<string, unknown>;
    bridge.__masterValve = {
      puzzleId,
      gateArmed: useSaveStore.getState().puzzlesSolved.includes(gatePuzzleId),
      solved: useSaveStore.getState().puzzlesSolved.includes(puzzleId),
      running: rt.isRunning(),
      expired: rt.isExpired(),
      remainingS: +rt.remainingS().toFixed(2),
    };
  });
  return null;
}
